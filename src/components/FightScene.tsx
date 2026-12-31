import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { HAT_RISE } from '../animation/hats';
import { finalMood, type BattleStyle } from '../domain/battle';
import { haptic, playSound } from '../services/cues';
import { useSettings } from '../store/settingsStore';
import { colors, fonts, makeStyles, readable, spacing } from '../theme';
import { Bubble, Stamp } from './Arena';
import { HERO_BOX, HeroFigure, PUNCH } from './ExerciseAnimation';
import { headroom, Monster } from './Monster';
import { SPRING_SOFT, useReducedMotionSetting } from './motion';
import { Text } from './Text';

/** Where the ground is in the hero's frame and in a monster's, as a fraction of their size. */
const HERO_FLOOR = (92 - HERO_BOX.y) / HERO_BOX.size;
const MONSTER_FLOOR = 100 / 110;
/** Nothing but air above the hero's head in his frame, as a fraction of its size. A hat takes some of it. */
const HERO_AIR = 0.1;

/** What is left of that air under the hat he wears. Negative when the hat sticks out of the frame. */
function useAir(size: number) {
  const hat = useSettings((s) => s.hat);
  return size * (HERO_AIR - (hat ? HAT_RISE[hat] / HERO_BOX.size : 0));
}

interface SceneProps {
  workoutId: string;
  name: string;
  color: string;
  style: BattleStyle;
  /** Room for the two of them. */
  width: number;
  /** What the monster has to say. */
  line: string;
}

/** Before the bell: the hero walks in from the left, the monster from the right. */
export function VersusScene({ workoutId, name, color, style, width, line }: SceneProps) {
  const styles = useStyles();
  const reduce = useReducedMotionSetting();
  const size = Math.min(188, width * 0.5);
  const drop = size * (HERO_FLOOR - MONSTER_FLOOR);
  const mood = style === 'wake' ? 'sleep' : 'idle';
  // A low monster lets the bubble come down to the top of the hero's head, or of his hat.
  const bare = Math.min(useAir(size), drop + size * headroom(workoutId, color, mood) - 10);
  const come = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    come.value = withSpring(1, SPRING_SOFT);
  }, [come]);
  const fromLeft = useAnimatedStyle(() => ({ opacity: Math.min(1, come.value * 1.6), transform: [{ translateX: (come.value - 1) * size }] }));
  const fromRight = useAnimatedStyle(() => ({ opacity: Math.min(1, come.value * 1.6), transform: [{ translateX: (1 - come.value) * size }] }));
  return (
    <View style={[styles.scene, { width }]}>
      <Bubble tail="bottom" offset={0.76} style={[styles.taunt, { marginBottom: 10 - Math.max(0, bare) }]}>
        {line}
      </Bubble>
      <View style={styles.pair}>
        <Animated.View style={[{ marginTop: drop }, fromRight]}>
          <Monster workoutId={workoutId} color={color} size={size} mood={mood} alive accessibilityLabel={name} />
        </Animated.View>
        <Animated.View style={fromLeft}>
          <HeroFigure act={style === 'fight' ? 'ready' : 'idle'} size={size} />
        </Animated.View>
      </View>
      <View style={[styles.corners, { width: size * 2 }]}>
        <Text style={styles.corner}>You</Text>
        <Text style={[styles.corner, { color: readable(color) }]} numberOfLines={1} adjustsFontSizeToFit>
          {name}
        </Text>
      </View>
    </View>
  );
}

/** won: finished. capped: the clock saved the monster. left: the athlete stopped early. */
export type Outcome = 'won' | 'capped' | 'left';

/** What is stamped over a monster that has had enough. */
const STAMP: Record<BattleStyle, string> = { fight: 'Knocked out', wake: 'Wide awake', calm: 'Fast asleep' };

interface EndProps extends SceneProps {
  outcome: Outcome;
  /** Throw the last punch now instead of only showing how it ended. */
  live?: boolean;
  best?: boolean;
  onLanded?: () => void;
}

/** After the bell. The hero ends every fight the same way: one punch, no comment. */
export function EndScene({ workoutId, name, color, style, width, line, outcome, live = false, best = false, onLanded }: EndProps) {
  const styles = useStyles();
  const reduce = useReducedMotionSetting();
  const won = outcome === 'won';
  const punch = won && live && style === 'fight' && !reduce;
  const [phase, setPhase] = useState<'wind-up' | 'down' | 'over'>(punch ? 'wind-up' : 'over');
  const [hit, setHit] = useState(0);
  const landed = useRef(onLanded);
  landed.current = onLanded;

  useEffect(() => {
    if (!punch) {
      landed.current?.();
      return;
    }
    const timers = [
      setTimeout(() => {
        setHit((n) => n + 1);
        playSound('ko');
        haptic('heavy');
        landed.current?.();
      }, PUNCH.atMs),
      setTimeout(() => setPhase('down'), PUNCH.atMs + 170),
      setTimeout(() => setPhase('over'), PUNCH.lengthMs + 150),
    ];
    return () => timers.forEach(clearTimeout);
  }, [punch]);

  const standing = phase === 'wind-up';
  const hero = Math.min(176, width * 0.52);
  const air = useAir(hero);
  const monster = hero * 0.92;
  // Close enough for the fist to land. Nobody stands that close to a monster they did not hit.
  const overlap = (hero * (1 - PUNCH.x) + monster * 0.3) * (won && style === 'fight' ? 1 : 0.4);
  const mood = won ? (standing ? 'worried' : finalMood(style, true)) : outcome === 'capped' ? 'worried' : finalMood(style, false);
  return (
    <View style={[styles.scene, { width }]}>
      <View style={[styles.lastWords, { marginBottom: Math.max(4, 12 - air) }]}>
        {standing ? null : (
          <Bubble tail="bottom" offset={0.72}>
            {line}
          </Bubble>
        )}
      </View>
      <View style={styles.pair}>
        <Monster
          workoutId={workoutId}
          color={color}
          size={monster}
          mood={mood}
          alive
          hit={hit}
          damage={style !== 'fight' ? 0 : won ? 2 : outcome === 'capped' ? 1 : 0}
          style={{ marginLeft: -overlap, marginTop: hero * HERO_FLOOR - monster * MONSTER_FLOOR }}
          accessibilityLabel={`${name}, ${won ? STAMP[style].toLowerCase() : 'still standing'}`}
        />
        <HeroFigure act={!won ? 'winded' : punch && phase !== 'over' ? 'punch' : best ? 'cheer' : 'idle'} size={hero} />
      </View>
      {won ? <View style={styles.verdict}>{standing ? null : <Stamp label={STAMP[style]} color={style === 'calm' ? colors.rest : best ? colors.pb : colors.accent} size={26} delay={punch ? 240 : 0} />}</View> : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  scene: { alignItems: 'center' },
  // Reversed, so the hero is painted last and the fist lands on top of the monster.
  pair: { flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'flex-start' },
  taunt: { marginBottom: spacing.sm, maxWidth: '100%' },
  corners: { flexDirection: 'row', marginTop: 4 },
  corner: { flex: 1, fontFamily: fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.2, color: colors.text, textAlign: 'center' },
  lastWords: { minHeight: 48, justifyContent: 'flex-end' },
  // Kept free from the start, so the score below does not jump when the stamp lands.
  verdict: { height: 46, marginTop: -24, alignItems: 'center' },
}));
