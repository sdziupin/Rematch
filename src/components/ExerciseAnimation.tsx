import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from 'expo-router';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';
import { costumeTones } from '../animation/costume';
import { getMotion } from '../animation/motions';
import { Reel, frameBox, stageOf, stillOf } from '../animation/scene';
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

/**
 * The REMATCH hero demonstrating an exercise, drawn with SVG in the athlete's accent colour.
 *
 * The loop only runs while it can be seen: it stops when its screen loses focus (a
 * pushed screen or another tab), when the app goes to the background, and whenever the
 * OS asks for reduced motion, showing the representative still frame instead.
 */
export const ExerciseAnimation = memo(function ExerciseAnimation({ exerciseId, category, size = 160, playing = true, speed = 1, background = colors.surfaceRaised, style, accessibilityLabel }: ExerciseAnimationProps) {
  const motion = useMemo(() => getMotion(exerciseId, category ?? undefined), [exerciseId, category]);
  const small = size < SMALL;
  const accent = useThemeStore((s) => s.accent);
  const version = useThemeStore((s) => s.version);
  // `colors` is rewritten in place, so the theme version stands in for it.
  const tones = useMemo(() => costumeTones(accent, colors), [accent, version]);
  const reduceMotion = useReducedMotionSetting();
  const focused = useIsFocused();
  const appActive = useAppActive();
  const animate = playing && !reduceMotion && focused && appActive;
  const showStill = !playing || reduceMotion;
  const still = motion.thumbT ?? 0.5;
  const lapMs = motion.durationMs / speed;
  const tickMs = 1000 / fpsFor(size);
  const frameMs = tickMs * Math.max(1, Math.ceil(lapMs / tickMs / MAX_DRAWINGS));
  const count = Math.max(2, Math.round(lapMs / frameMs));
  const reel = useMemo(() => (showStill ? null : new Reel(motion, count, small)), [showStill, motion, count, small]);
  const [t, setT] = useState(still);
  /** Phase carried across pauses and tempo changes, so the figure never jumps. */
  const phase = useRef(still);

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
        phase.current = ((first + frame) % count) / count;
        setT(phase.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [animate, showStill, count, frameMs, still]);

  // A new movement starts from its own still frame.
  useEffect(() => {
    phase.current = still;
    setT(still);
  }, [motion, still]);

  const box = useMemo(() => frameBox(motion), [motion]);
  const stage = stageOf(box);
  const shapes = reel ? reel.frame(Math.round(t * reel.count)) : stillOf(motion, small);

  return (
    <View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel ?? `${exerciseId.replace(/-/g, ' ')} demonstration`}>
      <Svg width={size} height={size} viewBox={`${box.x} ${box.y} ${box.size} ${box.size}`}>
        {background ? <Rect x={box.x} y={box.y} width={box.size} height={box.size} rx={box.size * 0.14} fill={background} /> : null}
        <Ellipse cx={stage.cx} cy={stage.cy} rx={stage.rx} ry={stage.ry} fill={tones.stage} />
        {shapes.map((s, i) => (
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
        ))}
      </Svg>
    </View>
  );
});
