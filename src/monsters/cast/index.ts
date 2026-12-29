import type { Drawing, MonsterColors } from '../draw';
import { ANIMALS } from './animals';
import { GADGETS } from './gadgets';
import { ROCKS } from './rocks';
import { STANDERS } from './standing';
import { strayMonster } from './strays';
import { THINGS } from './things';
import { WEATHER } from './weather';
import { ZOO } from './zoo';

/** One monster per workout, by slug. */
export const CAST: Record<string, Drawing> = { ...WEATHER, ...ROCKS, ...ANIMALS, ...THINGS, ...ZOO, ...GADGETS, ...STANDERS };

/** Colours that differ from the workout's own, and second colours. */
const COLORS: Record<string, Partial<MonsterColors>> = {
  ember: { body: '#FF8A3D', extra: '#FFD84A' },
  avalanche: { body: '#EDF2FF', extra: '#6C8CFF' },
  flare: { extra: '#FF9F43' },
  surge: { extra: '#3A3D4F' },
  horizon: { extra: '#FFC24B' },
  eclipse: { body: '#4A4FA8', extra: '#FF9F43' },
  squall: { body: '#F4F6FB', extra: '#FF9F43' },
  thunder: { extra: '#FF8A3D' },
  monsoon: { body: '#4FBF7A', extra: '#FF6F7D' },
  cyclone: { extra: '#FFC24B' },
  meteor: { body: '#8C7A8F', extra: '#FF6A3D' },
  aurora: { extra: '#FF9BE8' },
  ebb: { extra: '#9BE7FF' },
  zephyr: { body: '#FF8FB4' },
  torrent: { body: '#3FB8C9' },
  undertow: { body: '#3F6BE0', extra: '#4FD18B' },
  current: { extra: '#FFE66B' },
  cinder: { body: '#5B5563', extra: '#FF6A3D' },
  flint: { body: '#B9B3AC', extra: '#8A5A3C' },
  cairn: { extra: '#A9C7B5' },
  pebble: { extra: '#FF6B4A' },
  basalt: { body: '#64748B' },
  mesa: { body: '#E0713A', extra: '#8A5230' },
  obsidian: { body: '#5B3FA8' },
  quarry: { body: '#C79A55' },
  magma: { body: '#7A4A4F', extra: '#FF6A2B' },
  bastion: { body: '#8592A6', extra: '#C9A26A' },
  sandbar: { extra: '#FF7A6B' },
  beacon: { extra: '#F2594B' },
  forge: { extra: '#5A4636' },
  kiln: { body: '#C96F4A', extra: '#FF7A2F' },
  crucible: { body: '#5C4A78', extra: '#8FE36B' },
  rust: { body: '#D07A3E', extra: '#9FB2B8' },
  crag: { body: '#EDE6D8', extra: '#A98A5B' },
  ridge: { extra: '#FF8A3D' },
  kaiju: { extra: '#8CF0FF' },
  mammoth: { body: '#A9693F', extra: '#7A4628' },
  apex: { body: '#6E8FB5' },
  dune: { body: '#E0894A', extra: '#F2C56B' },
  shoal: { extra: '#FFB04A' },
  onyx: { body: '#3B4468', extra: '#FF5D73' },
  reef: { body: '#FF7F5C' },
  lobster: { body: '#E5404A' },
  echo: { body: '#8E6BB8', extra: '#F08BB4' },
  abyss: { body: '#5A62B8', extra: '#8D7BE0' },
  lagoon: { extra: '#FF7A6B' },
  trench: { body: '#7D6A78', extra: '#FFC24B' },
  overhang: { body: '#6B6478', extra: '#FF5D73' },
  keel: { body: '#9C7B66' },
  'keel-lite': { body: '#B9C6D6', extra: '#3F6BE0' },
  mast: { body: '#3FBF6B', extra: '#FFB82E' },
  'mast-lite': { body: '#E6F7E4', extra: '#6CCB7F' },
  katana: { body: '#8BD450' },
  shogun: { body: '#C8323A', extra: '#3A3340' },
  hundred: { body: '#B6D84C', extra: '#FF5D5D' },
  lull: { body: '#F2F3FB', extra: '#6A6480' },
  swivel: { body: '#B08CE0', extra: '#7F62B8' },
  'bow-in': { body: '#39456B', extra: '#FF9F43' },
  'bow-out': { body: '#F6F4EF', extra: '#3A3A46' },
  sloth: { body: '#A98B6B', extra: '#8A6A42' },
  turbo: { body: '#8FD18B', extra: '#FF8A3D' },
  buzz: { body: '#7D86A8', extra: '#FF5D73' },
  shrimp: { body: '#FF9E80', extra: '#FF7A5C' },
  turtle: { body: '#7CC86A', extra: '#8A6A42' },
  crane: { body: '#F3F4F8', extra: '#5A5F70' },
  kraken: { body: '#9B5DE5' },
  hydra: { body: '#4FBF8B', extra: '#FFD27A' },
  gargoyle: { body: '#9097A8', extra: '#6B7286' },
  goose: { body: '#F4F6FB', extra: '#FF9F43' },
  peacock: { body: '#3A7BE0', extra: '#2FB98A' },
  ledge: { body: '#93A0BC', extra: '#FF8A6B' },
  ufo: { body: '#98A4C4', extra: '#7CE8A8' },
  jackpot: { body: '#E5404A', extra: '#FFC24B' },
  teapot: { body: '#7FB8D8', extra: '#F4EBDC' },
  toaster: { body: '#B4C0D6', extra: '#D9964F' },
  bathtub: { body: '#F1F6FB', extra: '#FFC24B' },
  vortex: { body: '#DDE6F2', extra: '#38BDF8' },
  inferno: { body: '#3E8E66', extra: '#FF7A2F' },
  fuse: { body: '#4A4E63', extra: '#FACC15' },
  pulse: { body: '#FF6B6B' },
  cupid: { body: '#FF7FB0', extra: '#C98A4B' },
  scorch: { extra: '#4FA85A' },
  pinnacle: { body: '#FFC533', extra: '#4CB867' },
  spar: { body: '#E24B4B', extra: '#A82F36' },
  dojo: { body: '#E3CFA4', extra: '#A97848' },
  ronin: { body: '#F7F5EE', extra: '#2F6B4F' },
  thaw: { body: '#F1F7FF', extra: '#FF6B6B' },
  kindling: { body: '#B07A52', extra: '#EFCB9A' },
  plumb: { body: '#8E6BD8', extra: '#5DBB63' },
  still: { body: '#A9BDB6', extra: '#5DBB63' },
  mirage: { body: '#5DBB73', extra: '#FF8FC0' },
  meridian: { body: '#4F9BE8', extra: '#C98A4B', belly: '#8FE3A1' },
  maelstrom: { body: '#2FA79B' },
  zenith: { body: '#F2C14E', extra: '#A8713A' },
  titan: { extra: '#FF5D5D' },
  bouncer: { body: '#3E4258', extra: '#E8B08C' },
  snooze: { body: '#FF5D5D', extra: '#FFC24B' },
  couch: { body: '#4FA38C', extra: '#8A6A42' },
  popcorn: { body: '#F0524F', extra: '#FFF0C2' },
  elevator: { body: '#8C93A8', extra: '#C9CEDB' },
  noodle: { body: '#E5484D', extra: '#FFD978' },
  joker: { body: '#7C5CFF', extra: '#3BB273' },
  midnight: { body: '#C9B8FF', extra: '#FF5DA2' },
  hatchling: { body: '#FFD84A', extra: '#5DA9FF' },
  pumpkin: { body: '#FF8A2B', extra: '#5C8A3A' },
  gingerbread: { body: '#C98A4B', extra: '#5DBB63' },
  puddle: { body: '#6FC3F2' },
  pillow: { body: '#EEF0FB', extra: '#8C9BFF' },
  ninja: { body: '#3A4060', extra: '#F2C9A0' },
  daybreak: { body: '#FFC94D', extra: '#FF8A3D' },
  spark: { body: '#FFA53D', extra: '#E9C79A' },
  dusk: { body: '#F3E3A3', extra: '#7C83FF' },
  spindrift: { body: '#EAF6FF', extra: '#FF9FBC' },
  squirrel: { body: '#D9773F', extra: '#9A6A3C', belly: '#F8DDBB' },
  meerkat: { body: '#D8A76A', extra: '#7A5236', belly: '#F6E3C2' },
  cobra: { body: '#58B368', extra: '#D9A45B', belly: '#F3E7A4' },
  raccoon: { body: '#A3ABBD', extra: '#3E4458', belly: '#F0F1F6' },
  kangaroo: { body: '#D98E5F', extra: '#E5404A', belly: '#F6DCC0' },
  cerberus: { body: '#C97B4A', extra: '#7A4329', belly: '#F6DEBF' },
  inbox: { body: '#6FA8FF' },
  piano: { body: '#5B4A94' },
  parcel: { body: '#D79A5B', extra: '#F0CF9A' },
  traffic: { body: '#4C5678', extra: '#4FD18B' },
  umbrella: { body: '#4F93E6', extra: '#C98A4B' },
  knight: { body: '#A9B4C8', extra: '#E5484D' },
  burger: { body: '#E8A33D', extra: '#7A4329', belly: '#7CC86A' },
  accordion: { body: '#E05D6F', extra: '#F3E3C8' },
  shaker: { body: '#8FCB5E', extra: '#3A4060', belly: '#B9D86A' },
  manager: { body: '#4A5578', extra: '#8A5A3C' },
  wizard: { body: '#6A5AE0', extra: '#A97848', belly: '#F2C9A0' },
  'lava-lamp': { body: '#FF6FAE', extra: '#B4BCD0' },
  bonsai: { body: '#6FB85F', extra: '#8A5E3C', belly: '#5F86C9' },
  pie: { body: '#E3A857', extra: '#E5705A' },
  mirror: { body: '#A8D8EA', extra: '#D9A93F' },
  fridge: { extra: '#E9EDF2' },
  jukebox: { extra: '#7A4329', belly: '#FFE3B8' },
  scarecrow: { body: '#5D86C9', extra: '#8A5A3A', belly: '#E9CD9C' },
  pinata: { extra: '#46C2E8', belly: '#FFD23F' },
  printer: { body: '#C3CEDF', extra: '#5E6B85' },
  cuckoo: { extra: '#7A4A2E', belly: '#5FAE62' },
  sunflower: { extra: '#8A5130', belly: '#58B368' },
  radiator: { body: '#EFE9DD', extra: '#E9543F' },
  slippers: { extra: '#D9739F' },
};

const slugOf = (workoutId: string) => workoutId.replace(/^w-/, '');

export interface Monster {
  drawing: Drawing;
  colors: MonsterColors;
}

const stray = new Map<string, Drawing>();

/** The monster of a workout. Workouts the athlete built get one of their own, always the same. */
export function monsterOf(workoutId: string, identityColor: string): Monster {
  const slug = slugOf(workoutId);
  const known = CAST[slug];
  if (known) return { drawing: known, colors: { body: identityColor, ...COLORS[slug] } };
  let drawing = stray.get(workoutId);
  if (!drawing) {
    drawing = strayMonster(workoutId);
    stray.set(workoutId, drawing);
  }
  return { drawing, colors: { body: identityColor } };
}
