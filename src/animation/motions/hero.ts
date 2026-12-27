import type { Motion } from '../skeleton';
import { STAND_Y, animate, key, type Body } from '../poses';
import { FIGHT } from './combat';
import { LEG_SHAPES } from './legs';

/**
 * Scenes from the fights. These are not exercises: the hero waiting for a monster, ending the
 * fight with the one punch he saved, and being about as excited afterwards as before.
 */
const { ankle, standSide, toe } = LEG_SHAPES;
const { stance, cross } = FIGHT;
const FISTS = { hands: { L: 'fist', R: 'fist' } } as const;

const ready = animate('side', 1500, [key(0, stance()), key(0.5, stance({ x: 46.8, y: STAND_Y + 5 }))], { ...FISTS, thumbT: 0, mood: 'focus' });

/** Hands at his sides. He has seen monsters before. */
const idle = animate('side', 3800, [key(0, standSide(48, { twist: -30, armL: [7, 12], armR: [-5, 2] })), key(0.5, standSide(48, { y: STAND_Y + 0.6, twist: -30, head: 178, armL: [8, 13], armR: [-6, 1] }))], { thumbT: 0 });

const wound: Body = { ...stance({ x: 44, y: STAND_Y + 6, torso: 176, twist: -62 }), armL: [72, 84], armR: [-44, 44] };
const through: Body = { ...cross, x: 53, torso: 163, twist: 50 };
const calm = standSide(48, { twist: -30, armL: [7, 12], armR: [-5, 2] });
/** Played once: a long wind-up, one punch, and back to nothing in particular. */
const punch = animate(
  'side',
  2000,
  [key(0, stance()), key(0.24, wound), key(0.34, wound), key(0.41, through, 'in'), key(0.62, through), key(0.86, calm), key(0.99, calm)],
  {
    ...FISTS,
    thumbT: 0.5,
    mood: 'focus',
    grit: [0.3, 0.6],
    fx: [
      { kind: 'trail', on: 'wristR', from: 0.33, to: 0.5, width: 5 },
      { kind: 'impact', at: 0.41, x: 89, y: 38, size: 1.35 },
      { kind: 'dust', at: 0.44 },
    ],
  },
);

const front = (x: number, extra: Partial<Body> = {}): Body => ({ x, y: STAND_Y, torso: 180, head: 180, armL: [-10, -4], armR: [10, 4], legL: ankle(x - 4), legR: ankle(x + 4), ...extra });
/** One fist up. That is the whole celebration. */
const cheer = animate(
  'front',
  3200,
  [key(0, front(50, { armL: [-34, 22], armR: [150, 176] })), key(0.5, front(50, { y: STAND_Y + 0.7, armL: [-34, 22], armR: [146, 176] }))],
  { ...FISTS, thumbT: 0 },
);

/** Out of breath, hands on the knees. */
const bent = (y: number): Body => ({ x: 42, y, torso: 134, head: 146, armL: { x: 57, y: 69 }, armR: { x: 56, y: 69.5 }, legL: toe(61), legR: toe(56) });
const winded = animate('side', 1700, [key(0, bent(62)), key(0.5, bent(63.4))], { thumbT: 0, mood: 'effort', fx: [{ kind: 'sweat' }] });

export const HERO_ACTS = { ready, idle, punch, cheer, winded } satisfies Record<string, Motion>;
export type HeroAct = keyof typeof HERO_ACTS;
