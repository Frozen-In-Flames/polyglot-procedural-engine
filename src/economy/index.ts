// District economy simulation. Supply, demand, stock, and price per
// good per zone; climate and season modify production and consumption;
// trade routes move stock toward shortage when arbitrage covers travel.
import { Pcg32 } from '../math/determinism.js';
import type { CityDistrict, ZoneType } from '../world/citygen.js';
import type { ClimateSample } from '../world/climate.js';
import { findRoute, type WorldGraph } from '../worldgraph/index.js';

export type GoodId = 'food' | 'parts' | 'medicine' | 'energy' | 'materials';
export interface MarketGood {
  good: GoodId; stock: number; supplyPerHour: number; demandPerHour: number;
  basePrice: number; price: number; shortage: boolean;
}
export interface DistrictMarket { zone: ZoneType; population: number; jobs: number; goods: MarketGood[] }
export interface TradeRoute {
  from: ZoneType; to: ZoneType; good: GoodId; units: number;
  buyPrice: number; sellPrice: number; travelSeconds: number; profit: number;
}
export interface EconomyState {
  format: 'ppe-economy/1';
  tick: number; markets: DistrictMarket[]; routes: TradeRoute[];
  shortages: Array<{ zone: ZoneType; good: GoodId; stock: number; price: number }>;
  priceIndex: number; totalStock: number;
}

const GOODS: Array<{ id: GoodId; basePrice: number; producer: ZoneType }> = [
  { id: 'food', basePrice: 8, producer: 'park' },
  { id: 'parts', basePrice: 24, producer: 'industrial' },
  { id: 'medicine', basePrice: 36, producer: 'civic' },
  { id: 'energy', basePrice: 18, producer: 'industrial' },
  { id: 'materials', basePrice: 14, producer: 'residential' },
];
const ZONES: ZoneType[] = ['residential', 'commercial', 'industrial', 'park', 'civic'];

