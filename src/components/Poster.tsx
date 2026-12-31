import React, { useId, useMemo } from 'react';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop, Text as SvgText, TSpan } from 'react-native-svg';
import { costumeTones } from '../animation/costume';
import { HAT_RISE } from '../animation/hats';
import { HERO_ACTS, type HeroAct } from '../animation/motions/hero';
import { sceneAt } from '../animation/scene';
import { GROUND_Y } from '../animation/skeleton';
import type { HatId } from '../content/hats';
import { pileLine } from '../content/recap';
import { finalMood, type BattleStyle } from '../domain/battle';
import type { Medal } from '../domain/medals';
import { pileIn, type Period, type Recap } from '../domain/recap';
import { formatMinutes } from '../domain/utils';
import { FLOOR, type Mood } from '../monsters/draw';
import { useSettings } from '../store/settingsStore';
import { buildPalette, fonts, mixHex, readable } from '../theme';
import { useThemeStore } from '../theme/themeStore';
import { BURST, COMIC, focusPath } from './Arena';
import { ShapePaths } from './ExerciseAnimation';
import { MedalPaths } from './Medal';
import { MonsterPaths } from './Monster';

/**
 * Pictures to send to somebody: one drawing each, words included, because a drawing is what can be
 * turned into a file. Printed, so they look the same on every theme; the hero keeps his own colour.
 */

const W = 360;
const H = 450;
/** The size of the file: a portrait picture as large as the usual places take it. */
export const POSTER_FILE = { width: W * 3, height: H * 3 } as const;
export const posterHeight = (width: number) => (width * H) / W;

const INK = '#141218';
const PAPER = '#1A1823';
const WHITE = '#F7F5EE';
const SOFT = '#B7B4C3';

