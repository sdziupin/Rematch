import React from 'react';
import { View } from 'react-native';
import { DAY_NAMES } from '../domain/athlete';
import { dayAt, formatCount, formatSleep, freshReading, hasHealthData, lastSevenDays, otherWorkouts, shortDay, updatedLabel, weekLine, weekTotals, workoutLine, type HealthStrip } from '../domain/healthView';
import type { HealthReadState, HealthSnapshot } from '../services/healthService';
import { colors, fonts, makeStyles, spacing, typography, withAlpha } from '../theme';
import { Button } from './Button';
import { Text } from './Text';
import { Card, Stat } from './ui';

/** Older than this and a reading says nothing about today. */
const VITALS_DAYS = 14;
const WEIGHT_DAYS = 60;
const OTHERS_SHOWN = 3;
const BAR_HEIGHT = 64;

export interface HealthCardProps {
  state: Exclude<HealthReadState, 'unsupported'>;
  snapshot: HealthSnapshot | null;
  /** The health store by the name people know it. */
  provider: string;
  /** 0 = Sunday, 1 = Monday. */
  weekStartsOn: number;
  now: number;
  busy?: boolean;
  onTurnOn: () => void;
  onAllow: () => void;
  onOpenHealth: () => void;
}

/** The rest of the day: what the phone, the watch and other apps know about it. */
export function HealthCard({ state, snapshot, provider, weekStartsOn, now, busy, onTurnOn, onAllow, onOpenHealth }: HealthCardProps) {
  const styles = useStyles();
  const filled = state === 'ready' && hasHealthData(snapshot);

  let body: React.ReactNode;
  if (state === 'off') {
    body = <Ask text="Steps, active energy, sleep and training from your other apps can show here." action="Turn on in Profile" onPress={onTurnOn} />;
  } else if (state === 'needsAccess') {
    body = <Ask text="REMATCH can now show your steps, energy, sleep and other training." action="Allow reading" onPress={onAllow} busy={busy} />;
  } else if (snapshot && filled) {
    body = <Readings snapshot={snapshot} weekStartsOn={weekStartsOn} now={now} />;
  } else if (!snapshot && busy) {
    body = <Text style={styles.text}>Reading {provider}…</Text>;
  } else {
    const android = provider === 'Health Connect';
    body = (
      <Ask
        text={`Nothing to show yet. Check that REMATCH may read in ${android ? 'Health Connect › App permissions' : 'Health › Sharing › Apps'}.`}
        action={`Open ${android ? provider : 'Health'}`}
        onPress={onOpenHealth}
      />
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {provider}
        </Text>
        {snapshot && filled ? <Text style={styles.caption}>{updatedLabel(snapshot.fetchedAt, now)}</Text> : null}
      </View>
      {body}
    </Card>
  );
}

function Ask({ text, action, onPress, busy }: { text: string; action: string; onPress: () => void; busy?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.ask}>
      <Text style={styles.text}>{text}</Text>
      <Button title={action} variant="secondary" size="sm" onPress={onPress} loading={busy} style={styles.askButton} />
    </View>
  );
}

