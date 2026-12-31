import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DailyPlan, SessionStage, StageKey } from '../content/daily';
import { banter, monsterCard } from '../content/monsters';
import { storyOf } from '../content/stories';
import type { WorkoutRow } from '../db/schema';
import type { Medal } from '../domain/medals';
import type { PartialKey, WorkoutStructure } from '../domain/types';
import { battleStyle, finalMood } from '../domain/battle';
import { formatScore, minutesLabel } from '../domain/utils';
import { minutesRange } from '../engine/workoutEngine';
import { useLayout } from '../hooks/useLayout';
import type { DareToday } from '../services/rewardService';
import { colors, elevation, fonts, makeStyles, radius, readable, spacing, typography, withAlpha } from '../theme';
import { arenaTint, Bubble, FocusLines, Stamp } from './Arena';
import { Button } from './Button';
import { Icon } from './Icon';
import { MedalMark } from './Medal';
import { headroom, Monster, MonsterTile } from './Monster';
import { PressableScale } from './motion';
import { DareLine } from './Rewards';
import { Text, TextLimit } from './Text';
import { Card, Pill } from './ui';

export const STAGE_LABEL: Record<StageKey, string> = { warmup: 'Warm-up', workout: 'Fight', cooldown: 'Cool-down' };
const SIZES: { key: PartialKey; label: string; name: string }[] = [
  { key: 'full', label: 'Full', name: 'Full size' },
  { key: 'three_quarter', label: '¾', name: 'Three quarters' },
  { key: 'half', label: '½', name: 'Half' },
];

/** What the header, the names and the start button take on a phone, and the rows that may join them. */
const FIXED = 556;
const DARE_ROW = 84;
const SIZE_ROW = 70;
const SWAP_ROW = 30;

/**
 * The start button is always in view without scrolling. The monster gets the room that is left; on
 * tall phones the sizes fit in as well, on low ones the dare waits below the button.
 */
function fold(room: number, dare: boolean, swaps: boolean) {
  const alone = room - FIXED;
  const withDare = alone - (dare ? DARE_ROW : 0);
  const withSizes = withDare - SIZE_ROW - (swaps ? SWAP_ROW : 0);
  const size = withSizes >= 150 ? withSizes : withDare >= 110 ? withDare : alone;
  return { size: Math.round(Math.max(100, Math.min(190, size))), dareFirst: withDare >= 110 };
}

export type DailyStage = SessionStage & { workout: WorkoutRow };

interface DailyCardProps {
  plan: DailyPlan;
  workout: WorkoutRow;
  stages: DailyStage[];
  next: SessionStage | null;
  sizes: Partial<Record<PartialKey, WorkoutStructure>>;
  best?: { completionMs: number; scoreType?: string | null; scoreReps?: number | null } | null;
  /** How many times this one has already gone down. */
  wins: number;
  /** The best medal in today's size. */
  medal?: Medal | null;
  dare?: DareToday | null;
  /** On a day off: resting as planned, or fighting anyway. */
  dayOff?: 'rest' | 'fight' | null;
  onDayOff: (fight: boolean) => void;
  /** Whether anybody is around to fight on a day off. After pain there is not. */
  canFight?: boolean;
  /** Moves that were traded for the athlete's sake, and why. */
  swapped?: { count: number; why: string } | null;
  /** For some people the warm-up is not a suggestion: no button leads around it. */
  warmUpFirst?: boolean;
  confirming?: boolean;
  onConfirmDare: () => void;
  /** Which part is being started. */
  starting?: StageKey | null;
  onStart: (stage: DailyStage) => void;
  onOpen: (workoutId: string) => void;
  onSize: (key: PartialKey) => void;
  onSwap: () => void;
}

