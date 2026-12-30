import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profileFromObservation, type GameplayObservation } from '../src/rominverse/genome.js';
import {
  learnedBlocks, genreFromProfile, GenomeBlockRegistry,
  editorPalette, instantiate, applyToGraph,
} from '../src/rominverse/learned-blocks.js';
import { graphFromPreset, validateGraph, generateCode, executeGraph } from '../src/blocks/index.js';

const obs = (patch: Partial<GameplayObservation>): GameplayObservation => ({
  systemId: 'nes', title: 'Platformer A',
  video: { source: 'full playthrough video', fullPlaythrough: true },
  mechanics: ['run', 'jump', 'stomp'],
  levels: { count: 32, structure: 'worlds x stages', themes: ['overworld'] },
  sprites: { player: 'hero 16x16', enemies: ['walker'], tileSize: 16, animationFrames: 3 },
  palette: ['#5c94fc', '#e45c10'],
  physics: { gravity: 0.5, moveSpeed: 2.5, jumpHeight: 64, scrolling: 'horizontal' },
  music: { channels: 5, tempoBpm: 180, style: 'chiptune' },
  rules: { win: 'reach goal', lose: 'fall', lives: 3, scoring: 'points + coins' },
  observer: 'test', observedAt: '2026-12-30', ...patch,
});
const a = profileFromObservation(obs({}));
const b = profileFromObservation(obs({
  systemId: 'snes', title: 'Platformer B',
  physics: { gravity: 0.7, moveSpeed: 3.5, jumpHeight: 80, scrolling: 'horizontal' },
  music: { channels: 8, tempoBpm: 140, style: 'sampled' },
}));

test('learned: genre inferred from mechanics, not title', () => {
  assert.equal(genreFromProfile(a), 'platformer');
  const racer = profileFromObservation(obs({ mechanics: ['drive', 'drift'], rules: { win: 'finish laps', lose: 'timeout', lives: 0, scoring: 'time' } }));
  assert.equal(genreFromProfile(racer), 'racing');
});

test('learned: block params are measured means with provenance', () => {
  const blocks = learnedBlocks([a, b]);
  const jump = blocks.find(x => x.id === 'player-jump')!;
  assert.equal(jump.params.gravity, 0.6);          // mean(0.5, 0.7)
  assert.equal(jump.params.jump, 72);              // mean(64, 80)
  assert.equal(jump.measured.gravity.samples, 2);
  assert.equal(jump.measured.gravity.min, 0.5);
  assert.equal(jump.measured.gravity.max, 0.7);
  assert.deepEqual(jump.measured.gravity.sources, ['nes/Platformer A', 'snes/Platformer B']);
  assert.equal(jump.sampleCount, 2);
  const beat = blocks.find(x => x.id === 'music-beat')!;
  assert.equal(beat.params.bpm, 160);
});

test('learned: unknown mechanic mints a new genre block', () => {
  const blocks = learnedBlocks([a]);
  const stomp = blocks.find(x => x.id === 'learned-stomp')!;
  assert.ok(stomp); assert.equal(stomp.genre, 'platformer');
  assert.equal(stomp.params.moveSpeed, 2.5);
});

test('learned: registry updates automatically as profiles arrive', () => {
  const reg = new GenomeBlockRegistry();
  let jump = reg.addProfile(a).find(x => x.id === 'player-jump')!;
  assert.equal(jump.params.gravity, 0.5);
  jump = reg.addProfile(b).find(x => x.id === 'player-jump')!;
  assert.equal(jump.params.gravity, 0.6);
  assert.equal(reg.profileCount, 2);
  // Re-observing the same game replaces, never double-counts.
  reg.addProfile(a); assert.equal(reg.profileCount, 2);
});

test('learned: editor palette + instantiate carry measured params', () => {
  const palette = editorPalette([a, b]);
  const entry = palette.find(e => e.blockId === 'player-jump')!;
  assert.match(entry.provenance, /measured from 2 games/);
  const node = instantiate(entry, 'n1', 10, 20);
  assert.equal(node.params.gravity, 0.6);
});

test('learned: applyToGraph re-measures existing editor nodes', () => {
  const graph = graphFromPreset('platform-quest');
  const before = graph.nodes.find(n => n.blockId === 'player-jump')!.params.gravity;
  const { graph: updated, updates } = applyToGraph(graph, [a, b]);
  const after = updated.nodes.find(n => n.blockId === 'player-jump')!.params.gravity;
  assert.notEqual(before, after); assert.equal(after, 0.6);
  assert.ok(updates.some(u => u.param === 'gravity' && u.to === 0.6));
  assert.deepEqual(validateGraph(updated), []);
  assert.match(generateCode(updated), /addJump\(gravity=0\.6/);
  assert.ok(executeGraph(updated).systems.length >= 5);
});

test('learned: no profiles, no learned blocks (negative control)', () => {
  assert.deepEqual(learnedBlocks([]), []);
  assert.deepEqual(editorPalette([]), []);
});
