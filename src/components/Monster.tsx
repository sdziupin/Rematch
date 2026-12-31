import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { monsterOf } from '../monsters/cast';
import { crownOf, drawMonster, joinShapes, monsterTones, outlineShapes, type Mood, type Shape } from '../monsters/draw';
import { colors, mixHex, radius } from '../theme';
import { useThemeStore } from '../theme/themeStore';
import { SPRING_SOFT, useReducedMotionSetting } from './motion';

/** Below this size a monster is drawn with fewer details and a bolder contour. */
const SMALL = 72;

interface MonsterProps {
  workoutId: string;
  /** The workout's own colour; most monsters are painted in it. */
  color: string;
  size?: number;
  mood?: Mood;
  /** Breathe, blink and react. Off for lists. */
  alive?: boolean;
  /** Change it to land a blow: the monster flinches. */
  hit?: number;
  /** Plasters: 0 none, 2 plenty. */
  damage?: 0 | 1 | 2;
  /** One flat colour: a monster nobody has beaten yet. */
  silhouette?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const drawn = new Map<string, Shape[]>();
/** Drawings are pure, so each pose is worked out once and shared by every screen. */
function shapesOf(workoutId: string, color: string, mood: Mood, small: boolean, blink: boolean, damage: 0 | 1 | 2, outline: boolean): Shape[] {
  const key = `${workoutId}|${mood}|${small ? 1 : 0}|${blink ? 1 : 0}|${damage}|${outline ? 1 : 0}`;
  let shapes = drawn.get(key);
  if (!shapes) {
    if (drawn.size > 900) drawn.clear();
    const all = drawMonster(monsterOf(workoutId, color).drawing, { mood, small, blink: blink ? 1 : 0, damage });
    shapes = outline ? outlineShapes(all) : joinShapes(all);
    drawn.set(key, shapes);
  }
  return shapes;
}

/** Room around the box for raised fists, stars and sweat drops. */
const ROOMY = '-5 -8 110 110';
const TIGHT = '0 0 100 100';
/** The empty part of its frame above a monster's head, as a fraction of its size. */
export const headroom = (workoutId: string, color: string, mood: Mood = 'idle') => (crownOf(monsterOf(workoutId, color).drawing, mood) + 8) / 110;
/** How long a flinch lasts. */
const HURT_MS = 380;

function useBlink(on: boolean): boolean {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!on) {
      setShut(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        setShut(true);
        timer = setTimeout(() => {
          setShut(false);
          wait();
        }, 130);
      }, 1900 + Math.random() * 3200);
    };
    wait();
    return () => clearTimeout(timer);
  }, [on]);
  return shut;
}

type PictureProps = Required<Pick<MonsterProps, 'workoutId' | 'color' | 'size' | 'mood' | 'damage'>> & Pick<MonsterProps, 'silhouette'> & { blink?: boolean; roomy: boolean };

/** A drawing's shapes in its colours, or all in one. Goes inside an Svg. */
export function MonsterPaths({ workoutId, color, mood = 'idle', small = false, blink = false, damage = 0, silhouette, surface, light }: { workoutId: string; color: string; mood?: Mood; small?: boolean; blink?: boolean; damage?: 0 | 1 | 2; silhouette?: string; /** What it stands on, for its shadow. */ surface: string; light: boolean }) {
  const tones = useMemo(() => monsterTones(monsterOf(workoutId, color).colors, { surface, light }), [workoutId, color, surface, light]);
  return shapesOf(workoutId, color, mood, small, blink, damage, !!silhouette).map((s, i) => (
    <Path
      key={i}
      d={s.d}
      fill={s.fill ? (silhouette ?? tones[s.fill]) : 'none'}
      stroke={s.stroke ? (silhouette ?? tones[s.stroke]) : 'none'}
      strokeWidth={s.stroke ? (s.width ?? 1) : 0}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={s.opacity ?? 1}
    />
  ));
}

/** The drawing alone. Lists show dozens of these, so nothing in here animates or subscribes to more than the theme. */
const Picture = memo(function Picture({ workoutId, color, size, mood, damage, silhouette, blink = false, roomy }: PictureProps) {
  // `colors` is rewritten in place, so the theme version stands in for it.
  useThemeStore((s) => s.version);
  return (
    <Svg width={size} height={size} viewBox={roomy ? ROOMY : TIGHT}>
      <MonsterPaths workoutId={workoutId} color={color} mood={mood} small={size < SMALL} blink={blink} damage={damage} silhouette={silhouette} surface={colors.surfaceRaised} light={colors.scheme === 'light'} />
    </Svg>
  );
});

/** A workout's monster. Every workout has one; workouts the athlete built get their own too. */
export const Monster = memo(function Monster(props: MonsterProps) {
  if (props.alive) return <LiveMonster {...props} />;
  const { workoutId, color, size = 160, mood = 'idle', damage = 0, silhouette, style, accessibilityLabel } = props;
  return (
    <View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel ?? 'Monster'}>
      <Picture workoutId={workoutId} color={color} size={size} mood={mood} damage={damage} silhouette={silhouette} roomy={mood === 'ko'} />
    </View>
  );
});