/** Roughly how wide a text runs, in parts of its size: drawings cannot measure. */
function widthOf(text: string): number {
  let w = 0;
  for (const c of text) w += /[MW@%]/.test(c) ? 0.88 : /[A-HK-VX-Z&]/.test(c) ? 0.67 : /[iljtfrI1.,:;'’!| -]/.test(c) ? 0.33 : /[mw]/.test(c) ? 0.82 : 0.57;
  return w;
}
/** The size at which a text fills `width`, at most `max`. */
const fitted = (text: string, width: number, max: number) => Math.min(max, width / Math.max(0.1, widthOf(text)));

function Words({ children, x, y, size, color = WHITE, font = fonts.display, anchor = 'start', tracking = 0 }: { children: React.ReactNode; x: number; y: number; size: number; color?: string; font?: string; anchor?: 'start' | 'middle' | 'end'; tracking?: number }) {
  return (
    <SvgText x={x} y={y} fontSize={size} fill={color} fontFamily={font} textAnchor={anchor} letterSpacing={tracking}>
      {children}
    </SvgText>
  );
}

/** Puts a box of 100 with its floor at (x, y). */
const placed = (x: number, y: number, floor: number, k: number, tilt = 0) =>
  `translate(${(x - 50 * k).toFixed(2)} ${(y - floor * k).toFixed(2)}) scale(${k.toFixed(4)})${tilt ? ` rotate(${tilt.toFixed(2)} 50 ${floor})` : ''}`;

/** The hero with his feet at (x, y). */
function Hero({ act, x, y, size, hat, tones }: { act: HeroAct; x: number; y: number; size: number; hat: HatId | null; tones: ReturnType<typeof costumeTones> }) {
  const motion = HERO_ACTS[act];
  const shapes = useMemo(() => sceneAt(motion, motion.thumbT ?? 0.5, { offset: 0, small: false, hat }), [motion, hat]);
  return (
    <G transform={placed(x, y, GROUND_Y, size / 100)}>
      <ShapePaths shapes={shapes} tones={tones} />
    </G>
  );
}

/** A monster standing, or lying, on the floor at (x, y). */
function Beast({ workoutId, color, mood, x, y, size, tilt = 0, small, ground }: { workoutId: string; color: string; mood: Mood; x: number; y: number; size: number; tilt?: number; small: boolean; ground: string }) {
  return (
    <G transform={placed(x, y, FLOOR, size / 100, tilt)}>
      <MonsterPaths workoutId={workoutId} color={color} mood={mood} small={small} surface={ground} light={false} />
    </G>
  );
}

/** What every poster has: the ground, speed lines that point at the heroics, and who made it. */
function Sheet({ ref, width, tint, x, y, ground, children }: { ref?: React.Ref<Svg>; width: number; tint: string; /** Where the lines meet. */ x: number; y: number; ground: string; children: React.ReactNode }) {
  const accent = useThemeStore((s) => s.accent);
  const lines = useMemo(() => focusPath(50, 50, 14), []);
  const glow = `glow-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg ref={ref} width={width} height={posterHeight(width)} viewBox={`0 0 ${W} ${H}`}>
      <Defs>
        <RadialGradient id={glow} cx={x} cy={y} r={250} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor={tint} stopOpacity={0.42} />
          <Stop offset={1} stopColor={tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill={ground} />
      <Rect x={0} y={0} width={W} height={H} fill={`url(#${glow})`} />
      <G transform={placed(x, y, 50, 5)}>
        <Path d={lines} fill={tint} opacity={0.2} />
      </G>
      {children}
      <Circle cx={36.5} cy={33.5} r={5} fill="none" stroke={SOFT} strokeWidth={1.4} />
      <Circle cx={30} cy={27} r={5.6} fill={buildPalette('dark', accent).accent} />
      <Words x={49} y={35.5} size={15} tracking={1}>
        REMATCH
      </Words>
    </Svg>
  );
}

function useHero(): { hat: HatId | null; tones: ReturnType<typeof costumeTones>; accent: string } {
  const accent = useThemeStore((s) => s.accent);
  const hat = useSettings((s) => s.hat);
  return useMemo(() => {
    const paper = buildPalette('dark', accent);
    return { hat, tones: costumeTones(accent, paper, hat), accent: paper.accent };
  }, [accent, hat]);
}

// ---------------------------------------------------------------------------
// One fight
// ---------------------------------------------------------------------------

export interface FightPicture {
  workoutId: string;
  name: string;
  color: string;
  style: BattleStyle;
  outcome: 'won' | 'capped' | 'left';
  /** "10:07", or "126" with "reps" next to it. */
  score: string;
  unit: string | null;
  medal: Medal | null;
  /** An earlier score was beaten. */
  best: boolean;
  /** Under the score. */
  line: string;
  date: string;
}

export function FightPoster({ ref, width, fight }: { ref?: React.Ref<Svg>; width: number; fight: FightPicture }) {
  const { hat, tones, accent } = useHero();
  const won = fight.outcome === 'won';
  const tint = readable(fight.color, 'dark');
  const ground = mixHex(PAPER, fight.color, 0.16);
  const label = mixHex(tint, '#FFFFFF', 0.25);
  /** A challenge after a win, a promise after a loss. Nobody is challenged to a nap. */
  const call = !won ? 'Rematch soon.' : fight.style === 'fight' ? 'Your turn.' : null;
  const title = !won ? 'Still standing' : fight.style === 'fight' ? 'Knocked out' : fight.style === 'wake' ? 'Wide awake' : 'Fast asleep';
  const bang = !won || fight.style === 'calm' ? null : fight.style === 'wake' ? 'GM!' : fight.best ? 'PB!' : 'K.O.!';
  const wide = fight.medal ? 236 : 312;
  const unit = fight.unit ? ` ${fight.unit}` : '';
  const scoreSize = fitted(`${fight.score}${unit.slice(0, 3)}`, wide, 66);
  return (
    <Sheet ref={ref} width={width} tint={tint} x={236} y={196} ground={ground}>
      <Words x={W - 24} y={35} size={13} color={SOFT} font={fonts.medium} anchor="end">
        {fight.date}
      </Words>
      <Beast workoutId={fight.workoutId} color={fight.color} mood={finalMood(fight.style, won)} x={242} y={276} size={196} small={false} ground={ground} />
      <Hero act={won ? (fight.style === 'calm' ? 'idle' : 'cheer') : 'winded'} x={98} y={278} size={200} hat={hat} tones={tones} />
      {bang ? (
        <G transform="translate(238 62) rotate(-9 46 35) scale(0.92)">
          <Path d={BURST} fill={COMIC.yellow} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <Words x={50} y={46} size={25} color={INK} anchor="middle">
            {bang}
          </Words>
        </G>
      ) : null}
      <Path d={`M0 300L${W} 284V${H}H0Z`} fill={INK} />
      <Path d={`M0 300L${W} 284`} stroke={tint} strokeWidth={3} />
      <Words x={24} y={330} size={fitted(`${title}: ${fight.name}`, wide, 17)} color={label}>
        {`${title}: ${fight.name}`}
      </Words>
      <SvgText x={23} y={391} fontSize={scoreSize} fill={WHITE} fontFamily={fonts.display} letterSpacing={-1}>
        {fight.score}
        {fight.unit ? (
          <TSpan fontSize={scoreSize * 0.46} fill={SOFT} letterSpacing={0}>
            {unit}
          </TSpan>
        ) : null}
      </SvgText>
      {fight.medal ? (
        <G transform="translate(262 318) scale(0.8)">
          <MedalPaths medal={fight.medal} />
        </G>
      ) : null}
      <Words x={24} y={424} size={fitted(fight.line, call ? 208 : 312, 14.5)} color={SOFT} font={fonts.medium}>
        {fight.line}
      </Words>
      {call ? (
        <Words x={W - 24} y={424} size={15} color={accent} anchor="end">
          {call}
        </Words>
      ) : null}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// A month, or a year
// ---------------------------------------------------------------------------

/** More than this and nobody in the pile has a face any more. */
const PILE_MAX = 55;
/** The room for the pile: 12 from the sides, on a floor above the last line, and low enough for the hero on top of it. */
const PILE_ROOM = { left: 12, right: W - 12, floor: 406, tall: 168 } as const;

export function RecapPoster({ ref, width, period, recap }: { ref?: React.Ref<Svg>; width: number; period: Period; recap: Recap }) {
  const { hat, tones, accent } = useHero();
  const { downed } = recap;
  const shown = downed.slice(0, PILE_MAX);
  const pile = useMemo(() => pileIn(shown.length, PILE_ROOM), [shown.length]);
  const numbers = [
    { value: String(downed.length), label: downed.length === 1 ? 'monster down' : 'monsters down' },
    { value: String(recap.sessions), label: recap.sessions === 1 ? 'session' : 'sessions' },
    { value: formatMinutes(recap.activeMs), label: 'on the clock' },
  ];
  const line = pileLine(downed.length);
  return (
    <Sheet ref={ref} width={width} tint={accent} x={W / 2} y={pile.top - 20} ground={PAPER}>
      <Words x={W - 24} y={35} size={11.5} color={accent} anchor="end" tracking={1.1}>
        {period.unit === 'year' ? 'MY YEAR IN MONSTERS' : 'MY MONTH IN MONSTERS'}
      </Words>
      <Words x={22} y={92} size={fitted(period.title, 322, 48)} tracking={-1}>
        {period.title}
      </Words>
      {numbers.map(({ value, label }, i) => (
        <G key={label}>
          <Words x={24 + i * 106} y={122} size={fitted(value, 100, 21)}>
            {value}
          </Words>
          <Words x={24 + i * 106} y={138} size={11.5} color={SOFT} font={fonts.medium}>
            {label}
          </Words>
        </G>
      ))}
      <Hero act={downed.length ? 'cheer' : 'idle'} x={W / 2} y={pile.top + (shown.length ? pile.size * 0.12 : 0)} size={shown.length ? 108 : 230} hat={hat} tones={tones} />
      {shown.map((m, i) => (
        <Beast key={m.workoutId} workoutId={m.workoutId} color={m.color} mood={finalMood(m.style, true)} {...pile.places[i]} size={pile.size} small={pile.size < 90} ground={PAPER} />
      ))}
      <Words x={W / 2} y={434} size={fitted(line, 312, 14)} color={SOFT} font={fonts.medium} anchor="middle">
        {line}
      </Words>
    </Sheet>
  );
}
