import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import Animated, { Keyframe, ReduceMotion } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { CountCard } from '../../src/components/CountCard';
import { sharePoster } from '../../src/components/PictureHost';
import { FightPoster } from '../../src/components/Poster';
import { CheckpointBreakdown } from '../../src/components/RaceRails';
import { confirmAction, showToast } from '../../src/components/Dialogs';
import { Text } from '../../src/components/Text';
import { Card, Chip, EmptyState, Pill, ProgressBar, Screen, ScreenHeader, Stat } from '../../src/components/ui';
import { Burst, EASE_OUT, Rise, nativeKeyframe, useCountUp } from '../../src/components/motion';
import { arenaTint, FocusLines } from '../../src/components/Arena';
import { STAGE_LABEL, TomorrowCard } from '../../src/components/DailyCard';
import { EndScene, type Outcome } from '../../src/components/FightScene';
import { MonsterTile } from '../../src/components/Monster';
import { DareResult, medalGap, medalGoal, MedalRow, NewHat, StickerHaul } from '../../src/components/Rewards';
import { MEDAL_NAME } from '../../src/components/Medal';
import { banter, monsterCard } from '../../src/content/monsters';
import { bragFor, posterLine } from '../../src/content/share';
import { storyOf } from '../../src/content/stories';
import { getExercisesByIds, getWorkoutById, listWorkouts } from '../../src/db/repository';
import type { WorkoutRow } from '../../src/db/schema';
import { battleStyle } from '../../src/domain/battle';
import { MEDAL_RANK, missingFor, nextMedal } from '../../src/domain/medals';
import { formatCount } from '../../src/domain/healthView';
import { monstersBeaten, rankFor, type RankProgress } from '../../src/domain/ranks';
import { compareScores } from '../../src/domain/rematch';
import { SCALING_LABELS } from '../../src/domain/scaling';
import type { PartialKey, ScalingCategory, WorkoutFormat } from '../../src/domain/types';
import { formatDuration, formatGap, formatRepDelta, formatReps, formatScore, relativeDay, titleCase } from '../../src/domain/utils';
import { guessReps, repsInSet } from '../../src/engine/count';
import { isTimedIntervals, roundNoun } from '../../src/engine/workoutEngine';
import { useCounts } from '../../src/hooks/useCounts';
import { useLayout } from '../../src/hooks/useLayout';
import { useLoadFailed } from '../../src/hooks/useLoadFailed';
import { syncWithCoachSoon } from '../../src/services/coachService';
import { getDaily, getNextUp, type NextUp } from '../../src/services/dailyService';
import { playSound } from '../../src/services/cues';
import { getActiveProgram } from '../../src/services/programService';
import { quickStart } from '../../src/services/quickStart';
import { confirmDare, getRewards, type Rewards } from '../../src/services/rewardService';
import { deleteSession, getBeaten, getResultSummary, saveFeedback, toScore, type ResultSummary } from '../../src/services/sessionService';
import { HEALTH_PROVIDER, getSessionEnergy, getSessionHeartRate, removeSessionFromHealth, type HeartRateSummary } from '../../src/services/healthService';
import { Icon } from '../../src/components/Icon';
import { useSettings } from '../../src/store/settingsStore';
import { colors, elevation, fonts, radius, readable, spacing, typography, withAlpha, makeStyles } from '../../src/theme';

/** The score card lands with a firm settle, not a bounce. */
const SCORE_ENTER = nativeKeyframe(
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.92 }, { translateY: 14 }] },
    60: { opacity: 1, transform: [{ scale: 1.012 }, { translateY: 0 }], easing: EASE_OUT },
    100: { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] },
  })
    .duration(560)
    .reduceMotion(ReduceMotion.System),
  320,
);

/** What the athlete says, and what the coming days do about it. */
const INTENSITY = [
  { key: 'too_easy', label: 'Too easy', then: 'Noted. Two of those in a row and the next monster comes in a bigger size.' },
  { key: 'good', label: 'Just right', then: 'Good. Same amount of trouble next time.' },
  { key: 'too_hard', label: 'Too hard', then: 'Noted. The next monster comes in a smaller size.' },
] as const;


/** After the last punch: the score settles, then the medals drop, then what else there is. */
const MEDALS_MS = 620;
const STICKERS_MS = 1500;

const NOTE_AFTER_MS = 800;

/** What a finished workout did for the collection. */
interface Standing {
  /** First time this monster went down. */
  isNew: boolean;
  wins: number;
  rank: RankProgress;
  promoted: boolean;
}

