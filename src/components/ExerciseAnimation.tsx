import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from 'expo-router';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';
import { costumeTones } from '../animation/costume';
import type { Shape, Tone } from '../animation/figure';
import { getMotion } from '../animation/motions';
import { HAT_RISE } from '../animation/hats';
import { HERO_ACTS, type HeroAct } from '../animation/motions/hero';
import { Reel, frameBox, sceneAt, stageOf, stillOf, type Box } from '../animation/scene';
import type { Motion } from '../animation/skeleton';
import type { HatId } from '../content/hats';
import { useSettings } from '../store/settingsStore';
import { colors } from '../theme';
import { useThemeStore } from '../theme/themeStore';
import { useReducedMotionSetting } from './motion';

interface ExerciseAnimationProps {
  exerciseId: string;
  category?: string | null;
  size?: number;
  /** Animate (default) or show the representative still frame. */
  playing?: boolean;
  /** Tempo multiplier. */
  speed?: number;
  background?: string | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Below this size the hero is drawn with fewer lines and a bolder contour. */
const SMALL = 72;

/** Large demos draw at display rate; thumbnails don't need it. */
const fpsFor = (size: number) => (size >= 120 ? 60 : 30);
/** Slow movements look the same with fewer drawings, and each one is kept in memory. */
const MAX_DRAWINGS = 180;

/** In a long list: demos drawn right away, and how many join on every following frame. */
const FIRST_DEMOS = 8;
const MORE_DEMOS = 4;

/**
 * How many demos of a long list to draw by now. Each one is a detailed drawing, so a hundred
 * of them appear in small groups instead of holding up the screen.
 */
export function useDrawnDemos(total: number): number {
  const [drawn, setDrawn] = useState(FIRST_DEMOS);
  useEffect(() => {
    if (drawn >= total) return;
    const id = requestAnimationFrame(() => setDrawn((n) => n + MORE_DEMOS));
    return () => cancelAnimationFrame(id);
  }, [drawn, total]);
  return drawn;
}

/** True while the app is in the foreground. */
function useAppActive() {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s !== 'background'));
    return () => sub.remove();
  }, []);
  return active;
}

/** A drawing's shapes in the colours of the costume. Goes inside an Svg. */
export function ShapePaths({ shapes, tones }: { shapes: readonly Shape[]; tones: Record<Tone, string> }) {
  return shapes.map((s, i) => (
    <Path
      key={i}
      d={s.d}
      fill={s.fill ? tones[s.fill] : 'none'}
      stroke={s.stroke ? tones[s.stroke] : 'none'}
      strokeWidth={s.stroke ? (s.width ?? 1) : 0}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={s.opacity ?? 1}
    />
  ));
}

