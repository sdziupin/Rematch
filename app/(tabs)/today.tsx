import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { FocusLines } from '../../src/components/Arena';
import { Button, IconButton } from '../../src/components/Button';
import { ProgressRing } from '../../src/components/charts';
import { DailyCard, TomorrowCard, type DailyStage } from '../../src/components/DailyCard';
import { confirmAction, isConfirmOpen, showToast } from '../../src/components/Dialogs';
import { Icon } from '../../src/components/Icon';
import { MonsterTile } from '../../src/components/Monster';
import { LiveDot, PressableScale, Rise } from '../../src/components/motion';
import { RecapCard } from '../../src/components/RecapCard';
import { Text } from '../../src/components/Text';
import { Card, ProgressBar, Screen, SectionTitle } from '../../src/components/ui';
import { WeekStrip } from '../../src/components/WeekStrip';
import { Wordmark } from '../../src/components/Wordmark';
import { localDateKey, planDay, type StageKey } from '../../src/content/daily';
import { WORKOUT_SEEDS } from '../../src/content/seed';
import { getMetaValue, listWorkouts, loadWorkoutPlan, setMetaValue } from '../../src/db/repository';
import type { WorkoutRow } from '../../src/db/schema';
import type { Medal } from '../../src/domain/medals';
import { monstersBeaten, rankFor } from '../../src/domain/ranks';
import { recapInSeason, recapOf, type Period, type Recap } from '../../src/domain/recap';
import type { PartialKey, WorkoutStructure } from '../../src/domain/types';
import { formatScore, plural } from '../../src/domain/utils';
import { useLayout } from '../../src/hooks/useLayout';
import { mustWarmUp } from '../../src/domain/athlete';
import { Corner } from '../../src/components/Corner';
import { swapsReason } from '../../src/domain/body';
import { limitsFor } from '../../src/services/athleteService';
import { listCoachWorkouts } from '../../src/services/coachService';
import { addBand, getDaily, getNextUp, getWeek, isExtra, setDailySize, setExtra, swapDaily, type Daily, type NextUp, type WeekDay } from '../../src/services/dailyService';
import { refreshGlances } from '../../src/services/glanceService';
import { getActiveProgram, type ActiveProgram } from '../../src/services/programService';
import { haptic, playSound } from '../../src/services/cues';
import { quickStart } from '../../src/services/quickStart';
import { dropSplash } from '../../src/services/splash';
import { confirmDare, daresDone, dareToday, getMedalCase, settleRewards, takeHaul, type DareToday } from '../../src/services/rewardService';
import { getActiveSession, getBeaten, getWorkoutStatsMap, listHistory, type Beaten } from '../../src/services/sessionService';
import { getRecentPbs, getTrainingStats, type TrainingStats } from '../../src/services/statsService';
import { useSettings } from '../../src/store/settingsStore';
import { colors, fonts, makeStyles, radius, spacing, typography } from '../../src/theme';

const BAND_PROMPT = 'daily.band_prompt';
const PLAN_PROMPT = 'daily.plan_prompt';
/** Late enough for the day itself to be on screen first. */
const HAUL_MS = 1800;
/** Days whose monsters mostly fight with a band. */
const BAND_DAYS = new Set(['tall', 'flex', 'boss', 'strong']);
const BAND_MONSTERS = WORKOUT_SEEDS.filter((w) => w.equipment.includes('band')).length;