/** The workout of the day: today's monster, what it has to say, and one button that always starts the next part. */
export function DailyCard({ plan, workout, stages, next, sizes, best, wins, medal, dare, dayOff, onDayOff, canFight, swapped, warmUpFirst, confirming, onConfirmDare, starting, onStart, onOpen, onSize, onSwap }: DailyCardProps) {
  const styles = useStyles();
  const { height, isWide, bigText } = useLayout();
  const insets = useSafeAreaInsets();
  const { size, dareFirst } = isWide ? { size: 210, dareFirst: true } : fold(height - insets.top - Math.max(0, insets.bottom - 8), !!dare, !!swapped);
  const color = workout.identityColor;
  const tint = readable(color);
  const card = monsterCard(workout.id);
  const style = battleStyle(workout.kind);
  const fight = style === 'fight';
  const beaten = stages.some((s) => s.key === 'workout' && s.done);
  const nextStage = next ? stages.find((s) => s.key === next.key) : undefined;
  const fightStage = stages.find((s) => s.key === 'workout');
  const story = storyOf(workout.id);
  const mood = beaten ? finalMood(style, true) : 'idle';
  const line = beaten ? banter(fight ? 'ko' : 'asleep', plan.date) : wins > 0 && fight ? banter('rematch', plan.date) : card.taunt;

  const start = nextStage?.key === 'workout' ? (fight ? `Fight ${workout.name}` : dayOff === 'rest' ? 'Just stretch' : `Start ${workout.name}`) : nextStage?.key === 'warmup' ? 'Warm up' : nextStage?.key === 'cooldown' ? 'Cool down' : null;
  // The warm-up comes first, but nobody has to look for the way around it.
  const direct = nextStage?.key === 'warmup' && !warmUpFirst ? fightStage : undefined;

  const dareRow = dare ? <DareLine today={dare} busy={confirming} onConfirm={onConfirmDare} style={styles.dare} /> : null;
  const beside = bigText ? undefined : styles.flex;
  const startRow =
    nextStage && start ? (
      <View style={[styles.start, bigText && styles.startTall]}>
        <Button title={start} icon="play" size="lg" loading={starting === nextStage.key} onPress={() => onStart(nextStage)} style={beside} />
        {dayOff === 'rest' && canFight ? <Button title="Fight instead" icon="bolt" size="lg" variant="secondary" onPress={() => onDayOff(true)} style={beside} accessibilityHint="Turns the day off into a training day" /> : null}
        {direct ? <Button title={fight ? 'Fight now' : 'Skip it'} icon={fight ? 'bolt' : 'skip'} size="lg" variant="secondary" loading={starting === 'workout'} onPress={() => onStart(direct)} style={beside} accessibilityHint="Skips the warm-up" /> : null}
      </View>
    ) : null;

  return (
    <View style={[styles.card, { backgroundColor: arenaTint(color, 0.13), borderColor: withAlpha(tint, 0.28) }]}>
      <FocusLines color={tint} y={38} inner={27} opacity={colors.scheme === 'light' ? 0.2 : 0.13} />

      <View style={styles.tags}>
        <Pill label={dayOff === 'rest' ? 'Only if you feel like it' : dayOff === 'fight' ? 'Overtime' : story ? `${story.kind === 'boss' ? 'Boss' : 'Mission'} of the day` : fight ? 'Monster of the day' : 'Slow one of the day'} color={tint} />
        {wins > 0 ? <Pill label={fight ? `Rematch · beaten ${wins}×` : `Done ${wins}×`} /> : <Pill label="New here" />}
      </View>

      <Pressable onPress={() => onOpen(workout.id)} accessibilityRole="button" accessibilityLabel={`${workout.name}, ${card.species}. See what is inside.`} style={styles.stage}>
        <Bubble tail="bottom">{line}</Bubble>
        <Monster workoutId={workout.id} color={color} size={size} mood={mood} alive style={{ marginTop: 14 - size * headroom(workout.id, color, mood) }} accessibilityLabel={`${workout.name}: ${card.species}`} />
        {beaten ? <Stamp label={fight ? 'Knocked out' : 'Fast asleep'} color={fight ? colors.accent : colors.rest} size={24} style={styles.stamp} /> : null}
      </Pressable>

      <View style={styles.names}>
        <Text style={styles.name} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
          {workout.name}
        </Text>
        <View style={styles.record}>
          {medal ? <MedalMark medal={medal} size={20} /> : null}
          <Text style={styles.species}>
            {card.species}
            {best ? `, best ${formatScore(best)}` : ''}
          </Text>
        </View>
      </View>

      {dareFirst ? dareRow : null}
      {startRow}
      {dareFirst ? null : dareRow}
      {swapped && !beaten ? (
        <Pressable onPress={() => onOpen(workout.id)} accessibilityRole="button" accessibilityHint="Shows the moves" hitSlop={{ top: 6, bottom: 12 }} style={(st) => [styles.swapped, st.pressed && styles.pressed]}>
          <Icon name="swap" size={14} color={tint} strokeWidth={2.2} />
          <Text style={styles.swappedText} numberOfLines={1}>
            {swapped.count} {swapped.count === 1 ? 'move' : 'moves'} swapped: {swapped.why}
          </Text>
        </Pressable>
      ) : null}

      {!beaten && fight ? (
        <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel="Workout size">
          {SIZES.map((s) => {
            const structure = sizes[s.key];
            if (!structure) return null;
            const { min, max } = minutesRange(structure);
            const on = s.key === plan.partialKey;
            return (
              <PressableScale
                key={s.key}
                onPress={() => onSize(s.key)}
                scaleTo={0.96}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={`${s.name}, ${minutesLabel(min, max)}`}
                style={[styles.size, on && { backgroundColor: withAlpha(tint, 0.18), borderColor: tint }]}
              >
                <TextLimit max={1.35}>
                  <Text style={[styles.sizeLabel, on && { color: colors.text }]}>{s.label}</Text>
                  <Text style={styles.sizeMinutes}>{minutesLabel(min, max)}</Text>
                </TextLimit>
              </PressableScale>
            );
          })}
        </View>
      ) : null}

      {stages.length > 1 ? (
        <View style={styles.stages}>
          {stages.map((s, i) => {
            const current = next?.key === s.key;
            return (
              <React.Fragment key={s.key}>
                {i > 0 ? <View style={[styles.rail, stages[i - 1].done && { backgroundColor: tint }]} /> : null}
                <Pressable
                  onPress={() => onOpen(s.workout.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${STAGE_LABEL[s.key]}: ${s.workout.name}${s.done ? ', done' : current ? ', next' : ''}. See what is inside.`}
                  style={(st) => [styles.stop, st.pressed && styles.pressed]}
                >
                  <View style={[styles.stopFace, current && { borderColor: tint }]}>
                    <MonsterTile workoutId={s.workout.id} color={s.workout.identityColor} size={42} mood={s.done ? finalMood(battleStyle(s.workout.kind), true) : 'idle'} />
                    {s.done ? (
                      <View style={[styles.check, { backgroundColor: tint }]}>
                        <Icon name="check" size={10} color={colors.background} strokeWidth={3.5} />
                      </View>
                    ) : null}
                  </View>
                  <TextLimit max={1.2}>
                    <Text style={[styles.stopLabel, current && { color: colors.text }]}>{STAGE_LABEL[s.key]}</Text>
                    <Text style={styles.stopName} numberOfLines={1}>
                      {s.workout.name}
                    </Text>
                  </TextLimit>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      ) : null}

      {!beaten ? (
        <View style={styles.more}>
          <Button title="See the moves" variant="ghost" size="sm" icon="list" onPress={() => onOpen(workout.id)} />
          {plan.options.length > 1 ? <Button title={fight ? 'Another monster' : 'Another one'} variant="ghost" size="sm" icon="swap" onPress={onSwap} /> : null}
          {dayOff === 'fight' ? <Button title="Rest after all" variant="ghost" size="sm" icon="undo" onPress={() => onDayOff(false)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Who is waiting next: only an outline, so there is something to come back for. */
export function TomorrowCard({ plan, when, workout, onOpen }: { plan: DailyPlan; when: string; workout: WorkoutRow; onOpen: () => void }) {
  const styles = useStyles();
  // "Wednesday · Strong Wednesday" says it twice.
  const label = plan.theme.title.includes(when) ? 'Next up' : when;
  return (
    <Card onPress={onOpen} style={styles.tomorrow} accessibilityLabel={`${label}: ${plan.theme.title}, ${workout.name}`}>
      <MonsterTile workoutId={workout.id} color={workout.identityColor} size={56} silhouette={colors.scheme === 'light' ? '#A9ABB6' : '#4A4B57'} />
      <View style={styles.flex}>
        <Text style={styles.tomorrowLabel}>
          {label} · {plan.theme.title}
        </Text>
        <Text style={styles.tomorrowName}>{workout.name}</Text>
        <Text style={styles.tomorrowMore}>
          {monsterCard(workout.id).species}, {minutesLabel(workout.estimatedMinutesMin, workout.estimatedMinutesMax)}
        </Text>
      </View>
      <Icon name="forward" size={16} color={colors.textMuted} />
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  tomorrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tomorrowLabel: { ...typography.overline, color: colors.textMuted, marginBottom: 3 },
  tomorrowName: { ...typography.subheading, color: colors.text },
  tomorrowMore: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  card: { borderRadius: radius.xl + 6, borderWidth: 1, paddingHorizontal: spacing.md + 2, paddingTop: spacing.md, paddingBottom: spacing.md, overflow: 'hidden', ...elevation(1) },
  pressed: { opacity: 0.65 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center' },
  stage: { alignItems: 'center', marginTop: 12 },
  stamp: { position: 'absolute', bottom: 18 },
  names: { alignItems: 'center', gap: 2, marginTop: 2 },
  name: { ...typography.display, fontSize: 44, lineHeight: 48, color: colors.text, textAlign: 'center' },
  species: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  sizes: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  size: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md + 2, borderWidth: 1.5, borderColor: colors.border, backgroundColor: withAlpha(colors.background, 0.35) },
  sizeLabel: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, color: colors.textSecondary },
  sizeMinutes: { ...typography.caption, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  stages: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', marginTop: spacing.md + 2 },
  stop: { width: 88, alignItems: 'center' },
  stopFace: { padding: 3, borderRadius: 19, borderWidth: 2, borderColor: 'transparent' },
  check: { position: 'absolute', right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  stopLabel: { ...typography.caption, fontFamily: fonts.semibold, color: colors.textSecondary, marginTop: 4 },
  stopName: { ...typography.caption, fontSize: 11.5, lineHeight: 15, color: colors.textMuted },
  rail: { flex: 1, maxWidth: 34, height: 2, borderRadius: 1, backgroundColor: colors.borderStrong, marginTop: 25, marginHorizontal: -10 },
  start: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  startTall: { flexDirection: 'column' },
  record: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dare: { marginTop: spacing.md - 2 },
  more: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.sm, marginTop: 6 },
  swapped: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: SWAP_ROW - 8, marginTop: 8 },
  swappedText: { ...typography.caption, color: colors.textSecondary, flexShrink: 1 },
}));
