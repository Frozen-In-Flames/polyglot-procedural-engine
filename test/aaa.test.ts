import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AaaContentSystem, AchievementTracker, CraftingSystem, CrowdSchedule,
  FactionReputation, Inventory, LootRoller, Market, QuestDirector, SeededRng,
  ZoneStreamer, createSave, crowdDensityAt, dungeonPathLength, dungeonTileAt,
  generateCrowd, generateDungeon, generateZoneCell, migrateSave, parseSave,
  reputationTier, rollLoot, serializeSave, validateDungeon,
  type LootEntry, type QuestDef,
} from '../src/aaa/index.js';

// --- Seeded RNG -------------------------------------------------------------

test('rng is deterministic, forked streams are independent, ranges hold', () => {
  const a = new SeededRng('frozen');
  const b = new SeededRng('frozen');
  assert.deepEqual(
    Array.from({ length: 8 }, () => a.nextUint32()),
    Array.from({ length: 8 }, () => b.nextUint32()));
  // Forking must not advance the parent stream.
  const parent = new SeededRng(42);
  const first = parent.nextUint32();
  parent.fork('loot').nextUint32();
  const reference = new SeededRng(42);
  assert.equal(reference.nextUint32(), first);
  assert.equal(parent.nextUint32(), reference.nextUint32());
  const rng = new SeededRng(7);
  for (let i = 0; i < 500; i++) {
    const v = rng.int(3, 5);
    assert.ok(v >= 3 && v <= 5 && Number.isInteger(v));
    const f = rng.nextFloat();
    assert.ok(f >= 0 && f < 1);
  }
  const input = [1, 2, 3, 4, 5];
  assert.deepEqual([...rng.shuffle(input)].sort(), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5], 'shuffle must not mutate its input');
});

test('rng negative controls: bad seeds, ranges, probabilities, empty pick', () => {
  assert.throws(() => new SeededRng(''), /seed/);
  assert.throws(() => new SeededRng(Number.NaN), /seed/);
  const rng = new SeededRng(1);
  assert.throws(() => rng.int(5, 3), /empty/);
  assert.throws(() => rng.chance(1.5), /probability/);
  assert.throws(() => rng.pick([]), /empty/);
});

// --- Dungeon ----------------------------------------------------------------

test('dungeon is deterministic, connected, and spawn-to-exit is a real path', () => {
  const d1 = generateDungeon('ember-deep', { roomCount: 14, level: 3 });
  const d2 = generateDungeon('ember-deep', { roomCount: 14, level: 3 });
  assert.deepEqual(d1, d2);
  const other = generateDungeon('ember-shallow', { roomCount: 14, level: 3 });
  assert.notEqual(d1.hash, other.hash);
  const audit = validateDungeon(d1);
  assert.equal(audit.ok, true, audit.issues.join('; '));
  assert.equal(audit.reachableFloor, audit.totalFloor);
  assert.ok(dungeonPathLength(d1, d1.spawn, d1.exit) > 10);
  assert.equal(dungeonTileAt(d1, d1.spawn.x, d1.spawn.y), 'spawn');
  assert.equal(dungeonTileAt(d1, d1.exit.x, d1.exit.y), 'exit');
  assert.ok(d1.rooms.length >= 8);
  assert.ok(d1.doors.length > 0);
  assert.ok(d1.treasures.length > 0);
  assert.ok(d1.encounters.every((e) => e.power >= 24 && e.power <= 42));
  // Rooms never overlap.
  for (let i = 0; i < d1.rooms.length; i++)
    for (let j = i + 1; j < d1.rooms.length; j++) {
      const a = d1.rooms[i]; const b = d1.rooms[j];
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    }
});

test('dungeon negative controls: bad options throw, walled exit fails audit', () => {
  assert.throws(() => generateDungeon(1, { width: 8 }), /width/);
  assert.throws(() => generateDungeon(1, { roomCount: 1 }), /roomCount/);
  assert.throws(() => dungeonTileAt(generateDungeon(1), -1, 0), /outside/);
  const broken = generateDungeon('ember-deep');
  // Seal the exit: every neighbour becomes wall.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
    broken.tiles[broken.exit.y + dy][broken.exit.x + dx] = 'wall';
  const audit = validateDungeon(broken);
  assert.equal(audit.ok, false);
  assert.ok(audit.issues.some((i) => i.includes('not reachable')));
  assert.equal(dungeonPathLength(broken, broken.spawn, broken.exit), -1);
});