function Readings({ snapshot, weekStartsOn, now }: { snapshot: HealthSnapshot; weekStartsOn: number; now: number }) {
  const styles = useStyles();
  const { days, vitals, workouts } = snapshot;
  const today = dayAt(days, now);
  const resting = vitals && freshReading(vitals.restingBpm, vitals.restingBpmAt, now, VITALS_DAYS);
  const weight = vitals && freshReading(vitals.bodyMassKg, vitals.bodyMassAt, now, WEIGHT_DAYS);
  const sleep = vitals && freshReading(vitals.sleepMin, vitals.sleepEndedAt, now, VITALS_DAYS);
  const others = otherWorkouts(workouts).slice(0, OTHERS_SHOWN);

  return (
    <>
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Today</Text>
        <View style={styles.row}>
          <Stat label="Steps" value={orDash(today?.steps, formatCount)} style={styles.third} />
          <Stat label="Active kcal" value={orDash(today?.activeKcal, formatCount)} style={styles.third} />
          <Stat label="Exercise min" value={orDash(today?.exerciseMin, formatCount)} style={styles.third} />
        </View>
      </View>
      <WeekStrip strip={lastSevenDays(days, now)} />
      <View style={[styles.row, styles.ruled]}>
        <Stat label="Resting HR" value={orDash(resting, (v) => `${Math.round(v)} bpm`)} small style={styles.third} />
        <Stat label="Weight" value={orDash(weight, (v) => `${v.toFixed(1)} kg`)} small style={styles.third} />
        <Stat label="Sleep" value={orDash(sleep, formatSleep)} small style={styles.third} />
      </View>
      <View style={[styles.workouts, styles.ruled]}>
        <Text style={styles.week}>This week: {weekLine(weekTotals(workouts, now, weekStartsOn))}</Text>
        {others.map((w) => (
          <View key={w.id} style={styles.workout} accessible accessibilityLabel={[workoutLine(w), shortDay(w.start, now), w.source].filter(Boolean).join(', ')}>
            <Text style={styles.workoutText}>{workoutLine(w)}</Text>
            <Text style={styles.workoutFrom} numberOfLines={1}>
              {[shortDay(w.start, now), w.source].filter(Boolean).join(' · ')}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

/** Seven days of energy (or steps) next to each other; today stands out. */
function WeekStrip({ strip: { metric, bars } }: { strip: HealthStrip }) {
  const styles = useStyles();
  const unit = metric === 'steps' ? 'steps' : 'active kcal';
  const max = Math.max(1, ...bars.map((b) => b.value ?? 0));
  return (
    <View style={styles.block}>
      <Text style={styles.caption}>{metric === 'steps' ? 'Steps' : 'Active kcal'}, last 7 days</Text>
      <View style={styles.strip}>
        {bars.map(({ start, value, isToday }) => {
          const name = DAY_NAMES[new Date(start).getDay()];
          return (
            <View key={start} style={styles.day} accessible accessibilityLabel={`${isToday ? 'Today' : name}: ${value === null ? 'nothing recorded' : `${formatCount(value)} ${unit}`}`}>
              <View style={styles.track}>
                {value ? <View style={[styles.bar, { height: Math.max(4, Math.round((value / max) * BAR_HEIGHT)) }, isToday && styles.barToday]} /> : null}
              </View>
              <Text style={[styles.initial, isToday && styles.initialToday]} maxFontSizeMultiplier={1.35}>
                {name[0]}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const orDash = (value: number | null | undefined, format: (v: number) => string): string => (value === null || value === undefined ? '—' : format(value));

const useStyles = makeStyles(() => ({
  card: { gap: spacing.md + 4, padding: spacing.lg - 4 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  title: { ...typography.subheading, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  text: { ...typography.callout, color: colors.textSecondary },
  ask: { gap: spacing.md, alignItems: 'flex-start' },
  askButton: { alignSelf: 'flex-start' },
  block: { gap: spacing.sm + 2 },
  blockTitle: { ...typography.caption, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm },
  third: { flex: 1 },
  ruled: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  strip: { flexDirection: 'row', gap: spacing.sm },
  day: { flex: 1, gap: 6, alignItems: 'center' },
  track: { height: BAR_HEIGHT, alignSelf: 'stretch', borderRadius: 4, backgroundColor: colors.surfaceRaised, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { borderRadius: 4, backgroundColor: withAlpha(colors.textMuted, 0.55) },
  barToday: { backgroundColor: colors.accent },
  initial: { ...typography.caption, fontSize: 11, lineHeight: 14, color: colors.textMuted },
  initialToday: { fontFamily: fonts.semibold, color: colors.text },
  workouts: { gap: spacing.sm + 2 },
  week: { ...typography.caption, fontFamily: fonts.medium, color: colors.text },
  workout: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  workoutText: { ...typography.callout, color: colors.textSecondary, flexShrink: 0, maxWidth: '80%' },
  // A long device name gives way before the workout does.
  workoutFrom: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
}));
