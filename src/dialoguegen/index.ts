// Seeded dialogue generation. Conversation graphs bind speaker identity,
// role, faction, reputation, climate, and active quest state. Every line
// carries viseme timing for lip-sync in the integrated 3D scene.
import { Pcg32 } from '../math/determinism.js';
import type { CharacterAppearance } from '../characters/index.js';
import type { ClimateSample } from '../world/climate.js';
import { visemeTimeline } from '../gameplay/index.js';

export interface DialogueChoice { label: string; next: string; reputationDelta: number }
export interface GeneratedDialogueNode {
  id: string; speakerId: string; speaker: string; text: string;
  voiceModelId: string; pitch: number; rate: number;
  choices: DialogueChoice[];
  visemes: ReturnType<typeof visemeTimeline>;
  durationSeconds: number;
}
export interface GeneratedConversation {
  format: 'ppe-generated-dialogue/1';
  id: string; speakerId: string; speaker: string; role: string;
  faction: string; reputation: number; climateTag: string;
  start: string; nodes: GeneratedDialogueNode[];
  validation: { valid: boolean; unreachable: string[]; deadEnds: string[] };
}

const ROLE_LINES: Record<string, string[]> = {
  scout: ['I marked the fastest road through the district.', 'The portal route is clear if you keep moving.', 'I saw movement near the dungeon gate.'],
  gardener: ['The park soil is holding water well today.', 'Green routes stay safer when the weather turns.', 'I planted markers along the quiet paths.'],
  builder: ['The district frame is sound. I checked the joints.', 'Give me a route and I will shore it up.', 'That gate mechanism needs a steady hand.'],
  renderer: ['Light is pooling on the wet stone. Beautiful data.', 'I tuned the district palette for this weather.', 'Every surface here is telling the truth.'],
  director: ['Places. The district performs when you move with intent.', 'Your route has rhythm. Keep the beat.', 'Danger changes the scene, not the story.'],
  guide: ['Walk the district. Every system here is live.', 'Follow the cyan markers and the road will agree.', 'The city and dungeon are one route now.'],
};
const FACTIONS: Record<string, string> = {
  scout: 'Civic Office', gardener: 'Green Wardens', builder: 'Works Guild',
  renderer: 'Market Compact', director: 'District Residents', guide: 'Civic Office',
};

export function generateConversation(
  seed: number,
  speaker: CharacterAppearance,
  climate: ClimateSample,
  reputation: number,
  questTitle: string,
): GeneratedConversation {
  const rng = new Pcg32((seed ^ speaker.seed ^ 0x9e37) >>> 0);
  const roleLines = ROLE_LINES[speaker.role] ?? ROLE_LINES.guide;
  const roleLine = roleLines[Math.floor(rng.unit() * roleLines.length) % roleLines.length];
  const climateLine = climate.precipitation > 0.25
    ? `${climate.weather} is cutting traction to ${climate.modifiers.traction.toFixed(2)}. Drive like it matters.`
    : climate.isDay
      ? `${climate.season} light is strong. Visibility is on your side.`
      : `Night has the district. Follow the lit markers.`;
  const reputationLine = reputation >= 25
    ? `Your reputation with ${FACTIONS[speaker.role]} is opening doors.`
    : reputation > 0
      ? `${FACTIONS[speaker.role]} has started to trust your route work.`
      : `${FACTIONS[speaker.role]} is watching. Finish work and they will know your name.`;
  const makeNode = (id: string, text: string, choices: DialogueChoice[]): GeneratedDialogueNode => {
    const visemes = visemeTimeline(text, 0.062 / speaker.voice.rate);
    return {
      id, speakerId: speaker.id, speaker: speaker.name, text,
      voiceModelId: speaker.voice.modelId, pitch: speaker.voice.pitch, rate: speaker.voice.rate,
      choices, visemes,
      durationSeconds: visemes.length ? visemes[visemes.length - 1].t + visemes[visemes.length - 1].duration : 0,
    };
  };
  const nodes = [
    makeNode('greeting', `I am ${speaker.name}. ${roleLine}`, [
      { label: 'Ask about the weather', next: 'climate', reputationDelta: 0 },
      { label: 'Ask about the quest', next: 'quest', reputationDelta: 1 },
      { label: 'Ask about reputation', next: 'reputation', reputationDelta: 0 },
    ]),
    makeNode('climate', climateLine, [
      { label: 'Back', next: 'greeting', reputationDelta: 0 },
      { label: 'Farewell', next: 'farewell', reputationDelta: 0 },
    ]),
    makeNode('quest', `Active work: ${questTitle}. Follow the marker, complete the objective, return to the giver.`, [
      { label: 'I will handle it', next: 'farewell', reputationDelta: 2 },
      { label: 'Back', next: 'greeting', reputationDelta: 0 },
    ]),
    makeNode('reputation', reputationLine, [
      { label: 'Back', next: 'greeting', reputationDelta: 0 },
      { label: 'Farewell', next: 'farewell', reputationDelta: 0 },
    ]),
    makeNode('farewell', `Stay ${speaker.traits[0]} out there. The district remembers.`, []),
  ];
  const conversation: GeneratedConversation = {
    format: 'ppe-generated-dialogue/1',
    id: `dialogue-${speaker.id}`,
    speakerId: speaker.id, speaker: speaker.name, role: speaker.role,
    faction: FACTIONS[speaker.role], reputation,
    climateTag: `${climate.season}/${climate.weather}`,
    start: 'greeting', nodes,
    validation: { valid: false, unreachable: [], deadEnds: [] },
  };
  conversation.validation = validateConversation(conversation);
  return conversation;
}

export function validateConversation(c: GeneratedConversation): GeneratedConversation['validation'] {
  const byId = new Map(c.nodes.map(n => [n.id, n]));
  const seen = new Set([c.start]);
  const queue = [c.start];
  while (queue.length) {
    const node = byId.get(queue.shift()!);
    if (!node) continue;
    for (const choice of node.choices) {
      if (!seen.has(choice.next)) { seen.add(choice.next); queue.push(choice.next); }
    }
  }
  const unreachable = c.nodes.map(n => n.id).filter(id => !seen.has(id));
  const deadEnds = c.nodes.filter(n => n.id !== 'farewell' && n.choices.length === 0).map(n => n.id);
  const broken = c.nodes.some(n => n.choices.some(ch => !byId.has(ch.next)) || n.visemes.length === 0);
  return { valid: unreachable.length === 0 && deadEnds.length === 0 && !broken, unreachable, deadEnds };
}

export function generateCastDialogue(
  seed: number,
  cast: CharacterAppearance[],
  climate: ClimateSample,
  reputation: number,
  questTitle: string,
): GeneratedConversation[] {
  return cast.map(speaker => generateConversation(seed, speaker, climate, reputation, questTitle));
}
