import React, { memo } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { insideOf } from '../content/moves';
import { WORKOUT_SEEDS } from '../content/seed';
import type { WorkoutRow } from '../db/schema';
import type { Medal } from '../domain/medals';
import type { WorkoutStructure } from '../domain/types';
import { formatScore, minutesLabel } from '../domain/utils';
import { formatLabel } from '../engine/workoutEngine';
import { colors, fonts, makeStyles, radius, readable, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { MedalMark } from './Medal';
import { MonsterTile } from './Monster';
import { Text } from './Text';
import { Pill } from './ui';

interface WorkoutTileProps {
  workout: WorkoutRow;
  pb?: { completionMs: number; scoreType?: string | null; scoreReps?: number | null } | null;
  /** Finished at least once. */
  beaten?: boolean;
  medal?: Medal | null;
  /** What makes this one a good choice for this athlete: "fits you". */
  mark?: string | null;
  tag?: string;
  onPress: () => void;
}

/** One workout in a list: its monster, what is in it, how long it takes and your best. */
export const WorkoutTile = memo(function WorkoutTile({ workout: w, pb, beaten = false, medal, mark, tag, onPress }: WorkoutTileProps) {
  const styles = useStyles();
  const inside = insideOf(w.id);
  const minutes = minutesLabel(w.estimatedMinutesMin, w.estimatedMinutesMax);
  const format = formatLabel(w.format as WorkoutStructure['format']);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${w.name}. ${format}, ${minutes}.${inside ? ` ${inside.moves}.` : ''}${beaten ? ' Beaten.' : ''}${medal ? ` ${medal} medal.` : ''}${pb ? ` Best ${formatScore(pb)}.` : ''}${mark ? ` It is ${mark}.` : ''}`}
      style={(state) => [styles.tile, (state as { hovered?: boolean }).hovered && styles.hover, state.pressed && styles.pressed]}
    >
      <View>
        <MonsterTile workoutId={w.id} color={w.identityColor} size={64} />
        {medal ? (
          <MedalMark medal={medal} size={26} style={styles.medal} />
        ) : beaten ? (
          <View style={[styles.check, { backgroundColor: readable(w.identityColor) }]}>
            <Icon name="check" size={10} color={colors.background} strokeWidth={4} />
          </View>
        ) : null}
      </View>
      <View style={styles.fill}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.5}>
            {w.name}
          </Text>
          {tag ? <Pill label={tag} /> : null}
          {mark ? (
            <Text style={styles.kind} numberOfLines={1} maxFontSizeMultiplier={1.35}>
              {mark}
            </Text>
          ) : null}
        </View>
        <Text style={styles.moves} numberOfLines={1}>
          {inside?.moves ?? w.description ?? 'Your own creation'}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {minutes} · {format}
        </Text>
      </View>
      {pb ? (
        <View style={styles.pb}>
          <Text style={styles.pbValue}>{formatScore(pb)}</Text>
          <Text style={styles.pbLabel}>best</Text>
        </View>
      ) : (
        <Icon name="forward" size={16} color={colors.textMuted} />
      )}
    </Pressable>
  );
});

const COLORS = new Map(WORKOUT_SEEDS.map((w) => [w.id, w.identityColor]));

/** A few monsters standing shoulder to shoulder, for programs and other groups of workouts. */
export function MonsterLineup({ ids, size = 44, max = 5, style }: { ids: readonly string[]; size?: number; max?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const known = [...new Set(ids)].filter((id) => COLORS.has(id)).slice(0, max);
  return (
    <View style={[styles.lineup, style]}>
      {known.map((id, i) => (
        <View key={id} style={[styles.member, { borderRadius: size * 0.28 + 2, marginLeft: i ? -size * 0.2 : 0, zIndex: known.length - i }]}>
          <MonsterTile workoutId={id} color={COLORS.get(id)!} size={size} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  fill: { flex: 1 },
  pressed: { opacity: 0.8 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, paddingRight: 14, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  hover: { backgroundColor: colors.surfaceRaised },
  medal: { position: 'absolute', right: -7, bottom: -6 },
  check: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  // A name is never cut for what is written next to it: that goes under it instead.
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  name: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, letterSpacing: 0.1, color: colors.text, flexShrink: 1 },
  moves: { ...typography.caption, color: colors.textSecondary },
  kind: { ...typography.caption, color: colors.ahead, flexShrink: 0 },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 1 },
  pb: { alignItems: 'flex-end' },
  pbValue: { ...typography.figure, color: colors.pb },
  pbLabel: { ...typography.caption, fontSize: 11, lineHeight: 14, color: colors.textMuted },
  lineup: { flexDirection: 'row', alignItems: 'center' },
  member: { borderWidth: 2, borderColor: colors.surface },
}));