// --- Zone streaming ---------------------------------------------------------

test('zone cells are pure functions of seed and coordinates', () => {
  const a = generateZoneCell('world', 3, -2);
  assert.deepEqual(a, generateZoneCell('world', 3, -2));
  assert.notEqual(a.hash, generateZoneCell('world', 4, -2).hash);
  assert.ok(a.danger >= 0 && a.danger <= 10);
  assert.ok(a.spawnPoints.every((p) => p.x >= 3 * 64 && p.x < 4 * 64));
  // Far cells are more dangerous on average than origin cells.
  const near = generateZoneCell('world', 0, 0).danger;
  const far = generateZoneCell('world', 60, 60).danger;
  assert.ok(far > near, `far ${far} should exceed near ${near}`);
  assert.throws(() => generateZoneCell('world', 0, 0, 0), /cellSize/);
});

test('streamer loads nearest-first within budget and unloads with hysteresis', () => {
  const streamer = new ZoneStreamer({ seed: 'world', cellSize: 64, loadRadius: 2, unloadRadius: 3 });
  const first = streamer.update(0, 0, 3);
  assert.equal(first.loaded.length, 3);
  assert.equal(first.loaded[0].key, '0,0', 'centre cell loads first');
  assert.ok(first.pending.length > 0, 'budget leaves pending cells');
  const second = streamer.update(0, 0);
  assert.equal(second.pending.length, 0);
  assert.equal(streamer.loadedCount, 13); // Euclidean radius 2
  // Step one cell east: still inside the unload band, nothing unloads.
  const step = streamer.update(64, 0);
  assert.deepEqual(step.unloaded, []);
  // Teleport far away: everything old unloads, new neighbourhood loads.
  const jump = streamer.update(64 * 40, 0);
  assert.ok(jump.unloaded.length >= 13);
  assert.equal(jump.center.cx, 40);
  assert.ok(streamer.getLoaded(40, 0));
  assert.equal(streamer.getLoaded(0, 0), undefined);
  // Peek generates without loading.
  const before = streamer.loadedCount;
  assert.equal(streamer.peek(99, 99).key, '99,99');
  assert.equal(streamer.loadedCount, before);
});

test('streamer negative controls', () => {
  assert.throws(() => new ZoneStreamer({ seed: 1, loadRadius: 3, unloadRadius: 3 }), /hysteresis/);
  assert.throws(() => new ZoneStreamer({ seed: 1, cellSize: -1 }), /cellSize/);
  const streamer = new ZoneStreamer({ seed: 1 });
  assert.throws(() => streamer.update(0, 0, -1), /maxLoads/);
  assert.throws(() => streamer.update(Number.NaN, 0), /finite/);
});

// --- Faction reputation -----------------------------------------------------

test('reputation spillover, clamping, tiers, decay, price multiplier', () => {
  const rep = new FactionReputation([
    { id: 'guild', name: 'Guild', allies: ['merchants'], enemies: ['raiders'] },
    { id: 'merchants', name: 'Merchants' },
    { id: 'raiders', name: 'Raiders' },
  ]);
  assert.deepEqual(rep.validate(), []);
  const changes = rep.adjust('guild', 200);
  assert.equal(changes.guild, 200);
  assert.equal(changes.merchants, 50);   // ally: +25%
  assert.equal(changes.raiders, -100);   // enemy: -50%
  assert.equal(rep.tier('guild'), 'friendly');
  assert.equal(rep.tier('raiders'), 'unfriendly');
  assert.ok(rep.priceMultiplier('guild') < 1);
  assert.ok(rep.priceMultiplier('raiders') > 1);
  // Clamp at the cap and report the true delta.
  rep.adjust('guild', 5000, false);
  assert.equal(rep.get('guild'), 1000);
  assert.deepEqual(rep.adjust('guild', 100, false), {});
  assert.equal(rep.tier('guild'), 'exalted');
  rep.decay(100);
  assert.equal(rep.get('guild'), 900);
  assert.equal(rep.get('raiders'), 0, 'decay stops at neutral, never overshoots');
  assert.equal(reputationTier(-1000), 'hated');
  assert.equal(reputationTier(0), 'neutral');
  // Snapshot round-trip.
  const snap = rep.snapshot();
  rep.adjust('merchants', -500, false);
  rep.restore(snap);
  assert.deepEqual(rep.snapshot(), snap);
});