interface MotionFigureProps {
  motion: Motion;
  size?: number;
  playing?: boolean;
  speed?: number;
  /** Play through once and stay on the last drawing. */
  once?: boolean;
  /** A frame shared by motions that follow each other, so the hero keeps his place. */
  box?: Box;
  background?: string | null;
  /** The soft shadow he stands on. */
  floor?: boolean;
  /** What he has on. By default it is whatever the athlete picked. */
  hat?: HatId | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * The REMATCH hero in motion, drawn with SVG in the athlete's accent colour.
 *
 * The loop only runs while it can be seen: it stops when its screen loses focus (a
 * pushed screen or another tab), when the app goes to the background, and whenever the
 * OS asks for reduced motion, showing the representative still frame instead.
 */
export const MotionFigure = memo(function MotionFigure({ motion, size = 160, playing = true, speed = 1, once = false, box: shared, background = null, floor = true, hat: tryOn, style, accessibilityLabel }: MotionFigureProps) {
  const small = size < SMALL;
  const accent = useThemeStore((s) => s.accent);
  const version = useThemeStore((s) => s.version);
  const worn = useSettings((s) => s.hat);
  const hat = tryOn === undefined ? worn : tryOn;
  // `colors` is rewritten in place, so the theme version stands in for it.
  const tones = useMemo(() => costumeTones(accent, colors, hat), [accent, version, hat]);
  const reduceMotion = useReducedMotionSetting();
  const focused = useIsFocused();
  const appActive = useAppActive();
  const animate = playing && !reduceMotion && focused && appActive;
  const showStill = !playing || reduceMotion;
  const still = motion.thumbT ?? 0.5;
  const start = once && !showStill ? 0 : still;
  const lapMs = motion.durationMs / speed;
  const tickMs = 1000 / fpsFor(size);
  const frameMs = tickMs * Math.max(1, Math.ceil(lapMs / tickMs / MAX_DRAWINGS));
  const count = Math.max(2, Math.round(lapMs / frameMs));
  const fixed = !!shared;
  const reel = useMemo(() => (showStill ? null : new Reel(motion, count, small, fixed ? 0 : undefined, hat)), [showStill, motion, count, small, fixed, hat]);
  const [t, setT] = useState(start);
  /** Phase carried across pauses and tempo changes, so the figure never jumps. */
  const phase = useRef(start);

  useEffect(() => {
    if (!animate) {
      // Playing was switched off on purpose: show the still. Off-screen: keep the pose.
      if (showStill) {
        phase.current = still;
        setT(still);
      }
      return;
    }
    const first = Math.round(phase.current * count);
    if (once && first >= count - 1) return;
    let raf = 0;
    let lastNow: number | null = null;
    let lastFrame = 0;
    let elapsed = 0;
    const loop = (now: number) => {
      // Long gaps (a dropped frame burst, a debugger pause) don't fast-forward the figure.
      if (lastNow !== null) elapsed += Math.min(100, now - lastNow);
      lastNow = now;
      // Steady pacing: one drawing per tick, with slack for display timestamps that jitter
      // around it. The index follows real time, so a busy JS thread drops drawings instead of
      // slowing the movement down.
      const frame = Math.floor(elapsed / frameMs + 0.25);
      if (frame !== lastFrame) {
        lastFrame = frame;
        phase.current = (once ? Math.min(count - 1, first + frame) : (first + frame) % count) / count;
        setT(phase.current);
        if (once && first + frame >= count - 1) return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [animate, showStill, count, frameMs, still, once]);

  // A new movement starts from its own still frame.
  useEffect(() => {
    phase.current = start;
    setT(start);
  }, [motion, start]);

  const box = useMemo(() => shared ?? frameBox(motion, hat), [motion, shared, hat]);
  // A shared frame keeps its size, so the scene around it does not move: a tall hat sticks out at the top.
  const over = fixed && hat ? HAT_RISE[hat] : 0;
  const lift = (size * over) / box.size;
  const stage = stageOf(box);
  const shapes = useMemo(
    () => (reel ? reel.frame(Math.round(t * reel.count)) : fixed ? sceneAt(motion, still, { offset: 0, small, hat }) : stillOf(motion, small, hat)),
    [reel, t, motion, fixed, still, small, hat],
  );

  return (
    <View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width={size} height={size + lift} viewBox={`${box.x} ${box.y - over} ${box.size} ${box.size + over}`} style={lift ? { marginTop: -lift } : undefined}>
        {background ? <Rect x={box.x} y={box.y} width={box.size} height={box.size} rx={box.size * 0.14} fill={background} /> : null}
        {floor ? <Ellipse cx={stage.cx} cy={stage.cy} rx={stage.rx} ry={stage.ry} fill={tones.stage} /> : null}
        <ShapePaths shapes={shapes} tones={tones} />
      </Svg>
    </View>
  );
});

/** The hero demonstrating an exercise. */
export const ExerciseAnimation = memo(function ExerciseAnimation({ exerciseId, category, size = 160, playing = true, speed = 1, background = colors.surfaceRaised, style, accessibilityLabel }: ExerciseAnimationProps) {
  const motion = useMemo(() => getMotion(exerciseId, category ?? undefined), [exerciseId, category]);
  return (
    <MotionFigure
      motion={motion}
      size={size}
      playing={playing}
      speed={speed}
      background={background}
      style={style}
      accessibilityLabel={accessibilityLabel ?? `${exerciseId.replace(/-/g, ' ')} demonstration`}
    />
  );
});

/** Every act fits this frame: feet on the floor at the same spot, room on the right for the punch. */
export const HERO_BOX: Box = { x: 10, y: 5, size: 92 };
/** Where the punch lands, as a fraction of the frame, and when, in ms. */
export const PUNCH = { x: (89 - HERO_BOX.x) / HERO_BOX.size, y: (38 - HERO_BOX.y) / HERO_BOX.size, atMs: 820, lengthMs: 2000 } as const;

const ACT_LABEL: Record<HeroAct, string> = { ready: 'The hero, fists up', idle: 'The hero, unimpressed', punch: 'The hero lands one punch', cheer: 'The hero with one fist up', winded: 'The hero catching his breath' };

/** The hero in a fight scene. The punch plays once. */
export function HeroFigure({ act, size = 160, playing, hat, style }: { act: HeroAct; size?: number; playing?: boolean; hat?: HatId | null; style?: StyleProp<ViewStyle> }) {
  return <MotionFigure key={act} motion={HERO_ACTS[act]} once={act === 'punch'} box={HERO_BOX} floor={false} size={size} playing={playing} hat={hat} style={style} accessibilityLabel={ACT_LABEL[act]} />;
}