interface Tomorrow extends NextUp {
  workout: WorkoutRow;
}

async function whoIsTomorrow(): Promise<Tomorrow | null> {
  const next = await getNextUp();
  const workout = await getWorkoutById(next.plan.workoutId);
  return workout ? { ...next, workout } : null;
}

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function ResultScreen() {
  const styles = useStyles();
  const { sessionId, fresh } = useLocalSearchParams<{ sessionId: string; fresh?: string }>();
  const router = useRouter();
  const { isWide, contentWidth, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<ResultSummary | null>(null);
  const [missing, setMissing] = useState(false);
  const [intensity, setIntensity] = useState<string | null>(null);
  const [pain, setPain] = useState(false);
  const [note, setNote] = useState('');
  const [programNote, setProgramNote] = useState<string | null>(null);
  const [heart, setHeart] = useState<HeartRateSummary | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  /** The next part of the workout of the day, offered right after finishing one. */
  const [upNext, setUpNext] = useState<{ workout: WorkoutRow; label: string; partialKey: PartialKey } | null>(null);
  const [tomorrow, setTomorrow] = useState<Tomorrow | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [swearing, setSwearing] = useState(false);
  /** The last punch has landed; the celebration can start. */
  const [landed, setLanded] = useState(false);
  const [starting, setStarting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const isFresh = fresh === '1';

  const failed = useLoadFailed(!summary);
  const load = useCallback(async () => {
    if (!sessionId) return;
    const s = await getResultSummary(sessionId);
    if (!s) {
      setMissing(true);
      return;
    }
    setSummary(s);
    setIntensity(s.feedback?.intensity ?? null);
    setPain(s.feedback?.painReported ?? false);
    setNote(s.feedback?.note ?? '');
    if (s.result.isComplete) await getRewards(sessionId).then(setRewards).catch((error) => console.error('[rematch] rewards failed', error));
    if (isFresh && s.session.programEnrollmentId) {
      const active = await getActiveProgram();
      if (active?.progress.complete) setProgramNote(`Program complete: ${active.program.name}. Every session done.`);
      else if (active) setProgramNote(`${active.program.name}: ${active.progress.done}/${active.progress.total} sessions done.`);
    }
    if (isFresh && s.result.isComplete) {
      const [daily, beaten, rows] = await Promise.all([getDaily(), getBeaten(), listWorkouts()]);
      const workouts = new Map(rows.map((w) => [w.id, w]));
      const { workoutId } = s.result;

      const stage = daily.stages.some((x) => x.workoutId === workoutId) ? daily.next : null;
      const next = stage && (workouts.get(stage.workoutId) ?? (await getWorkoutById(stage.workoutId)));
      setUpNext(next ? { workout: next, label: STAGE_LABEL[stage.key], partialKey: stage.key === 'workout' ? daily.plan.partialKey : 'full' } : null);

      if (daily.stages.some((x) => x.key === 'workout' && x.done)) setTomorrow(await whoIsTomorrow());

      const kindOf = (id: string) => workouts.get(id)?.kind;
      const wins = beaten.get(workoutId)?.wins ?? 1;
      if (!['warmup', 'cooldown'].includes(kindOf(workoutId) ?? 'benchmark')) {
        const count = monstersBeaten(beaten.keys(), kindOf);
        const rank = rankFor(count);
        setStanding({ isNew: wins === 1, wins, rank, promoted: wins === 1 && rankFor(count - 1).rank !== rank.rank });
      }
    }
    useSettings.getState().touch();
  }, [sessionId, isFresh]);

  useEffect(() => {
    load().catch(failed);
  }, [load, failed]);

  // Heart rate from a watch or band, via the health store. A watch can take a little
  // while to hand its samples over, so a fresh result asks once more.
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    const read = () => getSessionHeartRate(sessionId).then((h) => alive && h && setHeart(h)).catch(() => undefined);
    void read();
    const retry = isFresh ? setTimeout(read, 20_000) : null;
    return () => {
      alive = false;
      if (retry) clearTimeout(retry);
    };
  }, [sessionId, isFresh]);

  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    getSessionEnergy(sessionId).then((kcal) => alive && setEnergy(kcal)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [sessionId]);

  /** Only what follows from the reps: a note half written stays as it is. */
  const refresh = useCallback(async () => {
    if (!sessionId) return;
    const s = await getResultSummary(sessionId);
    if (!s) return;
    setSummary(s);
    if (s.result.isComplete) await getRewards(sessionId).then(setRewards);
    useSettings.getState().touch();
  }, [sessionId]);

  // Sets that ended on the clock can be counted here too. A fight that was left has no score to put right.
  const countsReps = !!summary && summary.result.scoreType === 'reps' && !summary.result.isAbandoned && (summary.workout?.kind ?? 'benchmark') === 'benchmark';
  const counts = useCounts(sessionId, countsReps ? summary.session.currentStateJson : null, refresh);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const setKeys = [...new Set(counts.sets.map((s) => s.exerciseId))].sort().join();
  useEffect(() => {
    if (setKeys) void getExercisesByIds(setKeys.split(',')).then((rows) => setNames(new Map([...rows].map(([id, e]) => [id, e.name])))).catch(() => undefined);
  }, [setKeys]);

  // Reps are the score only when somebody counted them: a warm-up shows its time.
  const scoreReps = (counts.sets.length ? counts.state?.totalReps : summary?.result.scoreReps) ?? 0;
  const byReps = !!summary && summary.result.scoreType === 'reps' && scoreReps > 0 && (summary.workout?.kind ?? 'benchmark') === 'benchmark';
  const target = summary ? (byReps ? scoreReps : summary.result.completionMs) : 0;
  const counted = useCountUp(target, { enabled: isFresh && !!summary && !summary.result.isAbandoned, durationMs: 950, unit: byReps ? 'reps' : 'time' });

  // The note is saved while it is being written: leaving takes the field away without a goodbye.
  const answers = useRef({ intensity, pain, note });
  answers.current = { intensity, pain, note };
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNote = useCallback(() => {
    if (!noteTimer.current || !sessionId) return;
    clearTimeout(noteTimer.current);
    noteTimer.current = null;
    const a = answers.current;
    void saveFeedback(sessionId, a.intensity ?? undefined, undefined, a.pain, a.note.trim() || undefined)
      .then(syncWithCoachSoon)
      .catch((error) => console.error('[rematch] note not saved', error));
  }, [sessionId]);
  useEffect(() => saveNote, [saveNote]);
  const onNote = (text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(saveNote, NOTE_AFTER_MS);
  };

  if (missing) {
    return (
      <Screen narrow>
        <ScreenHeader title="Result" onBack={() => router.back()} />
        <EmptyState title="This result was deleted." action={<Button title="Back to today" onPress={() => router.replace('/today')} />} />
      </Screen>
    );
  }
  if (!summary) return <Screen>{null}</Screen>;

  const { result, workout, comparison, previousBest } = summary;
  // Warm-ups, cool-downs and flows are never raced, so finishing one faster is nothing to celebrate.
  const raced = (workout?.kind ?? 'benchmark') === 'benchmark';
  const isPb = raced && summary.isPb;
  const reps = byReps;
  const uncounted = raced && result.scoreType === 'reps' && !reps;
  const abandoned = result.isAbandoned;
  const capped = result.timeCapped;
  const first = summary.attempts <= 1 && !comparison;
  const outcome: Outcome = abandoned ? 'left' : capped ? 'capped' : 'won';
  const battle = battleStyle(workout?.kind);

  let headline = 'Result';
  let tone: string = colors.textSecondary;
  if (abandoned) {
    headline = 'Unfinished';
    tone = colors.textMuted;
  } else if (capped) {
    headline = 'Time capped';
    tone = colors.behind;
  } else if (!raced) {
    headline = workout?.kind === 'warmup' ? 'Warmed up' : workout?.kind === 'flow' ? 'Loose as a noodle' : 'Cooled down';
    tone = colors.accent;
  } else if (isPb && previousBest) {
    headline = 'New personal best';
    tone = colors.pb;
  } else if (first) {
    headline = 'First result on the board';
    tone = colors.accent;
  } else if (comparison?.won) {
    headline = 'You won the rematch';
    tone = colors.ahead;
  } else if (comparison?.tied) {
    headline = 'Dead heat';
  } else if (comparison) {
    headline = 'Past you took this one';
    tone = colors.behind;
  }

  // Fresh results count up to the score; the final value is always the exact one.
  const shown = counted === target ? target : counted;
  const scoreMain = reps ? `${Math.round(shown)}` : formatDuration(counted === target ? result.completionMs : Math.round(shown / 1000) * 1000);
  const scoreUnit = reps ? 'reps' : '';
  const versus = comparison
    ? reps
      ? `vs ${formatReps(comparison.opponentReps ?? 0)} · ${formatRepDelta((comparison.youReps ?? 0) - (comparison.opponentReps ?? 0))}`
      : `vs ${formatDuration(comparison.opponentMs)} · ${formatGap(comparison.youMs, comparison.opponentMs)}`
    : null;
  const vsBest =
    raced && previousBest && !abandoned
      ? reps
        ? formatRepDelta((result.scoreReps ?? 0) - (previousBest.scoreReps ?? 0))
        : formatGap(result.completionMs, previousBest.completionMs)
      : null;
  const improved = previousBest ? compareScores(toScore(result), toScore(previousBest)) > 0 : false;

  const submitFeedback = async (key: string | null, painReported = pain, text = note) => {
    if (key) setIntensity(key);
    await saveFeedback(result.sessionId, key ?? intensity ?? undefined, undefined, painReported, text.trim() || undefined);
    void syncWithCoachSoon();
    // How today felt decides who comes next, on this screen and in the reminders.
    if (tomorrow) setTomorrow(await whoIsTomorrow());
    useSettings.getState().touch();
  };

  const onDelete = async () => {
    const ok = await confirmAction({
      title: 'Delete this result?',
      message: 'Its splits are removed too. If it was your personal best, the next best attempt takes over.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    await deleteSession(result.sessionId);
    void removeSessionFromHealth(result.sessionId);
    useSettings.getState().touch();
    showToast('Result deleted');
    if (router.canGoBack()) router.back();
    else router.replace('/progress');
  };

  const startNext = async () => {
    if (!upNext || starting) return;
    setStarting(true);
    try {
      if (await quickStart(upNext.workout.id, upNext.partialKey)) router.replace('/workout/active');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not start the workout.', { tone: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const rematchNow = () => {
    if (!workout) return;
    router.replace({ pathname: '/workout/[id]', params: { id: workout.id, variant: summary.session.workoutVariantId.split('-').pop() } });
  };

  // ---------------------------------------------------------------- what it earned
  const targets = abandoned ? null : rewards?.targets ?? null;
  const medal = rewards?.medal ?? null;
  const handedOver = !isFresh || landed;
  let medalLine = '';
  if (targets && rewards) {
    const next = nextMedal(medal);
    const had = rewards.before && medal && MEDAL_RANK[rewards.before] > MEDAL_RANK[medal] ? rewards.before : null;
    if (!medal) medalLine = capped || uncounted ? `Bronze asks for ${medalGoal(targets, 'bronze')}.` : `Bronze is ${medalGap(targets, missingFor(toScore(result), targets, 'bronze'))} away.`;
    else if (!next) medalLine = rewards.before === 'gold' ? 'Gold again. It was no accident.' : 'Gold. There is nothing above it.';
    else if (had) medalLine = `${MEDAL_NAME[medal]} this time. ${MEDAL_NAME[had]} is already yours.`;
    else medalLine = `${MEDAL_NAME[medal]}. ${MEDAL_NAME[next]} is ${medalGap(targets, missingFor(toScore(result), targets, next))} away.`;
  }
  const crits = rewards?.crits ?? 0;
  const ending = outcome === 'won' ? storyOf(result.workoutId)?.end : undefined;

  const onSwear = async () => {
    if (swearing) return;
    setSwearing(true);
    try {
      await confirmDare(result.sessionId);
      playSound('medal');
      setRewards(await getRewards(result.sessionId));
      useSettings.getState().touch();
    } catch {
      showToast('That did not stick. Try again.', { tone: 'error' });
    } finally {
      setSwearing(false);
    }
  };

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    const name = workout?.name ?? 'a monster';
    const gain = improved && previousBest ? (reps ? `${scoreReps - (previousBest.scoreReps ?? 0)} more reps` : `${formatDuration(previousBest.completionMs - result.completionMs)} faster`) : null;
    const fight = {
      workoutId: result.workoutId,
      name,
      color: workout?.identityColor ?? colors.accent,
      style: battle,
      outcome,
      score: reps ? String(scoreReps) : formatDuration(result.completionMs),
      unit: reps ? 'reps' : null,
      medal,
      best: isPb && !!previousBest,
      line: posterLine({ outcome, style: battle, first, better: raced ? gain : null, crits }),
      date: new Date(result.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };
    try {
      if (await sharePoster((ref, width) => <FightPoster ref={ref} width={width} fight={fight} />, `rematch-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)) return;
      // No picture: the words say the same.
      const dare = rewards?.dare?.state === 'done' ? rewards.dare.dare.text : null;
      await Share.share({ message: bragFor({ name, score: formatScore(result), outcome, style: battle, medal, crits, dare }) });
    } catch {
      // Closing the sheet without sending is an answer too.
    } finally {
      setSharing(false);
    }
  };

  const sceneWidth = Math.min(isWide ? 440 : contentWidth - gutter * 2, 440);
  const lastWords = banter(outcome === 'left' ? 'unfinished' : outcome === 'capped' ? 'capped' : battle === 'wake' ? 'awake' : battle === 'calm' ? 'asleep' : 'ko', result.sessionId);

  const score = (
    <Animated.View
      style={[styles.scoreCard, workout && { backgroundColor: arenaTint(workout.identityColor, 0.08) }, tone !== colors.textSecondary && tone !== colors.textMuted && { borderColor: withAlpha(tone, 0.28) }]}
      entering={isFresh ? SCORE_ENTER : undefined}
    >
      {workout ? (
        <>
          <FocusLines color={readable(workout.identityColor)} y={30} inner={30} opacity={colors.scheme === 'light' ? 0.13 : 0.09} />
          <EndScene workoutId={workout.id} name={workout.name} color={workout.identityColor} style={battle} width={sceneWidth} line={lastWords} outcome={outcome} live={isFresh} best={isPb && !!previousBest} onLanded={() => setLanded(true)} />
        </>
      ) : null}
      {isFresh && isPb && landed && !abandoned && <Burst colors={[colors.pb, colors.accent, colors.text, colors.rest]} />}
      <View style={[styles.headlinePill, { backgroundColor: withAlpha(tone, 0.12) }]}>
        <View style={[styles.headlineDot, { backgroundColor: tone }]} />
        <Text style={[styles.headline, { color: tone }]} accessibilityRole="header">
          {headline}
        </Text>
      </View>
      <View style={styles.numbers}>
        <Text style={styles.workoutName}>{workout?.name ?? 'Workout'}</Text>
        <View style={styles.scoreRow}>
          <Text style={styles.score}>{scoreMain}</Text>
          {scoreUnit ? <Text style={styles.scoreUnit}>{scoreUnit}</Text> : null}
        </View>
        {reps && <Text style={styles.sub}>in {formatDuration(result.completionMs)}</Text>}
        {versus && <Text style={styles.versus}>{versus}</Text>}
      </View>
      <View style={styles.pills}>
        {raced ? <Pill label={SCALING_LABELS[result.scalingCategory as ScalingCategory] ?? result.scalingCategory} /> : null}
        {isPb && <Pill label="PB" color={colors.pb} />}
        {vsBest && <Pill label={`${vsBest} vs best`} color={improved ? colors.ahead : colors.behind} />}
        {crits > 0 && <Pill label={crits === 1 ? '1 critical hit' : `${crits} critical hits`} color={colors.accent} />}
      </View>
      {ending && <Text style={styles.ending}>{ending}</Text>}
      {targets ? (
        <View style={styles.medals}>
          <MedalRow targets={targets} won={handedOver ? medal : null} after={isFresh ? MEDALS_MS : null} />
          <Text style={styles.medalLine}>{medalLine}</Text>
        </View>
      ) : null}
      {!targets && isPb && !abandoned && !uncounted && <Text style={styles.note}>{previousBest ? `Next time, this is the ${reps ? 'score' : 'time'} to beat.` : 'Next time, you race this.'}</Text>}
      {uncounted && !abandoned && <Text style={styles.note}>{counts.sets.length ? 'Nobody has counted the reps yet. Say how many, and they become the score to beat.' : 'No reps counted this time. Tap + during the fight and they become the score to beat.'}</Text>}
      {abandoned && workout?.format === 'death_by' && !result.roundsCompleted && <Text style={styles.note}>Minute one got away. Tap Done before each minute runs out: that is how it knows you made it.</Text>}
      {programNote && <Text style={styles.note}>{programNote}</Text>}
    </Animated.View>
  );

  const { state: told } = counts;
  const countCard = told && counts.sets.length > 0 && (
    <CountCard
      sets={counts.sets}
      total={scoreReps}
      noun={roundNoun(told.structure)}
      nameOf={(id) => names.get(id) ?? titleCase(id)}
      guessOf={(set) => guessReps(told, set, summary.opponentCheckpoints)}
      noteOf={(set) => {
        const theirs = repsInSet(summary.opponentCheckpoints, set);
        return theirs === null ? undefined : `past you ${theirs}`;
      }}
      onPick={counts.pick}
      fresh={isFresh}
    />
  );

  const laterOn = isFresh ? STICKERS_MS : null;
  const dareCard = rewards?.dare && <DareResult outcome={rewards.dare} hats={rewards.hats} busy={swearing} onConfirm={onSwear} />;
  const hatCard = rewards?.newHat && <NewHat hat={rewards.newHat} after={laterOn} />;
  const stickerCard = !!rewards?.stickers.length && <StickerHaul stickers={rewards.stickers} after={laterOn} onOpen={() => router.push({ pathname: '/progress', params: { tab: 'rewards' } })} />;

  const standingCard = standing && workout && (
    <Card
      onPress={() => router.push({ pathname: '/progress', params: { tab: 'monsters' } })}
      accent={standing.promoted ? colors.pb : undefined}
      style={styles.reward}
      accessibilityLabel={`${standing.isNew ? `${workout.name} joins your collection. ` : ''}Your rank: ${standing.rank.rank.title}.${standing.rank.next ? ` ${standing.rank.toNext} to go for ${standing.rank.next.title}.` : ''}`}
    >
      <View style={styles.rewardRow}>
        <MonsterTile workoutId={workout.id} color={workout.identityColor} size={52} mood={battle === 'calm' ? 'sleep' : 'ko'} />
        <View style={styles.rewardText}>
          <Text style={styles.rewardTitle}>{standing.isNew ? `${workout.name} joins your collection` : `Beaten ${standing.wins} times`}</Text>
          <Text style={styles.rewardMore}>{monsterCard(workout.id).species}</Text>
        </View>
      </View>
      <View style={styles.rankRow}>
        <Icon name="trophy" size={15} color={colors.pb} strokeWidth={2.2} />
        <Text style={[styles.rankTitle, standing.promoted && { color: colors.pb }]}>{standing.promoted ? `New rank: ${standing.rank.rank.title}` : standing.rank.rank.title}</Text>
        {standing.rank.next ? <Text style={styles.rewardMore}>{standing.rank.toNext} to go</Text> : null}
      </View>
      {standing.rank.next ? <ProgressBar progress={standing.rank.progress} color={colors.pb} /> : null}
      <Text style={styles.rankLine}>{standing.promoted || !standing.rank.next ? standing.rank.rank.line : `Next up: ${standing.rank.next.title}`}</Text>
    </Card>
  );

  const rounds = summary.checkpoints.filter((c) => c.checkpointKey.startsWith('round-'));
  const onTheClock = rounds.map((c, i) => c.elapsedActiveMs - (i > 0 ? rounds[i - 1].elapsedActiveMs : 0));
  // A round is judged on its work. The rest in front of it would make every round look slower than the first.
  const worked = rewards?.rounds.length === rounds.length ? rewards.rounds : onTheClock;
  const splits =
    !raced ? null : comparison && comparison.checkpoints.length > 0 ? (
      <Card>
        <Text style={styles.cardTitle}>Where you {comparison.won ? 'won' : 'lost'} it</Text>
        <CheckpointBreakdown
          unit={reps && comparison.checkpoints.some((c) => c.youReps != null) && workout?.format !== 'amrap' ? 'reps' : 'time'}
          items={comparison.checkpoints.map((c) => ({ label: c.label, deltaMs: c.deltaMs, repDelta: (c.youReps ?? 0) - (c.opponentReps ?? 0) }))}
        />
      </Card>
    ) : rounds.length > 0 && !(workout && isTimedIntervals(workout.format as WorkoutFormat)) ? (
      // Intervals all take the same time: what differs is in the count.
      <Card>
        <Text style={styles.cardTitle}>Your splits</Text>
        {rounds.map((c, i) => (
          <View key={c.checkpointKey} style={styles.splitRow}>
            <Text style={styles.splitLabel}>{c.label}</Text>
            <Text style={styles.splitValue}>
              {formatDuration(worked[i])}
              <Text style={styles.splitTotal}>  {formatDuration(c.elapsedActiveMs)}</Text>
            </Text>
          </View>
        ))}
        {worked.some((ms, i) => onTheClock[i] - ms >= 1000) ? <Text style={styles.splitNote}>Work only. The clock on the right includes your rests.</Text> : null}
      </Card>
    ) : null;

  const feedback = (!abandoned || isFresh) && (
    <Card>
      <Text style={styles.cardTitle}>{abandoned ? 'What happened?' : 'How did it feel?'}</Text>
      <View style={styles.pills}>
        {INTENSITY.filter((i) => !abandoned || i.key !== 'good').map((i) => (
          <Chip key={i.key} role="radio" label={i.label} selected={intensity === i.key} onPress={() => submitFeedback(i.key)} />
        ))}
        <Chip
          label="Something hurt"
          icon="info"
          color={colors.danger}
          selected={pain}
          onPress={() => {
            const next = !pain;
            setPain(next);
            void submitFeedback(intensity ?? (abandoned ? null : 'good'), next);
          }}
        />
      </View>
      {pain ? (
        <Text style={styles.note}>The next few days will be gentle ones. Stop if anything feels sharp, and talk to a professional if it does not go away.</Text>
      ) : isFresh && intensity ? (
        <Text style={styles.note}>{INTENSITY.find((i) => i.key === intensity)?.then}</Text>
      ) : null}
      <TextInput
        value={note}
        onChangeText={onNote}
        onBlur={saveNote}
        placeholder={abandoned ? 'Add a note (too late, too loud, too hungry…)' : 'Add a note (pace, breaks, what bit back…)'}
        placeholderTextColor={colors.textMuted}
        style={styles.noteInput}
        keyboardAppearance={colors.scheme}
        selectionColor={colors.accent}
        multiline
        maxLength={400}
        accessibilityLabel="Session note"
      />
    </Card>
  );

  // A fourth number would crowd a phone: with energy the row becomes two by two.
  const energyLabel = energy ? `~${formatCount(energy)} kcal` : null;
  const half = energyLabel ? styles.half : undefined;

  const heartCard = heart && (
    <Card style={styles.heartCard}>
      <View style={styles.heartIcon}>
        <Icon name="heart" size={18} color={colors.behind} strokeWidth={2} />
      </View>
      <View style={[styles.flexRow, energyLabel && styles.twoByTwo]}>
        <Stat label="Avg heart rate" value={`${heart.avgBpm}`} small style={half} />
        <Stat label="Peak" value={`${heart.maxBpm}`} small color={colors.behind} style={half} />
        <Stat label="Low" value={`${heart.minBpm}`} small style={half} />
        {energyLabel ? <Stat label="Energy" value={energyLabel} small style={half} /> : null}
      </View>
      <Text style={styles.heartSource}>bpm · {HEALTH_PROVIDER}</Text>
    </Card>
  );

  const pbStat = raced && summary.pb ? summary.pb : null;
  const four = !heart && !!energyLabel && !!pbStat;
  const stats = (
    <Card>
      <View style={[styles.statsRow, four && styles.twoByTwo]}>
        <Stat label="Attempts" value={String(summary.attempts)} small style={four && styles.half} />
        {pbStat ? <Stat label="PB" value={formatScore(pbStat)} color={colors.pb} small style={four && styles.half} /> : null}
        <Stat label="When" value={relativeDay(result.createdAt)} small style={four && styles.half} />
        {!heart && energyLabel ? <Stat label="Energy" value={energyLabel} small style={four && styles.half} /> : null}
      </View>
    </Card>
  );

  const tomorrowCard = !upNext && tomorrow && <TomorrowCard plan={tomorrow.plan} when={tomorrow.when} workout={tomorrow.workout} onOpen={() => router.push(`/workout/${tomorrow.workout.id}`)} />;

  /** Blocks come in under a fresh score one after another; an old result is simply there. */
  const stagger = (blocks: React.ReactNode[], from: number) =>
    blocks.map((block, key) => ({ block, key })).filter((x) => !!x.block).map(({ block, key }, i) => (
      <Rise key={key} index={isFresh ? from + i : 0}>
        {block}
      </Rise>
    ));

  /** What to do now: always in reach of a tired thumb. */
  const onward = isFresh && (
    <View style={styles.onward}>
      {upNext ? (
        <>
          <Button title="Not now" variant="secondary" size="lg" onPress={() => router.replace('/today')} accessibilityHint="The rest of today’s session waits on Today" />
          <Button title={`${upNext.label}: ${upNext.workout.name}`} icon="play" size="lg" loading={starting} onPress={startNext} style={styles.grow} accessibilityHint="Starts the next part of today’s session" />
        </>
      ) : (
        <>
          {workout ? <Button title="Rematch" icon="bolt" variant="secondary" size="lg" onPress={rematchNow} /> : null}
          <Button title="Done" icon="check" size="lg" onPress={() => router.replace('/today')} style={styles.grow} />
        </>
      )}
    </View>
  );

  const actions = (
    <View style={styles.actions}>
      {!isFresh && workout ? <Button title="Open workout" icon="forward" variant="secondary" onPress={() => router.push(`/workout/${workout.id}`)} /> : null}
      {workout ? <Button title="Tell somebody" icon="share" variant="secondary" loading={sharing} onPress={() => void onShare()} accessibilityHint="Opens the share sheet with a picture of your result" /> : null}
      <Button title="Delete result" variant="ghost" size="sm" onPress={onDelete} />
    </View>
  );

  return (
    <Screen
      narrow={!isWide}
      footer={
        onward && !isWide ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.footerInner}>{onward}</View>
          </View>
        ) : undefined
      }
    >
      {!isFresh && <ScreenHeader title="" onBack={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />}
      {isWide ? (
        <View style={styles.columns}>
          <View style={styles.flex}>
            {score}
            {onward}
            {stagger([countCard, splits, tomorrowCard], 3)}
          </View>
          <View style={styles.side}>{stagger([dareCard, hatCard, stickerCard, standingCard, feedback, heartCard, stats, actions], 3)}</View>
        </View>
      ) : (
        <View style={styles.stack}>
          {score}
          {stagger([countCard, dareCard, hatCard, stickerCard, standingCard, feedback, tomorrowCard, splits, heartCard, stats, actions], 3)}
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1, gap: spacing.sm + 4 },
  stack: { gap: spacing.sm + 4, paddingTop: spacing.md },
  columns: { flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start', paddingTop: spacing.md },
  side: { width: 380, gap: spacing.sm + 4 },
  scoreCard: { backgroundColor: colors.surface, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border, paddingTop: spacing.md, paddingBottom: spacing.lg, alignItems: 'center', gap: spacing.sm, overflow: 'hidden', ...elevation(2) },
  numbers: { alignItems: 'center' },
  headlinePill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, marginTop: spacing.sm },
  headlineDot: { width: 6, height: 6, borderRadius: 3 },
  headline: { ...typography.callout, fontFamily: fonts.semibold },
  workoutName: { ...typography.heading, letterSpacing: 0.6, color: colors.text },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  score: { ...typography.numeral, fontSize: 84, lineHeight: 88, letterSpacing: -3.5, color: colors.text },
  scoreUnit: { ...typography.heading, color: colors.textSecondary },
  sub: { ...typography.body, color: colors.textSecondary },
  versus: { ...typography.figure, fontSize: 16, color: colors.textSecondary },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: spacing.xs },
  note: { ...typography.callout, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs, paddingHorizontal: spacing.lg },
  ending: { ...typography.callout, color: colors.text, textAlign: 'center', marginTop: spacing.xs, paddingHorizontal: spacing.lg },
  medals: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm + 2 },
  medalLine: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  reward: { gap: spacing.sm },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rewardText: { flex: 1 },
  rewardTitle: { ...typography.subheading, color: colors.text },
  rewardMore: { ...typography.caption, color: colors.textSecondary },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.xs },
  rankTitle: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flex: 1 },
  rankLine: { ...typography.caption, color: colors.textMuted },
  cardTitle: { ...typography.subheading, color: colors.text, marginBottom: spacing.sm },
  noteInput: { ...typography.body, color: colors.text, backgroundColor: colors.background, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 12, marginTop: spacing.md, minHeight: 72, textAlignVertical: 'top' },
  splitRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  splitLabel: { ...typography.callout, color: colors.text },
  splitValue: { ...typography.figure, color: colors.text },
  splitTotal: { ...typography.caption, color: colors.textMuted },
  splitNote: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm + 2 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  twoByTwo: { flexWrap: 'wrap', columnGap: 0, rowGap: spacing.md },
  half: { width: '50%' },
  heartCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  heartIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.behind, 0.12) },
  flexRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, minWidth: 200 },
  heartSource: { ...typography.caption, color: colors.textMuted, width: '100%', marginTop: -spacing.xs },
  actions: { gap: spacing.sm + 2 },
  grow: { flex: 1 },
  onward: { flexDirection: 'row', gap: spacing.sm + 2 },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background, paddingHorizontal: spacing.md + 4, paddingTop: spacing.sm + 4 },
  footerInner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
}));