test('reputation negative controls', () => {
  const rep = new FactionReputation([{ id: 'a', name: 'A', allies: ['ghost'] }]);
  assert.deepEqual(rep.validate(), ['faction a references unknown faction ghost']);
  assert.throws(() => rep.register({ id: 'a', name: 'again' }), /duplicate/);
  assert.throws(() => rep.register({ id: 'b', name: 'B', allies: ['b'] }), /own ally/);
  assert.throws(() => rep.get('nope'), /unknown faction/);
  assert.throws(() => rep.adjust('a', Number.NaN), /finite/);
  assert.throws(() => rep.restore({ nope: 1 }), /unknown faction/);
});

// --- Quest director ---------------------------------------------------------

const QUESTS: QuestDef[] = [
  {
    id: 'rats', title: 'Clear the cellar',
    objectives: [{ id: 'kill-rats', kind: 'kill', target: 'rat', count: 3 }],
    rewards: { xp: 50, gold: 20, reputation: { guild: 100 } },
  },
  {
    id: 'chief', title: 'Face the chief', prerequisites: ['rats'], levelReq: 2,
    objectives: [
      { id: 'kill-chief', kind: 'kill', target: 'chief', count: 1 },
      { id: 'loot-key', kind: 'collect', target: 'brass-key', count: 1 },
    ],
    rewards: { xp: 200, gold: 100, items: { 'chief-blade': 1 } },
  },
  {
    id: 'herbs', title: 'Gather herbs', repeatable: true,
    factionReq: { faction: 'guild', minimum: 100 },
    objectives: [{ id: 'pick', kind: 'collect', target: 'herb', count: 2 }],
    rewards: { xp: 10, gold: 5 },
  },
];