function LiveMonster({ workoutId, color, size = 160, mood = 'idle', hit = 0, damage = 0, silhouette, style, accessibilityLabel }: MonsterProps) {
  const reduce = useReducedMotionSetting();
  const focused = useIsFocused();
  const moving = !reduce && focused;
  const blink = useBlink(moving && (mood === 'idle' || mood === 'worried'));

  // -- Being hit ------------------------------------------------------------
  const [hurting, setHurting] = useState(false);
  const shake = useSharedValue(0);
  const lastHit = useRef(hit);
  useEffect(() => {
    if (hit === lastHit.current) return;
    lastHit.current = hit;
    if (mood === 'ko') return;
    setHurting(true);
    const timer = setTimeout(() => setHurting(false), HURT_MS);
    if (!reduce) {
      cancelAnimation(shake);
      shake.value = withSequence(withTiming(1, { duration: 50 }), withTiming(-0.7, { duration: 70 }), withTiming(0.4, { duration: 70 }), withTiming(0, { duration: 110 }));
    }
    return () => clearTimeout(timer);
  }, [hit, mood, reduce, shake]);

  // -- Breathing, and landing flat when it is over ----------------------------
  const breath = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(breath);
    if (!moving || mood === 'ko') {
      breath.value = withTiming(0, { duration: 160 });
      return;
    }
    const pace = mood === 'laugh' ? 190 : mood === 'worried' ? 420 : mood === 'sleep' ? 1700 : 980;
    breath.value = withRepeat(withTiming(1, { duration: pace, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(breath);
  }, [moving, mood, breath]);

  const fall = useSharedValue(0);
  const wasOut = useRef(mood === 'ko');
  useEffect(() => {
    const out = mood === 'ko';
    if (out === wasOut.current) return;
    wasOut.current = out;
    if (!out || reduce) return;
    fall.value = 1;
    fall.value = withDelay(20, withSpring(0, { ...SPRING_SOFT, damping: 7, stiffness: 260 }));
  }, [mood, reduce, fall]);

  const depth = mood === 'laugh' ? 0.05 : mood === 'sleep' ? 0.045 : 0.03;
  const animated = useAnimatedStyle(() => {
    const tall = 1 + breath.value * depth + fall.value * 0.28;
    const wide = 1 - breath.value * depth * 0.55 - fall.value * 0.12;
    return {
      transform: [
        { translateX: shake.value * size * 0.05 },
        // Scale about the feet, not the middle.
        { translateY: -(tall - 1) * size * 0.4 },
        { rotate: `${shake.value * 5}deg` },
        { scaleX: wide },
        { scaleY: tall },
      ],
    };
  });

  return (
    <Animated.View style={[{ width: size, height: size }, style, animated]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel ?? 'Monster'}>
      <Picture workoutId={workoutId} color={color} size={size} mood={hurting && mood !== 'ko' ? 'hurt' : mood} damage={damage} silhouette={silhouette} blink={blink} roomy />
    </Animated.View>
  );
}

/** A monster on a tile tinted in its workout's colour: the workout's mark in lists. */
export const MonsterTile = memo(function MonsterTile({ workoutId, color, size = 52, mood, silhouette, drawn: ready = true, style }: { workoutId: string; color: string; size?: number; mood?: Mood; silhouette?: string; /** False while a long list is still being filled in. */ drawn?: boolean; style?: StyleProp<ViewStyle> }) {
  const inner = Math.round(size * 0.9);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[{ width: size, height: size, borderRadius: Math.min(radius.lg, size * 0.28), backgroundColor: mixHex(colors.surfaceRaised, color, colors.scheme === 'light' ? 0.2 : 0.17), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}
    >
      {ready ? <Monster workoutId={workoutId} color={color} size={inner} mood={mood} silhouette={silhouette} /> : null}
    </View>
  );
});

/** The paper left around a cut-out monster, and the room that takes. */
const PAPER = 11;
const CUT_OUT = '-10 -11 120 122';

/**
 * A monster on a sticker: cut out with a white edge. Until it is earned the page only shows where
 * it goes.
 */
export const MonsterSticker = memo(function MonsterSticker({ workoutId, color, size = 84, mood = 'idle', earned = true, style }: { workoutId: string; color: string; size?: number; mood?: Mood; earned?: boolean; style?: StyleProp<ViewStyle> }) {
  const version = useThemeStore((s) => s.version);
  const light = colors.scheme === 'light';
  const tones = useMemo(() => monsterTones(monsterOf(workoutId, color).colors, { surface: '#FFFFFF', light: true }), [workoutId, color, version]);
  const small = size < SMALL;
  const outline = shapesOf(workoutId, color, mood, small, false, 0, true);
  const edge = (paint: string, extra: number, lower = 0) =>
    outline.map((s, i) => <Path key={`${paint}${extra}${lower}${i}`} d={s.d} transform={lower ? `translate(0 ${lower})` : undefined} fill={s.fill ? paint : 'none'} stroke={paint} strokeWidth={(s.stroke ? (s.width ?? 1) : 0) + extra} strokeLinecap="round" strokeLinejoin="round" />);
  return (
    <View style={[{ width: size, height: size }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={size} height={size} viewBox={CUT_OUT}>
        {earned ? (
          <>
            {edge(light ? '#B9BBC6' : '#000000', PAPER + 1, 2.5)}
            {edge('#FFFFFF', PAPER)}
            {shapesOf(workoutId, color, mood, small, false, 0, false).map((s, i) =>
              // On paper there is no floor to throw a shadow on.
              s.fill === 'shadow' ? null : (
                <Path key={i} d={s.d} fill={s.fill ? tones[s.fill] : 'none'} stroke={s.stroke ? tones[s.stroke] : 'none'} strokeWidth={s.stroke ? (s.width ?? 1) : 0} strokeLinecap="round" strokeLinejoin="round" opacity={s.opacity ?? 1} />
              ),
            )}
          </>
        ) : (
          <>
            {edge(colors.borderStrong, PAPER)}
            {edge(colors.surface, PAPER - 5)}
          </>
        )}
      </Svg>
    </View>
  );
});