interface Loaded {
  daily: Daily;
  /** Today's workout in every size, as stored. */
  sizes: Partial<Record<PartialKey, WorkoutStructure>>;
  week: WeekDay[];
  nextUp: NextUp;
  workouts: Map<string, WorkoutRow>;
  stats: Awaited<ReturnType<typeof getWorkoutStatsMap>>;
  medal: Medal | null;
  dare: DareToday | null;
  dared: Set<string>;
  beaten: Map<string, Beaten>;
  training: TrainingStats;
  program: ActiveProgram | null;
  pbs: Awaited<ReturnType<typeof getRecentPbs>>;
  /** What the coach wants done today and is not done yet. */
  fromCoach: WorkoutRow | null;
  /** The month or the year that is worth a look back today. */
  lookBack: { period: Period; recap: Recap } | null;
  inProgress: string | null;
  bandPrompt: boolean;
  planPrompt: boolean;
  /** Moves traded because of what the athlete told us. */
  swaps: Record<string, string>;
}

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function TodayScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { isWide, width, bigText } = useLayout();
  const revision = useSettings((s) => s.revision);
  const weeklyGoal = useSettings((s) => s.weeklyGoal);
  const weekStartsOn = useSettings((s) => s.weekStartsOn);
  const athlete = useSettings((s) => s.athlete);
  const [data, setData] = useState<Loaded | null>(null);
  const [starting, setStarting] = useState<StageKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [broken, setBroken] = useState<Error | null>(null);
  // The launch picture stays until the day is there, or it is clear that it will not come.
  useEffect(() => {
    if (data || broken) dropSplash();
  }, [data, broken]);

  const load = useCallback(async (): Promise<Loaded> => {
    const now = new Date();
    const [daily, rows, stats, beaten, activeProgram, pbs, training, active, prompt, planPrompt, coachWorkouts] = await Promise.all([
      getDaily(now),
      listWorkouts(),
      getWorkoutStatsMap(),
      getBeaten(),
      getActiveProgram(),
      getRecentPbs(4),
      getTrainingStats({ weeklyGoal, weekStartsOn, muscleDays: 7 }),
      getActiveSession(),
      getMetaValue(BAND_PROMPT),
      getMetaValue(PLAN_PROMPT),
      listCoachWorkouts(),
    ]);
    const workouts = new Map(rows.map((w) => [w.id, w]));
    const season = recapInSeason(now.getTime());
    const today = localDateKey(now);
    const doneToday = (id: string) => {
      const won = beaten.get(id);
      return !!won && localDateKey(new Date(won.lastAt)) === today;
    };
    const wanted = coachWorkouts.find((c) => c.suggestedDay === today && workouts.has(c.workoutId) && !doneToday(c.workoutId));
    const { workoutId, partialKey } = daily.plan;
    const [plan, medals] = await Promise.all([loadWorkoutPlan(workoutId), getMedalCase(workoutId).catch(() => null)]);
    return {
      daily,
      sizes: plan?.sizes ?? {},
      medal: medals?.sizes[partialKey] ?? null,
      dare: plan ? await dareToday({ id: workoutId, kind: plan.workout.kind, structure: plan.structure }, now).catch(() => null) : null,
      dared: (await daresDone()).dates,
      week: await getWeek(daily, now),
      nextUp: await getNextUp(now),
      workouts,
      stats,
      beaten,
      training,
      program: activeProgram && !activeProgram.progress.complete ? activeProgram : null,
      pbs,
      fromCoach: wanted ? workouts.get(wanted.workoutId)! : null,
      lookBack: season ? { period: season, recap: recapOf(await listHistory(), season) } : null,
      inProgress: active ? workouts.get(active.workoutId)?.name ?? 'Workout' : null,
      bandPrompt: prompt === null && !daily.prefs.equipment.includes('band') && BAND_DAYS.has(daily.plan.theme.key),
      planPrompt: planPrompt === null && !daily.prefs.week,
      swaps: plan ? (await limitsFor(plan.sizes[partialKey] ?? plan.structure)).swaps : {},
    };
  }, [weeklyGoal, weekStartsOn]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load()
        .then((next) => {
          if (cancelled) return;
          setData(next);
          setBroken(null);
        })
        .catch((error: unknown) => {
          console.error('[rematch] today failed to load', error);
          if (!cancelled) setBroken(error instanceof Error ? error : new Error(String(error)));
        });
      return () => {
        cancelled = true;
      };
      // `revision` reloads after a settings change.
    }, [load, revision]),
  );

  // The first start after an update judges every fight from before there were medals. That deserves a word.
  const told = useRef(false);
  const tell = useCallback(async () => {
    await settleRewards();
    // Somebody halfway through a fight wants that one first.
    if (told.current || isConfirmOpen() || (await getActiveSession())) return;
    told.current = true;
    const haul = await takeHaul();
    if (!haul) return;
    const found = [haul.medals && `${haul.medals} ${haul.medals === 1 ? 'medal' : 'medals'}`, haul.stickers && `${haul.stickers} ${haul.stickers === 1 ? 'sticker' : 'stickers'}`].filter(Boolean).join(' and ');
    if (await confirmAction({ title: 'Your old fights have been judged', message: `You had already won ${found}. From now on every fight can add to that.`, confirmLabel: 'Show me', cancelLabel: 'Later' })) router.push({ pathname: '/progress', params: { tab: 'rewards' } });
  }, [router]);
  useFocusEffect(
    useCallback(() => {
      if (told.current) return;
      const t = setTimeout(() => void tell().catch(() => undefined), HAUL_MS);
      return () => clearTimeout(t);
    }, [tell]),
  );

  /** Applies a change to the day and shows it. The evening's reminder has to name the new monster too. */
  const change = (what: Promise<void>) => void what.then(() => (void refreshGlances(), load())).then(setData).catch(() => showToast('That did not stick. Try again.', { tone: 'error' }));

  const startNow = async (stage: StageKey, workoutId: string, partialKey: PartialKey = 'full') => {
    if (starting) return;
    setStarting(stage);
    try {
      if (await quickStart(workoutId, partialKey)) router.push('/workout/active');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not start the workout.', { tone: 'error' });
    } finally {
      setStarting(null);
    }
  };

  // An old day beats none, so only an empty screen has to give up.
  if (!data && broken) throw broken;
  if (!data) return <Waiting />;
  const { daily, sizes, week, nextUp, workouts, stats, beaten, training, program, pbs, inProgress, bandPrompt } = data;
  const { plan } = daily;
  const dayOff = plan.theme.key !== 'off' ? null : isExtra(plan) ? 'fight' : 'rest';
  const swapped = Object.keys(data.swaps).length;
  const workout = workouts.get(plan.workoutId);
  const stages = daily.stages.flatMap((s): DailyStage[] => {
    const w = workouts.get(s.workoutId);
    return w ? [{ ...s, workout: w }] : [];
  });
  const dayDone = daily.stages.some((s) => s.key === 'workout' && s.done);
  const fights = monstersBeaten(beaten.keys(), (id) => workouts.get(id)?.kind);
  const rank = rankFor(fights);
  const open = (id: string, partialKey?: PartialKey) => router.push({ pathname: '/workout/[id]', params: { id, ...(partialKey && partialKey !== 'full' ? { variant: partialKey } : {}) } });

  const swear = async () => {
    if (confirming || !data.dare?.sessionId) return;
    setConfirming(true);
    try {
      await confirmDare(data.dare.sessionId);
      playSound('medal');
      haptic('success');
      setData(await load());
    } catch {
      showToast('That did not stick. Try again.', { tone: 'error' });
    } finally {
      setConfirming(false);
    }
  };

  const header = (
    <Rise key="header" style={styles.header}>
      <View style={styles.headerRow}>
        {isWide ? <View /> : <Wordmark size={15} short={width < 360 || bigText} />}
        <PressableScale
          onPress={() => router.push({ pathname: '/progress', params: { tab: 'monsters' } })}
          accessibilityRole="button"
          accessibilityLabel={`Your rank: ${rank.rank.title}. ${plural(fights, 'monster')} beaten.`}
          hitSlop={9}
          style={styles.rank}
        >
          <Icon name="trophy" size={13} color={colors.pb} strokeWidth={2.2} />
          <Text style={styles.rankText} numberOfLines={1}>
            {rank.rank.title}
          </Text>
          <Text style={styles.rankCount} numberOfLines={1}>
            {fights}
          </Text>
        </PressableScale>
      </View>
      <Text style={styles.theme} accessibilityRole="header">
        {plan.theme.title}
      </Text>
      <Text style={styles.themeLine}>
        <Text style={styles.date}>{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</Text>  {dayOff === 'fight' ? 'You asked for this. We have it in writing.' : plan.theme.line}
      </Text>
    </Rise>
  );

  const resumeCard = inProgress && (
    <Card onPress={() => router.push('/workout/recovery')} accent={colors.accent} style={styles.bar} accessibilityLabel={`${inProgress} is in progress. Resume.`}>
      <LiveDot color={colors.accent} />
      <View style={styles.flex}>
        <Text style={styles.label}>Still standing</Text>
        <Text style={styles.cardTitle}>{inProgress}</Text>
      </View>
      <View style={styles.resumePill}>
        <Icon name="play" size={12} color={colors.onAccent} />
        <Text style={styles.resumeText}>Resume</Text>
      </View>
    </Card>
  );

  const { fromCoach } = data;
  // One low row: the day's start button stays in view under it.
  const coachRow = fromCoach && (
    <PressableScale onPress={() => open(fromCoach.id)} hitSlop={6} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`From your coach: ${fromCoach.name}. Open.`} style={styles.coach}>
      <Text style={styles.coachLabel}>From your coach</Text>
      <Text style={styles.coachName} numberOfLines={1}>
        {fromCoach.name}
      </Text>
      <View style={styles.coachOpen}>
        <Text style={styles.coachOpenText}>Open</Text>
      </View>
    </PressableScale>
  );

  const dayCard = workout && (
    <DailyCard
      plan={plan}
      workout={workout}
      stages={stages}
      next={daily.next}
      sizes={sizes}
      best={stats[workout.id]?.pb ?? null}
      wins={beaten.get(workout.id)?.wins ?? 0}
      medal={data.medal}
      dare={data.dare}
      dayOff={dayOff}
      canFight={!!plan.extra?.length}
      onDayOff={(fight) => change(setExtra(daily, fight))}
      swapped={swapped > 0 && athlete ? { count: swapped, why: swapsReason(data.swaps, athlete) } : null}
      confirming={confirming}
      onConfirmDare={() => void swear()}
      starting={starting}
      onStart={(s) => startNow(s.key, s.workout.id, s.key === 'workout' ? plan.partialKey : 'full')}
      onOpen={(id) => open(id, id === plan.workoutId ? plan.partialKey : undefined)}
      warmUpFirst={!!athlete && mustWarmUp(athlete.needs)}
      onSize={(key) => change(setDailySize(daily, key))}
      onSwap={() => change(swapDaily(daily))}
    />
  );

  const nextWorkout = workouts.get(nextUp.plan.workoutId);
  const tomorrowCard = (dayDone || dayOff === 'rest') && nextWorkout && <TomorrowCard plan={nextUp.plan} when={nextUp.when} workout={nextWorkout} onOpen={() => open(nextWorkout.id)} />;

  // Their own reason comes up when it can help: at the start of a week, and after a day that got away.
  const earlier = week.slice(0, Math.max(0, week.findIndex((d) => d.key === plan.date)));
  const sayWhy = !dayOff && (earlier.every((d) => d.plan.off) || earlier.some((d) => d.state === 'missed'));
  const advice = !dayDone && <Corner athlete={athlete} why={sayWhy} />;

  const goalDone = training.thisWeek >= weeklyGoal;
  const weekCard = (
    <Card style={styles.bar}>
      <ProgressRing progress={training.thisWeek / Math.max(1, weeklyGoal)} size={62} stroke={6} color={goalDone ? colors.pb : colors.accent}>
        <Text style={styles.ringText}>
          {training.thisWeek}
          <Text style={styles.ringOf}>/{weeklyGoal}</Text>
        </Text>
      </ProgressRing>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>{goalDone ? 'Weekly goal done. Show-off.' : training.thisWeek === 0 ? 'A clean week. Suspiciously clean.' : `${weeklyGoal - training.thisWeek} to go this week`}</Text>
        <Text style={styles.secondary}>
          {streakLine(training)}
        </Text>
      </View>
    </Card>
  );

  const session = program?.progress.next;
  const programWorkout = session ? workouts.get(session.workoutId) : undefined;
  const programCard = program && session && programWorkout && (
    <View>
      <SectionTitle right={<Button title="View plan" variant="ghost" size="sm" onPress={() => router.push(`/program/${program.program.id}`)} />}>{program.program.name}</SectionTitle>
      <Card
        onPress={() =>
          router.push({
            pathname: '/workout/[id]',
            params: { id: programWorkout.id, variant: session.partialKey ?? 'full', program: program.enrollment.id, key: `w${session.week}d${session.day}` },
          })
        }
        accessibilityLabel={`${program.program.name}, week ${session.week} day ${session.day}: ${programWorkout.name}`}
      >
        <View style={styles.programRow}>
          <MonsterTile workoutId={programWorkout.id} color={programWorkout.identityColor} size={56} />
          <View style={styles.flex}>
            <Text style={styles.label}>
              Week {session.week}, day {session.day}
            </Text>
            <Text style={styles.cardTitle}>{programWorkout.name}</Text>
            {session.note ? <Text style={styles.secondary}>{session.note}</Text> : null}
          </View>
          <Icon name="forward" size={16} color={colors.textMuted} />
        </View>
        <View style={styles.programMeta}>
          <ProgressBar progress={program.progress.fraction} style={styles.flex} />
          <Text style={styles.secondary}>
            {program.progress.done}/{program.progress.total}
          </Text>
        </View>
      </Card>
    </View>
  );

  const bandCard = bandPrompt && (
    <Card style={styles.bar}>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>Got a resistance band?</Text>
        <Text style={styles.secondary}>{BAND_MONSTERS} more monsters only come out for people who do.</Text>
      </View>
      <Button
        title="I have one"
        size="sm"
        onPress={() => {
          void addBand();
          showToast('Noted. The lobster is on its way.');
        }}
      />
      <IconButton
        icon="close"
        label="Not now"
        size={32}
        onPress={() => {
          setData({ ...data, bandPrompt: false });
          void setMetaValue(BAND_PROMPT, 'no');
        }}
      />
    </Card>
  );

  // Around New Year, and in the first days of a month.
  const recapCard = !!data.lookBack?.recap.downed.length && <RecapCard {...data.lookBack} />;

  const planCard = data.planPrompt && (
    <Card style={styles.bar}>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>Make this plan yours</Text>
        <Text style={styles.secondary}>Your days, your goal, and whatever your knees have to say about it. One minute.</Text>
      </View>
      <Button title="Let's go" size="sm" onPress={() => router.push('/onboarding')} />
      <IconButton
        icon="close"
        label="Not now"
        size={32}
        onPress={() => {
          setData({ ...data, planPrompt: false });
          void setMetaValue(PLAN_PROMPT, 'no');
        }}
      />
    </Card>
  );

  const extras = (
    <View style={styles.row}>
      <Button title="Surprise me" icon="bolt" variant="secondary" onPress={() => router.push('/challenge')} style={styles.flex} />
      <Button title="All monsters" variant="secondary" onPress={() => router.push('/library')} style={styles.flex} />
    </View>
  );

  const pbStrip = pbs.length > 0 && (
    <View>
      <SectionTitle>Recent personal bests</SectionTitle>
      <View style={styles.list}>
        {pbs.map(({ pb, workout: w }, i) => (
          <Pressable
            key={pb.id}
            onPress={() => router.push({ pathname: '/workout/result', params: { sessionId: pb.sessionId } })}
            accessibilityRole="button"
            style={(st) => [styles.listRow, i > 0 && styles.listDivider, (st as { hovered?: boolean }).hovered && styles.listHover]}
          >
            <MonsterTile workoutId={pb.workoutId} color={w?.identityColor ?? colors.accent} size={38} mood="ko" />
            <Text style={styles.pbName} numberOfLines={1}>
              {w?.name}
            </Text>
            <Text style={styles.pbValue}>{formatScore(pb)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const strip = <WeekStrip days={week} workouts={workouts} dared={data.dared} onOpen={(id) => open(id)} />;

  const top = coachRow ? (
    <View style={styles.top}>
      {coachRow}
      {strip}
    </View>
  ) : (
    strip
  );

  return (
    <Screen>
      {header}
      {isWide ? (
        <View style={styles.columns}>
          <View style={styles.main}>{stagger([resumeCard, coachRow, dayCard], 1)}</View>
          <View style={styles.side}>{stagger([strip, advice, tomorrowCard, recapCard, planCard, weekCard, programCard, bandCard, extras, pbStrip], 2)}</View>
        </View>
      ) : (
        <View style={styles.stack}>{stagger([resumeCard, top, dayCard, advice, tomorrowCard, recapCard, planCard, weekCard, programCard, bandCard, extras, pbStrip], 1)}</View>
      )}
    </Screen>
  );
}

/** Nought is not a streak, and one week is not much of one either. */
function streakLine({ dayStreak, weekStreak }: Pick<TrainingStats, 'dayStreak' | 'weekStreak'>): string {
  const running = [dayStreak > 1 && `${dayStreak} days in a row`, weekStreak > 1 && `${weekStreak} weeks on goal`].filter(Boolean);
  return running.length ? running.join(' · ') : 'Every streak starts with one.';
}

/** The day is known before the database answers; only its monster is still putting its shoes on. */
function Waiting() {
  const styles = useStyles();
  const { isWide, width, bigText } = useLayout();
  const [theme] = useState(() => {
    const { athlete, goal } = useSettings.getState();
    return planDay(new Date(), { level: 'intermediate', minutes: 15, equipment: [], neck: true, push: 0, painAt: null, ...(athlete && { week: { days: athlete.days, goal } }) }).theme;
  });
  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerRow}>{isWide ? null : <Wordmark size={15} short={width < 360 || bigText} />}</View>
        <Text style={styles.theme}>{theme.title}</Text>
        <Text style={styles.themeLine}>
          <Text style={styles.date}>{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</Text>  {theme.line}
        </Text>
      </View>
      <View style={[styles.waiting, isWide && styles.waitingWide]} accessibilityLabel="Loading today" accessible>
        <FocusLines color={colors.textMuted} y={38} inner={27} opacity={0.1} />
      </View>
    </Screen>
  );
}

/** Blocks rise into place one after another the first time they appear. */
function stagger(blocks: React.ReactNode[], from = 0) {
  return blocks
    .map((block, i) => ({ block, key: i }))
    .filter(({ block }) => !!block)
    .map(({ block, key }, i) => (
      <Rise key={key} index={from + i}>
        {block}
      </Rise>
    ));
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  waiting: { height: 560, marginTop: 84, borderRadius: radius.xl + 6, backgroundColor: colors.surface, overflow: 'hidden' },
  waitingWide: { marginTop: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  header: { marginBottom: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 30 },
  rank: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, paddingLeft: 11, paddingRight: 5, paddingVertical: 4 },
  rankText: { ...typography.caption, fontFamily: fonts.semibold, color: colors.text, flexShrink: 1 },
  rankCount: { ...typography.caption, flexShrink: 0, fontFamily: fonts.display, color: colors.pb, backgroundColor: colors.surfaceRaised, borderRadius: radius.full, minWidth: 24, textAlign: 'center', paddingHorizontal: 7, overflow: 'hidden', fontVariant: ['tabular-nums'] },
  date: { fontFamily: fonts.semibold, color: colors.text },
  theme: { ...typography.display, color: colors.text, marginTop: spacing.sm + 2 },
  themeLine: { ...typography.callout, color: colors.textSecondary, marginTop: 2 },
  stack: { gap: spacing.md },
  columns: { flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' },
  main: { flex: 1, gap: spacing.md },
  side: { width: 360, gap: spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  /** The row takes part of its room from the gaps around the week. */
  top: { gap: 6, marginVertical: -spacing.sm },
  coach: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32, paddingLeft: 12, paddingRight: 3, backgroundColor: colors.surface, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border },
  coachLabel: { ...typography.caption, color: colors.textSecondary },
  coachName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flex: 1 },
  coachOpen: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.surfaceRaised, borderRadius: radius.full },
  coachOpenText: { ...typography.caption, fontFamily: fonts.semibold, color: colors.text },
  ringText: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22, letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
  ringOf: { color: colors.textMuted, fontSize: 13 },
  label: { ...typography.overline, color: colors.textMuted, marginBottom: 3 },
  cardTitle: { ...typography.subheading, color: colors.text },
  secondary: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  programRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  programMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  list: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: 58, paddingVertical: 9, paddingHorizontal: 12 },
  listDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  listHover: { backgroundColor: colors.surfaceRaised },
  pbName: { ...typography.callout, color: colors.text, flex: 1 },
  pbValue: { ...typography.figure, color: colors.pb },
  resumePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: 14, paddingVertical: 8 },
  resumeText: { ...typography.callout, fontFamily: fonts.semibold, color: colors.onAccent },
}));
