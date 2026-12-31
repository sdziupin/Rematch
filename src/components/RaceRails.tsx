import React, { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { HERO_ACTS } from '../animation/motions/hero';
import { colors, typography, makeStyles } from '../theme';
import { formatDelta, formatRepDelta } from '../domain/utils';
import type { Medal } from '../domain/medals';
import { MotionFigure } from './ExerciseAnimation';
import { MedalMark } from './Medal';
import { Text } from './Text';

/** The hero's face, cut out of his drawing. */
const FACE = { x: 41.4, y: 15, size: 14.8 };
const FACE_SIZE = 26;

/** Closer than this share of the lane, one face would hide the other. */
const LEVEL = 0.05;
const PEEK = 14;

/** One lane, two runners: you, and past you as a pale copy, who peeks out from whichever side he is on. */
export function RaceTrack({ you, opponent, behind: losing = false, medal = null }: { you: number; opponent: number; /** The rival got to the last split first. */ behind?: boolean; /** Racing the pace of a medal, not past you. */ medal?: Medal | null }) {
  const styles = useStyles();
  const at = useGlide(you);
  const ghostAt = useGlide(opponent);
  const gap = clamp(opponent) - clamp(you);
  const aside = Math.abs(gap) >= LEVEL ? 0 : gap > 0 || (gap === 0 && losing) ? PEEK : -PEEK;
  const peek = useSharedValue(aside);
  useEffect(() => {
    peek.value = withTiming(aside, { duration: 260, reduceMotion: ReduceMotion.System });
  }, [aside, peek]);
  const run = useAnimatedStyle(() => ({ width: `${at.value * 100}%` }));
  const front = useAnimatedStyle(() => ({ left: `${at.value * 100}%` }));
  const behind = useAnimatedStyle(() => ({ left: `${ghostAt.value * 100}%`, transform: [{ translateX: peek.value }] }));
  return (
    <View style={styles.lane} accessible accessibilityLabel={`You ${Math.round(clamp(you) * 100)} percent, ${medal ? `${medal} pace` : 'past you'} ${Math.round(clamp(opponent) * 100)} percent`}>
      <View style={styles.track} />
      <Animated.View style={[styles.run, run]} />
      <Animated.View style={[styles.runner, styles.ghost, behind]}>
        {medal ? <MedalMark medal={medal} size={FACE_SIZE - 2} /> : <Face opacity={0.5} past />}
      </Animated.View>
      <Animated.View style={[styles.runner, styles.you, front]}>
        <Face />
      </Animated.View>
    </View>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

/** Glides across the tick interval, so both runners move continuously and not in 200 ms steps. */
function useGlide(progress: number) {
  const p = clamp(progress);
  const v = useSharedValue(p);
  useEffect(() => {
    v.value = withTiming(p, { duration: 260, easing: Easing.linear, reduceMotion: ReduceMotion.System });
  }, [p, v]);
  return v;
}

/** Your face, or past you's when it is pale. Past you had not earned any hats yet. */
export const Face = memo(function Face({ opacity = 1, size = FACE_SIZE - 4, past = false }: { opacity?: number; size?: number; past?: boolean }) {
  return <MotionFigure motion={HERO_ACTS.idle} box={FACE} hat={past ? null : undefined} floor={false} playing={false} size={size} background={null} style={{ opacity }} />;
});

export function CheckpointBreakdown({ items, unit = 'time' }: { items: { label: string; deltaMs: number; repDelta?: number }[]; unit?: 'time' | 'reps' }) {
  const styles = useStyles();
  const values = items.map((item) => (unit === 'reps' ? item.repDelta ?? 0 : item.deltaMs));
  const max = Math.max(1, ...values.map((v) => Math.abs(v)));
  return (
    <View>
      {items.map((item, i) => {
        const value = values[i];
        const good = unit === 'reps' ? value >= 0 : value <= 0;
        const color = value === 0 ? colors.textSecondary : good ? colors.ahead : colors.behind;
        return (
          <View key={`${item.label}-${i}`} style={[styles.row, i === items.length - 1 && styles.rowLast]}>
            <Text style={styles.rowLabel}>{item.label}</Text>
            <View style={styles.deltaTrack}>
              <View style={[styles.deltaBar, { width: `${(Math.abs(value) / max) * 100}%`, backgroundColor: color }]} />
            </View>
            <Text style={[styles.rowDelta, { color }]}>{unit === 'reps' ? formatRepDelta(value) : formatDelta(value)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  // Inset by half a face, so nobody runs off the end.
  lane: { height: FACE_SIZE, marginHorizontal: FACE_SIZE / 2, justifyContent: 'center' },
  track: { position: 'absolute', left: -FACE_SIZE / 2, right: -FACE_SIZE / 2, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHover },
  run: { position: 'absolute', left: -FACE_SIZE / 2, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  runner: { position: 'absolute', width: FACE_SIZE, height: FACE_SIZE, borderRadius: FACE_SIZE / 2, marginLeft: -FACE_SIZE / 2, borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  you: { borderColor: colors.accent, backgroundColor: colors.surfaceRaised },
  ghost: { borderColor: colors.textMuted, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { ...typography.callout, color: colors.text, minWidth: 76, maxWidth: '45%' },
  deltaTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  deltaBar: { height: 4, borderRadius: 2, opacity: 0.85 },
  rowDelta: { ...typography.figure, minWidth: 72, textAlign: 'right' },
}));
