import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  action,
  BehaviorTree,
  Blackboard,
  chooseUtility,
  condition,
  cooldown,
  invertCurve,
  inverter,
  linearCurve,
  logisticCurve,
  powerCurve,
  rankUtility,
  scoreUtility,
  selector,
  sequence,
  stepCurve,
  utilityNode,
  type UtilityOption,
} from '../src/ai/behavior.js';

const approx = (a: number, b: number, eps = 1e-9) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

test('sequence runs in order, short-circuits on failure, resumes running child', () => {
  const trace: string[] = [];
  let gateAttempts = 0;
  const tree = new BehaviorTree(sequence([
    action('open', () => { trace.push('open'); }),
    action('gate', () => {
      trace.push('gate');
      gateAttempts += 1;
      return gateAttempts < 2 ? 'running' : 'success';
    }),
    action('enter', () => { trace.push('enter'); return true; }),
  ]));
  assert.equal(tree.tick().status, 'running');
  // Memory sequence resumes at the running child: 'open' is not re-run.
  assert.equal(tree.tick().status, 'success');
  assert.deepEqual(trace, ['open', 'gate', 'gate', 'enter']);

  const blocked: string[] = [];
  const failing = new BehaviorTree(sequence([
    action('a', () => { blocked.push('a'); return false; }),
    action('b', () => { blocked.push('b'); }),
  ]));
  assert.equal(failing.tick().status, 'failure');
  assert.deepEqual(blocked, ['a'], 'later children never tick after a failure');
  assert.equal(new BehaviorTree(sequence([])).tick().status, 'success');
});

test('selector falls through failures in priority order and short-circuits', () => {
  const trace: string[] = [];
  const tree = new BehaviorTree(selector([
    action('fight', () => { trace.push('fight'); return false; }),
    action('flee', () => { trace.push('flee'); return true; }),
    action('hide', () => { trace.push('hide'); return true; }),
  ]));
  assert.equal(tree.tick().status, 'success');
  assert.deepEqual(trace, ['fight', 'flee']);

  const allFail = new BehaviorTree(selector([
    action('x', () => false),
    action('y', () => false),
  ]));
  assert.equal(allFail.tick().status, 'failure');
  assert.equal(new BehaviorTree(selector([])).tick().status, 'failure');
});

test('inverter, condition, and blackboard reads/writes compose', () => {
  const bb = new Blackboard({ hasKey: false });
  const tree = new BehaviorTree(
    selector([
      sequence([
        condition('has-key', (b) => b.get<boolean>('hasKey') === true),
        action('unlock', (b) => { b.set('unlocked', true); }),
      ]),
      sequence([
        inverter(condition('has-key', (b) => b.get<boolean>('hasKey') === true)),
        action('fetch-key', (b) => { b.set('hasKey', true); }),
      ]),
    ]),
    { blackboard: bb },
  );
  assert.equal(tree.tick().status, 'success');
  assert.equal(bb.get('hasKey'), true);
  assert.equal(bb.get('unlocked'), undefined);
  assert.equal(tree.tick().status, 'success');
  assert.equal(bb.get('unlocked'), true);

  // Inverter passes 'running' through unchanged.
  const inv = new BehaviorTree(inverter(action('wait', () => 'running')));
  assert.equal(inv.tick().status, 'running');
});

test('reactive sequence re-checks guards; memory sequence does not', () => {
  const make = (memory: boolean) => {
    const bb = new Blackboard({ open: true });
    let actionTicks = 0;
    const tree = new BehaviorTree(
      sequence(
        [
          condition('open', (b) => b.get<boolean>('open') === true),
          action('work', () => {
            actionTicks += 1;
            return actionTicks < 2 ? 'running' : 'success';
          }),
        ],
        { memory },
      ),
      { blackboard: bb },
    );
    return { bb, tree, ticks: () => actionTicks };
  };

  const mem = make(true);
  assert.equal(mem.tree.tick().status, 'running');
  mem.bb.set('open', false);
  assert.equal(mem.tree.tick().status, 'success', 'guard not re-checked in memory mode');

  const react = make(false);
  assert.equal(react.tree.tick().status, 'running');
  react.bb.set('open', false);
  assert.equal(react.tree.tick().status, 'failure', 'guard re-checked in reactive mode');
  assert.equal(react.ticks(), 1, 'action not re-ticked after guard fails');
});

test('cooldown blocks re-entry until tree time elapses, selector falls through', () => {
  let attacks = 0;
  let idles = 0;
  const attackCd = cooldown(action('attack', () => { attacks += 1; }), 1.0);
  const tree = new BehaviorTree(selector([
    attackCd,
    action('idle', () => { idles += 1; }),
  ]));
  assert.equal(tree.tick(0).status, 'success');
  assert.equal(attacks, 1);
  approx(attackCd.remaining(0), 1.0);

  assert.equal(tree.tick(0.5).status, 'success');
  assert.equal(attacks, 1, 'child not ticked while cooling');
  assert.equal(idles, 1, 'selector fell through to idle');

  assert.equal(tree.tick(0.5).status, 'success'); // time = 1.0, ready again
  assert.equal(attacks, 2);
  assert.equal(idles, 1);

  // Default trigger is success: a failure does not start the cooldown.
  let attempts = 0;
  const retry = new BehaviorTree(cooldown(
    action('flaky', () => { attempts += 1; return attempts >= 2; }),
    10,
  ));
  assert.equal(retry.tick(0).status, 'failure');
  assert.equal(retry.tick(0).status, 'success', 'immediate retry after failure');
  assert.equal(retry.tick(0).status, 'failure', 'now cooling after success');
  assert.equal(attempts, 2);
});