export class Economy {
  private tickCount = 0;
  private markets: DistrictMarket[];
  private routes: TradeRoute[] = [];
  constructor(seed: number, city: CityDistrict, private graph: WorldGraph) {
    const rng = new Pcg32((seed ^ 0xec09) >>> 0);
    this.markets = ZONES.map(zone => {
      const blocks = city.blocks.filter(b => b.zone === zone);
      const population = Math.max(10, Math.round(city.stats.population * (blocks.length / Math.max(1, city.blocks.length))));
      const jobs = Math.max(5, Math.round(city.stats.jobs * (blocks.length / Math.max(1, city.blocks.length))));
      return {
        zone, population, jobs,
        goods: GOODS.map(g => {
          const producer = g.producer === zone;
          const supply = producer ? 18 + rng.unit() * 22 : 2 + rng.unit() * 6;
          const demand = 6 + population / 45 + rng.unit() * 7;
          const stock = 35 + rng.unit() * 90;
          return { good: g.id, stock, supplyPerHour: supply, demandPerHour: demand, basePrice: g.basePrice, price: g.basePrice, shortage: false };
        }),
      };
    });
    this.reprice();
    this.routes = this.planRoutes();
  }
  private reprice(): void {
    for (const market of this.markets) {
      for (const good of market.goods) {
        const pressure = good.demandPerHour / Math.max(1, good.supplyPerHour);
        const scarcity = Math.max(0.35, Math.min(3.2, 55 / Math.max(4, good.stock)));
        good.price = Math.round(good.basePrice * (0.65 + pressure * 0.45) * scarcity * 100) / 100;
        good.shortage = good.stock < good.demandPerHour * 2.2;
      }
    }
  }
  step(hours: number, climate: ClimateSample): EconomyState {
    const dt = Math.max(0, Math.min(4, hours));
    this.tickCount++;
    const seasonFactor = climate.season === 'winter' ? 0.78 : climate.season === 'summer' ? 1.12 : 1;
    const weatherFactor = 1 - climate.precipitation * 0.35;
    for (const market of this.markets) {
      for (const good of market.goods) {
        const production = good.supplyPerHour * seasonFactor * weatherFactor;
        const consumption = good.demandPerHour * (climate.temperatureC < 2 && good.good === 'energy' ? 1.45 : 1);
        good.stock = Math.max(0, Math.min(320, good.stock + (production - consumption) * dt));
      }
    }
    this.reprice();
    this.routes = this.planRoutes();
    for (const route of this.routes.slice(0, 5)) this.executeRoute(route);
    this.reprice();
    return this.state();
  }
  planRoutes(): TradeRoute[] {
    const routes: TradeRoute[] = [];
    for (const good of GOODS) {
      const entries = this.markets.map(m => ({ zone: m.zone, good: m.goods.find(g => g.good === good.id)! }));
      const cheapest = [...entries].sort((a, b) => a.good.price - b.good.price)[0];
      const priciest = [...entries].sort((a, b) => b.good.price - a.good.price)[0];
      if (!cheapest || !priciest || cheapest.zone === priciest.zone) continue;
      const graphRoute = findRoute(this.graph, `zone-${cheapest.zone}`, `zone-${priciest.zone}`);
      const travelSeconds = graphRoute?.travelSeconds ?? 60;
      const units = Math.max(0, Math.min(18, Math.floor(cheapest.good.stock * 0.18), Math.ceil(priciest.good.demandPerHour * 2)));
      const profit = units * (priciest.good.price - cheapest.good.price) - travelSeconds * 0.12;
      if (units > 0 && profit > 0) {
        routes.push({ from: cheapest.zone, to: priciest.zone, good: good.id, units, buyPrice: cheapest.good.price, sellPrice: priciest.good.price, travelSeconds, profit: Math.round(profit * 100) / 100 });
      }
    }
    return routes.sort((a, b) => b.profit - a.profit);
  }
  private executeRoute(route: TradeRoute): void {
    const from = this.markets.find(m => m.zone === route.from)?.goods.find(g => g.good === route.good);
    const to = this.markets.find(m => m.zone === route.to)?.goods.find(g => g.good === route.good);
    if (!from || !to) return;
    const units = Math.min(route.units, from.stock);
    from.stock -= units;
    to.stock = Math.min(320, to.stock + units * 0.97);
  }
  trade(zone: ZoneType, goodId: GoodId, units: number, gold: number): { ok: boolean; gold: number; price: number; reason: string } {
    const good = this.markets.find(m => m.zone === zone)?.goods.find(g => g.good === goodId);
    if (!good) return { ok: false, gold, price: 0, reason: 'unknown market' };
    if (units > 0) {
      const cost = good.price * units;
      if (cost > gold || good.stock < units) return { ok: false, gold, price: good.price, reason: 'insufficient gold or stock' };
      good.stock -= units;
      this.reprice();
      return { ok: true, gold: gold - cost, price: good.price, reason: 'bought' };
    }
    const sold = Math.abs(units);
    good.stock = Math.min(320, good.stock + sold);
    const revenue = good.price * sold * 0.92;
    this.reprice();
    return { ok: true, gold: gold + revenue, price: good.price, reason: 'sold' };
  }
  state(): EconomyState {
    const shortages = this.markets.flatMap(m => m.goods.filter(g => g.shortage).map(g => ({ zone: m.zone, good: g.good, stock: Math.round(g.stock * 10) / 10, price: g.price })));
    const all = this.markets.flatMap(m => m.goods);
    return {
      format: 'ppe-economy/1', tick: this.tickCount,
      markets: this.markets.map(m => ({ ...m, goods: m.goods.map(g => ({ ...g })) })),
      routes: [...this.routes], shortages,
      priceIndex: Math.round((all.reduce((a, g) => a + g.price / g.basePrice, 0) / all.length) * 1000) / 1000,
      totalStock: Math.round(all.reduce((a, g) => a + g.stock, 0)),
    };
  }
}
