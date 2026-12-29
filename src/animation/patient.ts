import type { Area } from '../domain/athlete';
import type { Shape } from './figure';
import { distance, mixPt, move, unit, type Pt } from './geometry';
import { FLOOR, STAND_Y, animate, key, type Body } from './poses';
import { samplePose, solvePose, type JointName } from './skeleton';

/**
 * The hero standing still for the questionnaire. Point at what needs care and he gets it
 * wrapped, so the answer can be seen on him: a collar, a belt, a pair of knee wraps.
 */
const stand = (y: number): Body => ({ x: 50, y, torso: 180, head: 180, armL: [-27, -19], armR: [27, 19], legL: { x: 43, y: FLOOR }, legR: { x: 57, y: FLOOR } });
export const PATIENT = animate('front', 4200, [key(0, stand(STAND_Y + 0.4)), key(0.5, stand(STAND_Y + 0.9))], { thumbT: 0 });
/** The part of the drawing to show: tall and narrow, because there is a list next to him. */
export const PATIENT_BOX = { x: 25, y: 13.5, width: 50, height: 82 } as const;

const joints = solvePose(samplePose(PATIENT, 0), 'front');
const J = (name: JointName): Pt => joints[name];

const at = (p: Pt) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
/** A bandage around a limb: a band across the bone, bowed like anything wound around a cylinder. */
function wrap(from: Pt, to: Pt, where: number, long: number, wide: number, bow = 0.9): Shape[] {
  const along = unit(from, to);
  const across = { x: along.y, y: -along.x };
  const c = move(from, along, distance(from, to) * where);
  const p = (s: number, side: number) => move(move(c, along, (s * long) / 2), across, side * wide);
  /** A turn of the cloth from one edge to the other, `s` along the band. */
  const turn = (s: number, slant = 0) => ({ a: p(s - slant, -1), mid: move(p(s, 0), along, bow * 2), b: p(s + slant, 1) });
  const top = turn(-1);
  const low = turn(1);
  const band = `M${at(top.a)}Q${at(top.mid)} ${at(top.b)}L${at(low.b)}Q${at(low.mid)} ${at(low.a)}Z`;
  const lines = [-0.42, 0.34].map((s) => turn(s, 0.2)).map((l) => `M${at(l.a)}Q${at(l.mid)} ${at(l.b)}`).join('');
  return [
    { d: band, fill: 'ink', stroke: 'ink', width: 2.3 },
    { d: band, fill: 'skin', stroke: 'skin', width: 0.3 },
    { d: lines, stroke: 'skinShade', width: 0.75 },
  ];
}

const pair = (draw: (side: 'L' | 'R') => Shape[]): Shape[] => [...draw('L'), ...draw('R')];

const WRAPS: Record<Area, () => Shape[]> = {
  neck: () => wrap(J('head'), J('neck'), 0.86, 3.2, 3.7, 0.7),
  shoulders: () => pair((s) => wrap(J(`shoulder${s}`), J(`elbow${s}`), 0.36, 4.6, 3.1)),
  wrists: () => pair((s) => wrap(J(`elbow${s}`), J(`wrist${s}`), 0.98, 3.6, 2.1, 0.5)),
  back: () => wrap(J('neck'), J('hip'), 0.7, 6, 5.5, 0.8),
  hips: () => pair((s) => wrap(J(`hip${s}`), J(`knee${s}`), 0.27, 4.2, 3.9)),
  knees: () => pair((s) => wrap(J(`hip${s}`), J(`knee${s}`), 1, 5.6, 3)),
  ankles: () => pair((s) => wrap(J(`knee${s}`), J(`ankle${s}`), 0.92, 3.8, 2.3, 0.6)),
};
/** What he wears for each part that was pointed at. */
export const wrapsFor = (areas: readonly Area[]): Shape[] => areas.flatMap((a) => WRAPS[a]());

const point = (from: JointName, to: JointName, where: number): Pt => mixPt(J(from), J(to), where);
/** Where to tap for each part, in the units of the drawing. */
export const SPOTS: Record<Area, readonly Pt[]> = {
  neck: [point('head', 'neck', 0.86)],
  shoulders: [point('shoulderL', 'elbowL', 0.36), point('shoulderR', 'elbowR', 0.36)],
  wrists: [point('elbowL', 'wristL', 0.98), point('elbowR', 'wristR', 0.98)],
  back: [point('neck', 'hip', 0.7)],
  hips: [point('hipL', 'kneeL', 0.27), point('hipR', 'kneeR', 0.27)],
  knees: [J('kneeL'), J('kneeR')],
  ankles: [point('kneeL', 'ankleL', 0.92), point('kneeR', 'ankleR', 0.92)],
};

/** How far from a spot a tap still counts, in the units of the drawing. */
const NEAR = 11;
/** The part closest to a tap, or nothing when the tap missed him. */
export function areaAt(p: Pt): Area | null {
  let best: Area | null = null;
  let near = NEAR;
  for (const area of Object.keys(SPOTS) as Area[]) {
    for (const spot of SPOTS[area]) {
      const d = distance(p, spot);
      if (d < near) [near, best] = [d, area];
    }
  }
  return best;
}
