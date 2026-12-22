import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import type { SessionStage, StageKey } from '../content/featured';
import type { WorkoutRow } from '../db/schema';
import { colors, fonts, elevation, makeStyles, radius, readable, spacing, typography, withAlpha } from '../theme';
import { Button } from './Button';
import { ExerciseAnimation } from './ExerciseAnimation';
import { Icon } from './Icon';
import { popIn } from './motion';
import { ProgressBar } from './ui';

export const STAGE_LABEL: Record<StageKey, string> = { warmup: 'Warm-up', workout: 'Workout', cooldown: 'Cool-down' };

interface SessionCardProps {
  title: string;
  note: string;
  color: string;
  stages: (SessionStage & { workout: WorkoutRow })[];
  next: SessionStage | null;
  /** Movement shown in the corner: the first one of the main workout. */
  exerciseId?: string;
  easier?: WorkoutRow | null;
  starting?: boolean;
  onStart: (workoutId: string) => void;
  onOpen: (workoutId: string) => void;
}

/** Workout of the day: the whole session on one card, with one button that always starts the next part. */
export function SessionCard({ title, note, color, stages, next, exerciseId, easier, starting, onStart, onOpen }: SessionCardProps) {
  const styles = useStyles();
  const tint = readable(color);
  const done = stages.filter((s) => s.done).length;
  const minutes = stages.reduce((sum, s) => sum + (s.workout.estimatedMinutesMin + s.workout.estimatedMinutesMax) / 2, 0);
  const nextRow = next ? stages.find((s) => s.key === next.key) : undefined;
  const workoutDone = stages.some((s) => s.key === 'workout' && s.done);

  return (
    <View style={[styles.card, { borderColor: withAlpha(tint, 0.3) }]}>
      <View style={styles.top}>
        <View style={styles.fill}>
          <Text style={[styles.eyebrow, { color: tint }]}>{next ? `About ${Math.round(minutes)} min` : 'Session complete'}</Text>
          <Text style={styles.name} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Text>
          <Text style={styles.note}>{next ? note : 'All done for today. See you at the next one.'}</Text>
        </View>
        {exerciseId ? <ExerciseAnimation exerciseId={exerciseId} size={104} color={tint} background={null} playing={!!next} /> : null}
      </View>

      <ProgressBar progress={done / stages.length} color={tint} />

      <View>
        {stages.map((s, i) => {
          const current = next?.key === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => onOpen(s.workout.id)}
              accessibilityRole="button"
              accessibilityLabel={`${STAGE_LABEL[s.key]}: ${s.workout.name}${s.done ? ', done' : current ? ', next' : ''}. See what is inside.`}
              style={(st) => [styles.stage, i > 0 && styles.divider, st.pressed && styles.pressed]}
            >
              <View style={[styles.dot, current && { borderColor: tint }, s.done && { backgroundColor: tint, borderColor: tint }]}>
                {s.done ? (
                  <Animated.View entering={popIn()}>
                    <Icon name="check" size={13} color={colors.background} strokeWidth={3} />
                  </Animated.View>
                ) : (
                  <Text style={[styles.dotText, current && { color: tint }]}>{i + 1}</Text>
                )}
              </View>
              <View style={styles.fill}>
                <Text style={[styles.stageName, s.done && styles.stageDone]}>{s.workout.name}</Text>
                <Text style={styles.stageMeta}>
                  {STAGE_LABEL[s.key]} · {s.workout.estimatedMinutesMin}–{s.workout.estimatedMinutesMax} min
                </Text>
              </View>
              <Icon name="forward" size={16} color={colors.textMuted} />
            </Pressable>
          );
        })}
      </View>

      {nextRow ? (
        <Button title={`Start ${nextRow.key === 'workout' ? nextRow.workout.name : STAGE_LABEL[nextRow.key].toLowerCase()}`} icon="play" size="lg" loading={starting} onPress={() => onStart(nextRow.workout.id)} />
      ) : null}
      {next && easier && !workoutDone ? (
        <Button title={`Rough day? ${easier.name}, ${easier.estimatedMinutesMin}–${easier.estimatedMinutesMax} min`} variant="ghost" size="sm" onPress={() => onOpen(easier.id)} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl + 4, borderWidth: 1, padding: spacing.lg - 4, gap: spacing.md, ...elevation(1) },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  eyebrow: { ...typography.overline },
  name: { ...typography.display, color: colors.text, letterSpacing: -0.8, marginTop: 4 },
  note: { ...typography.callout, color: colors.textSecondary, marginTop: 4 },
  stage: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 2, minHeight: 58, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  dotText: { ...typography.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  stageName: { fontFamily: fonts.display, fontSize: 16, lineHeight: 21, letterSpacing: 0.2, color: colors.text },
  stageDone: { color: colors.textMuted },
  stageMeta: { ...typography.caption, color: colors.textMuted, marginTop: 1 },
}));
