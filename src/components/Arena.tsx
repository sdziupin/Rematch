import React, { useEffect, useMemo, useId } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { colors, fonts, makeStyles, mixHex, readable, typography, withAlpha } from '../theme';
import { EASE_OUT, SPRING, useReducedMotionSetting } from './motion';

/** The comic-book parts of a fight: speed lines, speech bubbles, health bars, stamps. */

const TAU = Math.PI * 2;
/** Thin wedges pointing at the centre, a little uneven, as if inked by hand. */
export function focusPath(cx: number, cy: number, inner: number): string {
  const n = 54;
  let d = '';
  for (let i = 0; i < n; i++) {
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    const r = noise - Math.floor(noise);
    const a = (i / n) * TAU + (r - 0.5) * 0.07;
    const w = 0.008 + r * 0.03;
    const from = inner + r * 16;
    const p = (angle: number, radius: number) => `${(cx + Math.cos(angle) * radius).toFixed(1)} ${(cy + Math.sin(angle) * radius).toFixed(1)}`;
    d += `M${p(a, from)}L${p(a - w, 130)}L${p(a + w, 130)}Z`;
  }
  return d;
}

/** Manga speed lines filling their parent, all pointing at (x, y) in percent. A halo fades out before it reaches the edge. */
export function FocusLines({ color, x = 50, y = 50, inner = 34, opacity = 0.16, halo = false }: { color: string; x?: number; y?: number; inner?: number; opacity?: number; halo?: boolean }) {
  const d = useMemo(() => focusPath(x, y, inner), [x, y, inner]);
  const id = `halo-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
        {halo ? (
          <Defs>
            <RadialGradient id={id} cx={x} cy={y} r={50} gradientUnits="userSpaceOnUse">
              <Stop offset={inner / 50} stopColor={color} stopOpacity={opacity} />
              <Stop offset={1} stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
        ) : null}
        <Path d={d} fill={halo ? `url(#${id})` : color} opacity={halo ? 1 : opacity} />
      </Svg>
    </View>
  );
}

/** The colour of a monster's corner of the ring. */
export function arenaTint(color: string, strength = 0.12): string {
  return mixHex(colors.surface, color, colors.scheme === 'light' ? strength * 1.2 : strength);
}

/** Something a monster says. The tail points at it. */
export function Bubble({ children, tail = 'bottom', offset, tone = 'loud', small = false, style }: { children: string; tail?: 'bottom' | 'top' | 'right' | 'left' | 'none'; /** Tail position along its edge, 0–1. */ offset?: number; tone?: 'loud' | 'quiet'; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const at = `${Math.round((offset ?? 0.5) * 100)}%` as const;
  const place: ViewStyle | null =
    tail === 'bottom' ? { bottom: -6, left: at, marginLeft: -7 } : tail === 'top' ? { top: -6, left: at, marginLeft: -7 } : tail === 'right' ? { right: -6, top: at, marginTop: -7 } : tail === 'left' ? { left: -6, top: at, marginTop: -7 } : null;
  return (
    <View style={[styles.bubble, tone === 'quiet' && styles.bubbleQuiet, small && styles.bubbleSmall, style]} accessible accessibilityLabel={`It says: ${children}`}>
      {place ? <View style={[styles.tail, tone === 'quiet' && styles.bubbleQuiet, place]} /> : null}
      <Text style={[styles.bubbleText, tone === 'quiet' && styles.bubbleTextQuiet, small && styles.bubbleTextSmall]}>{children}</Text>
    </View>
  );
}

interface HealthBarProps {
  /** Health left, 0–1. */
  ratio: number;
  color: string;
  /** Where rounds end, 0–1 of the health: small notches. */
  notches?: readonly number[];
  height?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Health bar with the lost part lingering for a moment, so a big set looks like a big hit. */
export function HealthBar({ ratio, color, notches = [], height = 12, style, accessibilityLabel }: HealthBarProps) {
  const styles = useStyles();
  const now = useSharedValue(ratio);
  const trail = useSharedValue(ratio);
  useEffect(() => {
    now.value = withTiming(ratio, { duration: 180, easing: EASE_OUT });
    trail.value = withDelay(260, withTiming(ratio, { duration: 460, easing: EASE_OUT }));
  }, [ratio, now, trail]);
  const front = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, now.value)) * 100}%` }));
  const ghost = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, trail.value)) * 100}%` }));
  const low = ratio <= 0.25;
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
    >
      <Animated.View style={[styles.fill, { borderRadius: height / 2, backgroundColor: withAlpha(colors.text, 0.55) }, ghost]} />
      <Animated.View style={[styles.fill, { borderRadius: height / 2, backgroundColor: low ? colors.behind : readable(color) }, front]}>
        <View style={[styles.gloss, { height: Math.max(2, height * 0.24), top: height * 0.18, borderRadius: height }]} />
      </Animated.View>
      {notches.map((n, i) => (n > 0.01 && n < 0.99 ? <View key={i} style={[styles.notch, { left: `${n * 100}%` }]} /> : null))}
    </View>
  );
}