test('quest prerequisites, gates, event progress, one-shot rewards', () => {
  const director = new QuestDirector(QUESTS);
  assert.deepEqual(director.validate(), []);
  assert.equal(director.status('chief', { level: 5 }), 'locked');
  assert.ok(director.lockedReasons('chief', { level: 5 }).some((r) => r.includes('requires quest rats')));
  assert.ok(director.lockedReasons('chief', { level: 1 }).some((r) => r.includes('level 2')));
  assert.equal(director.status('herbs', { reputation: { guild: 50 } }), 'locked');
  assert.equal(director.status('herbs', { reputation: { guild: 100 } }), 'available');
  assert.throws(() => director.start('chief', { level: 5 }), /cannot start/);

  director.start('rats');
  assert.deepEqual(director.recordEvent('kill', 'rat', 2), ['rats']);
  assert.deepEqual(director.recordEvent('kill', 'bat', 5), [], 'unrelated events change nothing');
  assert.equal(director.isReady('rats'), false);
  assert.throws(() => director.complete('rats'), /not ready/);
  director.recordEvent('kill', 'rat', 10); // overkill clamps at the objective count
  assert.equal(director.objectiveProgress('rats')[0].current, 3);
  assert.equal(director.status('rats'), 'ready');
  const rewards = director.complete('rats');
  assert.equal(rewards.gold, 20);
  assert.throws(() => director.complete('rats'), /not ready/, 'rewards claim exactly once');
  assert.deepEqual(director.completedIds(), ['rats']);

  // Prerequisite met; level gate still applies.
  assert.equal(director.status('chief', { level: 1 }), 'locked');
  assert.equal(director.status('chief', { level: 2 }), 'available');
  // Equal downstream unlocks: the lower-level quest is suggested first.
  assert.equal(director.suggest({ level: 2, reputation: { guild: 100 } })[0].id, 'herbs');
  // A quest unlocking two follow-ups outranks a standalone quest.
  const branching = new QuestDirector([
    { id: 'hub', title: 'Hub', levelReq: 5, objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
    { id: 'leaf-a', title: 'A', prerequisites: ['hub'], objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
    { id: 'leaf-b', title: 'B', prerequisites: ['hub'], objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
    { id: 'solo', title: 'Solo', objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
  ]);
  assert.equal(branching.suggest({ level: 9 })[0].id, 'hub');
});

test('repeatable quests restart; abandon/fail reset; snapshot round-trips', () => {
  const director = new QuestDirector(QUESTS);
  const ctx = { reputation: { guild: 200 } };
  director.start('herbs', ctx);
  director.recordEvent('collect', 'herb', 2);
  director.complete('herbs');
  assert.equal(director.status('herbs', ctx), 'available', 'repeatable quest reopens');
  director.start('herbs', ctx);
  director.abandon('herbs');
  assert.equal(director.status('herbs', ctx), 'available');
  director.start('herbs', ctx);
  director.fail('herbs');
  assert.equal(director.status('herbs', ctx), 'failed');
  director.start('herbs', ctx); // failed quests may be retried
  assert.equal(director.completions('herbs'), 1);

  const snap = director.snapshot();
  const restored = new QuestDirector(QUESTS);
  restored.restore(snap);
  assert.deepEqual(restored.snapshot(), snap);
  assert.throws(() => restored.restore({ ghost: { status: 'active', progress: {}, completions: 0 } }),
    /unknown quest/);
});

test('quest graph negative controls: duplicates, unknown prereq, cycle', () => {
  const director = new QuestDirector(QUESTS);
  assert.throws(() => director.register(QUESTS[0]), /duplicate/);
  assert.throws(() => director.register({ id: 'x', title: 'X', objectives: [] }), /objective/);
  const broken = new QuestDirector([
    { id: 'a', title: 'A', prerequisites: ['b'], objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
    { id: 'b', title: 'B', prerequisites: ['a', 'ghost'], objectives: [{ id: 'o', kind: 'k', target: 't', count: 1 }] },
  ]);
  const issues = broken.validate();
  assert.ok(issues.some((i) => i.includes('unknown quest ghost')));
  assert.ok(issues.some((i) => i.includes('cycle')));
  assert.throws(() => director.progressObjective('rats', 'kill-rats'), /not active/);
});

// --- Economy / crafting / loot ----------------------------------------------

test('inventory and crafting are atomic', () => {
  const inv = new Inventory({ iron: 5, wood: 2 });
  assert.equal(inv.remove('iron', 99), false);
  assert.equal(inv.count('iron'), 5, 'failed removal changes nothing');
  const crafting = new CraftingSystem([
    { id: 'sword', inputs: { iron: 3, wood: 1 }, outputs: { sword: 1 }, station: 'forge', skillReq: 2 },
  ]);
  assert.equal(crafting.canCraft(inv, 'sword'), false, 'station gate');
  assert.ok(crafting.blockers(inv, 'sword', 1, { station: 'forge', skill: 1 })
    .some((r) => r.includes('skill')));
  assert.equal(crafting.maxCraftable(inv, 'sword', { station: 'forge', skill: 3 }), 1);
  assert.throws(() => crafting.craft(inv, 'sword', 2, { station: 'forge', skill: 3 }), /cannot craft/);
  assert.deepEqual(inv.snapshot(), { iron: 5, wood: 2 }, 'failed craft consumes nothing');
  assert.deepEqual(crafting.craft(inv, 'sword', 1, { station: 'forge', skill: 3 }), { sword: 1 });
  assert.deepEqual(inv.snapshot(), { iron: 2, wood: 1, sword: 1 });
  assert.throws(() => crafting.register({ id: 'bad', inputs: {}, outputs: { x: 1 } }), /inputs/);
  assert.throws(() => Inventory.fromSnapshot({ iron: -1 }), /inventory/);
});

test('market pricing responds to supply/demand and trades are atomic', () => {
  const market = new Market([{ item: 'potion', basePrice: 50, stock: 10 }]);
  const wallet = { gold: 1000 };
  const inv = new Inventory();
  assert.equal(market.price('potion'), 50);
  const paid = market.buy(wallet, inv, 'potion', 5);
  assert.equal(paid, 250);
  assert.equal(inv.count('potion'), 5);
  assert.ok(market.price('potion') > 50, 'scarcity + demand raise the price');
  assert.ok(market.sellPrice('potion') < market.price('potion'), 'merchant margin');
  const goldBefore = wallet.gold;
  assert.throws(() => market.buy(wallet, inv, 'potion', 99), /cannot sell/);
  assert.throws(() => market.buy({ gold: 1 }, inv, 'potion', 1), /insufficient gold/);
  assert.throws(() => market.sell(wallet, inv, 'potion', 99), /cannot sell/);
  assert.equal(wallet.gold, goldBefore, 'failed trades move no gold');
  assert.equal(inv.count('potion'), 5);
  // Reputation discount applies at purchase.
  const discounted = market.buy({ gold: 1000 }, new Inventory(), 'potion', 1, 0.8);
  assert.ok(discounted < market.price('potion'));
  // Days pass: stock recovers toward target and price settles.
  market.tick(30);
  assert.equal(market.stock('potion'), 10);
  assert.equal(market.price('potion'), 50);
  assert.throws(() => market.price('ghost'), /unknown market item/);
});

const LOOT: LootEntry[] = [
  { item: 'coins', weight: 60, minQty: 5, maxQty: 20, rarity: 'common' },
  { item: 'gem', weight: 25, rarity: 'uncommon' },
  { item: 'rune', weight: 10, rarity: 'rare' },
  { item: 'relic', weight: 4, rarity: 'epic' },
  { item: 'crown', weight: 1, rarity: 'legendary' },
];

test('loot is deterministic, weighted, and luck favours rarity', () => {
  const a = rollLoot(LOOT, 'boss-1', 50);
  assert.deepEqual(a, rollLoot(LOOT, 'boss-1', 50));
  assert.notDeepEqual(a, rollLoot(LOOT, 'boss-2', 50));
  assert.ok(a.every((d) => d.qty >= 1));
  const counts = new Map<string, number>();
  for (const drop of rollLoot(LOOT, 'distribution', 4000))
    counts.set(drop.item, (counts.get(drop.item) ?? 0) + 1);
  assert.ok((counts.get('coins') ?? 0) > (counts.get('gem') ?? 0));
  assert.ok((counts.get('gem') ?? 0) > (counts.get('rune') ?? 0));
  assert.ok((counts.get('rune') ?? 0) > (counts.get('crown') ?? 0));
  const rarePlus = (drops: ReturnType<typeof rollLoot>): number =>
    drops.filter((d) => d.rarity !== 'common' && d.rarity !== 'uncommon').length;
  assert.ok(rarePlus(rollLoot(LOOT, 'luck', 2000, 2)) > rarePlus(rollLoot(LOOT, 'luck', 2000, 0)));
});

test('loot pity timer guarantees a rare drop; bad tables rejected', () => {
  const stingy: LootEntry[] = [
    { item: 'junk', weight: 10000, rarity: 'common' },
    { item: 'relic', weight: 1, rarity: 'epic' },
  ];
  const roller = new LootRoller(stingy, 'pity', 5, 'epic');
  const drops = roller.rollMany(6);
  assert.equal(drops[5].item, 'relic', 'sixth drop is pity-guaranteed');
  assert.equal(roller.pityCounter, 0);
  assert.deepEqual(new LootRoller(LOOT, 'same').rollMany(10),
    new LootRoller(LOOT, 'same').rollMany(10));
  assert.throws(() => rollLoot([], 1), /at least one/);
  assert.throws(() => rollLoot([{ item: 'x', weight: 0 }], 1), /weight/);
  assert.throws(() => rollLoot(LOOT, 1, 1, -1), /luck/);
  assert.throws(() => new LootRoller([{ item: 'x', weight: 1 }], 1, 5, 'epic'), /pity rarity/);
});

// --- Crowd schedule ---------------------------------------------------------

test('crowd schedules cover 24h, occupancy sums to crowd size, peaks make sense', () => {
  const crowd = CrowdSchedule.generate('town', 60);
  assert.deepEqual(generateCrowd('town', 60), generateCrowd('town', 60));
  for (const hour of [0, 5, 9, 13, 19, 23]) {
    const occupancy = crowd.occupancyAt(hour);
    assert.equal(Object.values(occupancy).reduce((s, n) => s + n, 0), 60);
  }
  // At 3am almost everyone is home asleep; at 10am work zones are busy.
  const night = crowd.occupancyAt(3);
  const homeAtNight = Object.entries(night)
    .filter(([zone]) => zone.startsWith('homes-')).reduce((s, [, n]) => s + n, 0);
  assert.ok(homeAtNight >= 45, `expected most agents home at 3am, got ${homeAtNight}`);
  assert.ok(crowd.agentsAt('market', 10).length + crowd.agentsAt('fields', 10).length > 0);
  const peak = crowd.peakHour('market');
  assert.ok(peak.count > 0 && peak.hour >= 6 && peak.hour <= 22);
  // Density curve: midday busy, deep night quiet.
  assert.ok(crowdDensityAt(13) > crowdDensityAt(3) * 3);
  assert.ok(crowdDensityAt(13, 100) <= 100);
});

test('crowd negative controls: overlap, bad hours, unknown agent', () => {
  assert.throws(() => new CrowdSchedule([{
    id: 'a', role: 'x', homeZone: 'h', workZone: 'w',
    schedule: [
      { start: 0, end: 12, zone: 'h', activity: 'sleep' },
      { start: 6, end: 18, zone: 'w', activity: 'work' },
    ],
  }]), /overlapping/);
  const crowd = CrowdSchedule.generate('town', 6);
  assert.throws(() => crowd.occupancyAt(24), /hour/);
  assert.throws(() => crowd.locationAt('ghost', 9), /unknown crowd agent/);
  assert.throws(() => crowdDensityAt(-1), /hour/);
});

// --- Achievements -----------------------------------------------------------

test('achievements unlock once, in threshold order; hidden stay hidden', () => {
  const tracker = new AchievementTracker([
    { id: 'first-steps', name: 'First Steps', metric: 'quests_completed', threshold: 1 },
    { id: 'quester', name: 'Quester', metric: 'quests_completed', threshold: 10 },
    { id: 'secret', name: 'Secret', metric: 'quests_completed', threshold: 100, hidden: true },
    { id: 'rich', name: 'Rich', metric: 'gold_held', threshold: 500 },
  ]);
  assert.deepEqual(tracker.visible().map((d) => d.id), ['first-steps', 'quester', 'rich']);
  const unlocked = tracker.record('quests_completed', 10, 42);
  assert.deepEqual(unlocked.map((u) => u.id), ['first-steps', 'quester']);
  assert.deepEqual(tracker.record('quests_completed', 1, 43), [], 'no double unlock');
  assert.equal(tracker.progress('quester').ratio, 1);
  assert.equal(tracker.progress('secret').current, 11);
  assert.equal(tracker.isUnlocked('secret'), false);
  // High-water metric only moves up.
  assert.deepEqual(tracker.setMetric('gold_held', 600, 50).map((u) => u.id), ['rich']);
  assert.deepEqual(tracker.setMetric('gold_held', 10, 51), []);
  assert.equal(tracker.metricValue('gold_held'), 600);
  const snap = tracker.snapshot();
  const restored = new AchievementTracker([
    { id: 'first-steps', name: 'First Steps', metric: 'quests_completed', threshold: 1 },
    { id: 'quester', name: 'Quester', metric: 'quests_completed', threshold: 10 },
    { id: 'secret', name: 'Secret', metric: 'quests_completed', threshold: 100, hidden: true },
    { id: 'rich', name: 'Rich', metric: 'gold_held', threshold: 500 },
  ]);
  restored.restore(snap);
  assert.deepEqual(restored.snapshot(), snap);
});

test('achievement negative controls', () => {
  const tracker = new AchievementTracker();
  assert.throws(() => tracker.register({ id: 'x', name: 'X', metric: 'm', threshold: 0 }), /threshold/);
  tracker.register({ id: 'x', name: 'X', metric: 'm', threshold: 1 });
  assert.throws(() => tracker.register({ id: 'x', name: 'X2', metric: 'm', threshold: 2 }), /duplicate/);
  assert.throws(() => tracker.record('m', -1), />= 0/);
  assert.throws(() => tracker.progress('ghost'), /unknown achievement/);
});

// --- Save migration ---------------------------------------------------------

test('save migration chain v1 -> v4 preserves progress and fills defaults', () => {
  const v1 = { version: 1, seed: 1234, level: 7, gold: 900, completedQuests: ['rats', 'rats', 'chief'] };
  const migrated = migrateSave(v1);
  assert.equal(migrated.version, 4);
  assert.equal(migrated.seed, 1234);
  assert.deepEqual(migrated.player, { level: 7, xp: 0, gold: 900 });
  assert.deepEqual(migrated.quests.completed, ['rats', 'chief'], 'duplicates removed');
  assert.deepEqual(migrated.quests.active, {});
  assert.deepEqual(migrated.inventory, {});
  assert.deepEqual(migrated.settings, { difficulty: 'normal', musicVolume: 0.8 });
  assert.deepEqual(v1.completedQuests, ['rats', 'rats', 'chief'], 'input never mutated');

  const v2 = {
    version: 2, seed: 5, player: { level: 3, xp: 40, gold: 10 },
    completedQuests: ['rats'], inventory: { iron: 2 }, factions: { guild: 150 },
  };
  const fromV2 = migrateSave(v2);
  assert.equal(fromV2.player.xp, 40);
  assert.equal(fromV2.inventory.iron, 2);
  assert.equal(fromV2.factions.guild, 150);

  const v3 = {
    version: 3, seed: 5, player: { level: 3, xp: 40, gold: 10 },
    completedQuests: [], inventory: {}, factions: {},
    achievements: ['first-steps'], settings: { difficulty: 'hard', musicVolume: 0.5 },
    playtimeSec: 3600,
  };
  const fromV3 = migrateSave(v3);
  assert.deepEqual(fromV3.achievements, ['first-steps']);
  assert.equal(fromV3.settings.difficulty, 'hard');
  assert.equal(fromV3.playtimeSec, 3600);
  // Migrating a current save is idempotent.
  assert.deepEqual(migrateSave(fromV3), fromV3);
});

test('save serialisation verifies checksum; corrupt and future saves rejected', () => {
  const save = createSave('hero', {
    player: { level: 4, xp: 10, gold: 250 },
    inventory: { potion: 3 },
  });
  assert.deepEqual(parseSave(serializeSave(save)), save);
  // Legacy bare JSON imports through migration.
  const legacy = parseSave(JSON.stringify({ version: 1, seed: 9, level: 2, gold: 5, completedQuests: [] }));
  assert.equal(legacy.version, 4);
  assert.equal(legacy.player.level, 2);
  // Tampering with the payload breaks the checksum.
  const envelope = JSON.parse(serializeSave(save)) as { payload: { player: { gold: number } } };
  envelope.payload.player.gold = 999999;
  assert.throws(() => parseSave(JSON.stringify(envelope)), /checksum/);
  assert.throws(() => parseSave('not json'), /JSON/);
  assert.throws(() => migrateSave({ version: 99 }), /unsupported save version/);
  assert.throws(() => migrateSave({ version: 0 }), /unsupported save version/);
  assert.throws(() => migrateSave({ seed: 1 }), /version/);
  assert.throws(() => migrateSave({ version: 1, level: 'seven' }), /corrupt/);
  assert.throws(() => migrateSave(null), /corrupt/);
  assert.throws(() => migrateSave({ version: 4, seed: 1, player: { level: 1, xp: 0, gold: -5 } }), /corrupt/);
});

// --- Integrated facade ------------------------------------------------------

test('facade: quest claim pays out, levels up, unlocks, and round-trips a save', () => {
  const system = new AaaContentSystem({
    seed: 'integrated',
    quests: QUESTS,
    factions: [
      { id: 'guild', name: 'Guild', allies: ['merchants'], enemies: ['raiders'] },
      { id: 'merchants', name: 'Merchants' },
      { id: 'raiders', name: 'Raiders' },
    ],
    achievements: [
      { id: 'first-steps', name: 'First Steps', metric: 'quests_completed', threshold: 1 },
      { id: 'level-2', name: 'Level 2', metric: 'level', threshold: 2 },
    ],
    recipes: [{ id: 'sword', inputs: { iron: 2 }, outputs: { sword: 1 } }],
    market: [{ item: 'iron', basePrice: 10, stock: 20 }],
    crowdSize: 30,
  });
  system.quests.start('rats', system.questContext());
  system.quests.recordEvent('kill', 'rat', 3);
  const claim = system.claimQuest('rats', 100);
  assert.equal(system.wallet.gold, 20);
  assert.equal(system.factions.get('guild'), 100);
  assert.equal(system.factions.get('merchants'), 25, 'ally spillover through quest reward');
  assert.equal(system.factions.get('raiders'), -50);
  assert.deepEqual(claim.unlocked.map((u) => u.id), ['first-steps']);
  assert.equal(system.level, 1);
  assert.equal(system.xp, 50);
  // Herbs quest is now unlocked by reputation; chief still needs level 2.
  assert.equal(system.quests.status('herbs', system.questContext()), 'available');
  assert.equal(system.quests.status('chief', system.questContext()), 'locked');
  // Buy iron at the guild-friendly price and craft.
  system.wallet.gold += 100;
  system.market.buy(system.wallet, system.inventory, 'iron', 2,
    system.factions.priceMultiplier('guild'));
  system.crafting.craft(system.inventory, 'sword');
  assert.equal(system.inventory.count('sword'), 1);
  // Level up exactly on the threshold.
  assert.equal(system.gainXp(50), 1);
  assert.equal(system.level, 2);
  assert.equal(system.xp, 0);

  const save = system.toSave(200, 600);
  const restored = new AaaContentSystem({
    seed: 'integrated', quests: QUESTS,
    factions: [
      { id: 'guild', name: 'Guild' }, { id: 'merchants', name: 'Merchants' },
      { id: 'raiders', name: 'Raiders' },
    ],
    achievements: [
      { id: 'first-steps', name: 'First Steps', metric: 'quests_completed', threshold: 1 },
      { id: 'level-2', name: 'Level 2', metric: 'level', threshold: 2 },
    ],
  });
  restored.loadSave(parseSave(serializeSave(save)));
  assert.equal(restored.level, 2);
  assert.equal(restored.wallet.gold, system.wallet.gold);
  assert.equal(restored.inventory.count('sword'), 1);
  assert.equal(restored.factions.get('guild'), 100);
  assert.deepEqual(restored.quests.completedIds(), ['rats']);
  assert.equal(restored.achievements.isUnlocked('first-steps'), true);
  // Deterministic world pieces from the same seed.
  assert.equal(system.dungeon().hash, generateDungeon('integrated').hash);
  assert.deepEqual(system.loot(LOOT, 5), rollLoot(LOOT, 'integrated', 5));
  assert.equal(system.crowd.size, 30);
});

test('facade loads a v1 legacy save without crashing on unknown content', () => {
  const system = new AaaContentSystem({ seed: 1, quests: QUESTS, factions: [{ id: 'guild', name: 'Guild' }] });
  const save = system.loadSave({
    version: 1, seed: 1, level: 5, gold: 77, completedQuests: ['rats', 'from-a-dlc'],
  });
  assert.equal(save.version, 4);
  assert.equal(system.level, 5);
  assert.equal(system.wallet.gold, 77);
  assert.deepEqual(system.quests.completedIds(), ['rats'], 'unknown quest ids are dropped, not fatal');
});