test('tick budget caps node visits and memory resume still makes progress', () => {
  const counts = [0, 0, 0, 0, 0];
  const tree = new BehaviorTree(
    sequence(counts.map((_, i) => action(`step-${i}`, () => { counts[i] += 1; }))),
    { budget: 2 },
  );
  let result = tree.tick();
  assert.equal(result.status, 'running');
  assert.equal(result.visited, 2, 'visited never exceeds budget');
  assert.equal(result.budgetExhausted, true);
  assert.deepEqual(counts, [1, 0, 0, 0, 0]);

  for (let i = 0; i < 3; i++) {
    result = tree.tick();
    assert.equal(result.status, 'running');
    assert.ok(result.visited <= 2);
    assert.equal(result.budgetExhausted, true);
  }
  result = tree.tick();
  assert.equal(result.status, 'success', 'budgeted ticks eventually complete the sequence');
  assert.equal(result.budgetExhausted, false);
  assert.deepEqual(counts, [1, 1, 1, 1, 1], 'each action ran exactly once across budgeted ticks');

  const zero = new BehaviorTree(action('never', () => {
    throw new Error('must not run');
  }), { budget: 0 });
  const z = zero.tick();
  assert.equal(z.status, 'running');
  assert.equal(z.visited, 0);
  assert.equal(z.budgetExhausted, true);
});

test('response curves map normalized inputs as documented and clamp', () => {
  approx(linearCurve()(0.3), 0.3);
  approx(linearCurve(2, -0.5)(0.5), 0.5);
  approx(powerCurve(2)(0.5), 0.25);
  approx(powerCurve(0.5)(0.25), 0.5);
  approx(logisticCurve(10, 0.5)(0.5), 0.5);
  assert.ok(logisticCurve(10, 0.5)(1) > 0.99);
  assert.ok(logisticCurve(10, 0.5)(0) < 0.01);
  assert.ok(logisticCurve(-10, 0.5)(1) < 0.01, 'negative steepness inverts');
  assert.equal(stepCurve(0.5)(0.49), 0);
  assert.equal(stepCurve(0.5)(0.5), 1);
  approx(invertCurve(linearCurve())(0.25), 0.75);
  // Out-of-range and non-finite inputs clamp instead of leaking.
  assert.equal(linearCurve()(2), 1);
  assert.equal(linearCurve()(-1), 0);
  assert.equal(linearCurve()(Number.NaN), 0);
});

test('utility choice picks the highest score; zero consideration vetoes', () => {
  const bb = new Blackboard({ hunger: 0.9, tiredness: 0.4, danger: 0 });
  const options: UtilityOption[] = [
    { name: 'eat', considerations: [{ name: 'hunger', input: (b) => b.getNumber('hunger') }] },
    { name: 'sleep', considerations: [{ name: 'tiredness', input: (b) => b.getNumber('tiredness') }] },
    {
      name: 'flee',
      considerations: [
        { name: 'danger', input: (b) => b.getNumber('danger') },
        { name: 'stamina', input: () => 1 },
      ],
    },
  ];
  const best = chooseUtility(options, bb, { seed: 7 });
  assert.equal(best?.name, 'eat');
  approx(best!.score, 0.9);
  assert.equal(best!.factors[0].name, 'hunger');
  approx(best!.factors[0].curved, 0.9);

  const flee = scoreUtility(options[2], bb);
  assert.equal(flee.score, 0, 'zero danger vetoes flee despite full stamina');

  // Weighted geometric mean: consideration count alone does not shrink score.
  const one = scoreUtility(
    { name: 'one', considerations: [{ name: 'a', input: () => 0.64 }] }, bb);
  const two = scoreUtility(
    {
      name: 'two',
      considerations: [
        { name: 'a', input: () => 0.64 },
        { name: 'b', input: () => 0.64 },
      ],
    }, bb);
  approx(one.score, 0.64);
  approx(two.score, 0.64);

  // Option weight biases the choice; curves reshape the input first.
  const weighted = chooseUtility([
    { name: 'plain', considerations: [{ name: 'a', input: () => 0.5 }] },
    { name: 'biased', weight: 2, considerations: [{ name: 'a', input: () => 0.3 }] },
    {
      name: 'curved',
      considerations: [{ name: 'a', input: () => 0.7, curve: powerCurve(2) }],
    },
  ], bb);
  assert.equal(weighted?.name, 'biased');
  approx(weighted!.score, 0.6);
  approx(scoreUtility(
    {
      name: 'curved',
      considerations: [{ name: 'a', input: () => 0.7, curve: powerCurve(2) }],
    }, bb).score, 0.49, 1e-9);
  assert.equal(chooseUtility([], bb), null);
});