/** A rubber stamp that lands on the page: KNOCKED OUT. */
export function Stamp({ label, color = colors.accent, size = 30, delay = 0, style }: { label: string; color?: string; size?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const reduce = useReducedMotionSetting();
  const landed = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    landed.value = reduce ? 1 : withDelay(delay, withSpring(1, SPRING));
  }, [delay, reduce, landed]);
  const drop = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.value * 2), transform: [{ rotate: '-6deg' }, { scale: 2.2 - 1.2 * landed.value }] }));
  return (
    <Animated.View style={[styles.stamp, { borderColor: color, backgroundColor: withAlpha(colors.background, 0.78) }, drop, style]}>
      <Text style={[styles.stampText, { color, fontSize: size, lineHeight: size * 1.12 }]}>{label}</Text>
    </Animated.View>
  );
}

/** Printed ink: the same on every theme. */
export const COMIC = { yellow: '#FFD23F', lime: '#D6F45B' } as const;

/** A burst with sixteen uneven spikes in a 100 by 76 box. */
export const BURST = (() => {
  let d = '';
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU - Math.PI / 2;
    const r = i % 2 ? 0.7 : 0.9 + 0.09 * Math.sin(i * 2.7);
    d += `${i ? 'L' : 'M'}${(50 + Math.cos(a) * 49 * r).toFixed(1)} ${(38 + Math.sin(a) * 37 * r).toFixed(1)}`;
  }
  return `${d}Z`;
})();

/** A blow landing: a spiky burst with a word in it, gone in a moment. Give every blow its own key. */
export function Impact({ label, color = COMIC.yellow, size = 78, style }: { label: string; color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const reduce = useReducedMotionSetting();
  // 0 to 1 it lands, 1 to 2 it fades.
  const t = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    const leave = withDelay(reduce ? 700 : 430, withTiming(2, { duration: 240 }));
    t.value = reduce ? leave : withSequence(withSpring(1, SPRING), leave);
  }, [reduce, t]);
  const look = useAnimatedStyle(() => ({
    opacity: t.value <= 1 ? Math.min(1, t.value * 2.5) : 2 - t.value,
    transform: [{ rotate: '-9deg' }, { scale: t.value <= 1 ? 0.35 + 0.65 * t.value : 1 + (t.value - 1) * 0.25 }],
  }));
  const fontSize = Math.min(size * 0.3, (size * 0.98) / Math.max(3, label.length));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.impact, { width: size, height: size * 0.76 }, look, style]}>
      <Svg width={size} height={size * 0.76} viewBox="0 0 100 76" style={StyleSheet.absoluteFill}>
        <Path d={BURST} fill={color} stroke="#141218" strokeWidth={3} strokeLinejoin="round" />
      </Svg>
      <Text style={[styles.impactText, { fontSize, lineHeight: fontSize * 1.2 }]}>{label}</Text>
    </Animated.View>
  );
}

const useStyles = makeStyles(() => ({
  bubbleSmall: { borderRadius: 13, paddingHorizontal: 11, paddingVertical: 7 },
  bubbleTextSmall: { fontSize: 13.5, lineHeight: 17, letterSpacing: -0.1, textAlign: 'left' },
  impact: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  impactText: { fontFamily: fonts.display, letterSpacing: -0.3, color: '#141218' },
  bubble: { backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 15, paddingVertical: 10, borderWidth: colors.scheme === 'light' ? 2 : 0, borderColor: '#17171B' },
  bubbleQuiet: { backgroundColor: colors.surfaceRaised, borderWidth: 0 },
  tail: { position: 'absolute', width: 14, height: 14, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }], borderRadius: 2 },
  bubbleText: { fontFamily: fonts.display, fontSize: 15.5, lineHeight: 20, letterSpacing: -0.2, color: '#17171B', textAlign: 'center' },
  bubbleTextQuiet: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  track: { backgroundColor: withAlpha(colors.text, 0.12), overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  gloss: { position: 'absolute', left: 4, right: 6, backgroundColor: 'rgba(255,255,255,0.38)' },
  notch: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: colors.background, opacity: 0.7 },
  stamp: { borderWidth: 3.5, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 4 },
  stampText: { fontFamily: fonts.display, letterSpacing: 0.5, textTransform: 'uppercase' },
}));