test('seeded tie-break is deterministic, order-independent, and seed-sensitive', () => {
  const bb = new Blackboard();
  const tied = (): UtilityOption[] => [
    { name: 'alpha', considerations: [{ name: 'a', input: () => 0.5 }] },
    { name: 'beta', considerations: [{ name: 'b', input: () => 0.5 }] },
  ];
  const winner = chooseUtility(tied(), bb, { seed: 42 })?.name;
  for (let i = 0; i < 5; i++) {
    assert.equal(chooseUtility(tied(), bb, { seed: 42 })?.name, winner);
  }
  assert.equal(
    chooseUtility(tied().reverse(), bb, { seed: 42 })?.name,
    winner,
    'reversing option order does not change the tied winner',
  );
  const winners = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    winners.add(chooseUtility(tied(), bb, { seed })!.name);
  }
  assert.deepEqual([...winners].sort(), ['alpha', 'beta'],
    'different seeds break the tie both ways');
  // Ranking is total and stable under reversal too.
  assert.deepEqual(
    rankUtility(tied(), bb, { seed: 3 }).map((s) => s.name),
    rankUtility(tied().reverse(), bb, { seed: 3 }).map((s) => s.name),
  );
});

test('utilityNode executes the winning subtree and records the choice', () => {
  const bb = new Blackboard({ hunger: 0.9, tiredness: 0.2 });
  const tree = new BehaviorTree(
    utilityNode(
      [
        {
          name: 'eat',
          considerations: [{ name: 'hunger', input: (b) => b.getNumber('hunger') }],
          node: action('eat-now', (b) => { b.set('ate', true); }),
        },
        {
          name: 'sleep',
          considerations: [{ name: 'tiredness', input: (b) => b.getNumber('tiredness') }],
          node: action('sleep-now', (b) => { b.set('slept', true); }),
        },
      ],
      { name: 'decide', seed: (ctx) => ctx.tick },
    ),
    { blackboard: bb },
  );
  assert.equal(tree.tick().status, 'success');
  assert.equal(bb.get('decide:choice'), 'eat');
  assert.equal(bb.get('ate'), true);

  bb.set('hunger', 0.1);
  bb.set('tiredness', 0.95);
  assert.equal(tree.tick().status, 'success');
  assert.equal(bb.get('decide:choice'), 'sleep');
  assert.equal(bb.get('slept'), true);
});

test('identical inputs replay to an identical trace (determinism)', () => {
  const run = (): string[] => {
    const trace: string[] = [];
    const bb = new Blackboard({ enemy: false, hunger: 0.8, tiredness: 0.3 });
    const tree = new BehaviorTree(
      selector([
        sequence([
          condition('enemy', (b) => b.get<boolean>('enemy') === true),
          cooldown(action('attack', () => { trace.push('attack'); }), 0.3),
        ]),
        utilityNode(
          [
            {
              name: 'eat',
              considerations: [{ name: 'hunger', input: (b) => b.getNumber('hunger') }],
              node: action('eat', () => { trace.push('eat'); }),
            },
            {
              name: 'sleep',
              considerations: [{ name: 'tiredness', input: (b) => b.getNumber('tiredness') }],
              node: action('sleep', () => { trace.push('sleep'); }),
            },
          ],
          { name: 'decide', seed: (ctx) => `npc-1:${ctx.tick}` },
        ),
      ]),
      { blackboard: bb, budget: 16 },
    );
    const script: Array<[number, Record<string, unknown>]> = [
      [0, {}],
      [0.1, { enemy: true }],
      [0.1, {}], // attack cooling: falls through to utility
      [0.25, { hunger: 0.1, tiredness: 0.9 }],
      [0.1, { enemy: false }],
    ];
    for (const [dt, writes] of script) {
      for (const [k, v] of Object.entries(writes)) bb.set(k, v);
      const r = tree.tick(dt);
      trace.push(`${r.tick}:${r.status}:v${r.visited}:${String(bb.get('decide:choice'))}`);
    }
    return trace;
  };
  const first = run();
  assert.deepEqual(run(), first);
  assert.ok(first.includes('attack') && first.includes('eat') && first.includes('sleep'),
    `trace exercised all branches: ${first.join(' | ')}`);
});

test('invalid configuration is rejected instead of silently misbehaving', () => {
  assert.throws(() => new BehaviorTree(action('a', () => {}), { budget: -1 }), RangeError);
  assert.throws(() => new BehaviorTree(action('a', () => {}), { budget: 1.5 }), RangeError);
  assert.throws(() => cooldown(action('a', () => {}), -1), RangeError);
  const tree = new BehaviorTree(action('a', () => {}));
  assert.throws(() => tree.tick(-0.1), RangeError);
  assert.throws(
    () => scoreUtility(
      { name: 'bad', weight: -1, considerations: [] }, new Blackboard()),
    RangeError,
  );
});
