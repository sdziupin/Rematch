import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { arenaTint, Bubble, FocusLines } from '../../src/components/Arena';
import { Button } from '../../src/components/Button';
import { BodyMap, TrendChart } from '../../src/components/charts';
import { Corner } from '../../src/components/Corner';
import { COACH_CARD, meantFor } from '../../src/components/coachText';
import { confirmAction, showToast } from '../../src/components/Dialogs';
import { ExerciseAnimation } from '../../src/components/ExerciseAnimation';
import { Icon } from '../../src/components/Icon';
import { MEDAL_NAME, MedalMark } from '../../src/components/Medal';
import { headroom, Monster, MonsterTile } from '../../src/components/Monster';
import { DareLine, medalGoal, MedalRow } from '../../src/components/Rewards';
import { StructurePreview } from '../../src/components/StructurePreview';
import { Text, TextLimit } from '../../src/components/Text';
import { Card, Chip, EmptyState, Pill, ProgressBar, Screen, ScreenHeader, SectionTitle, Segmented, Stat } from '../../src/components/ui';
import { helpersFor } from '../../src/content/daily';
import { banter, monsterCard } from '../../src/content/monsters';
import { insideOf } from '../../src/content/moves';
import { WORKOUT_SEEDS } from '../../src/content/seed';
import { storyOf } from '../../src/content/stories';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, type EquipmentId, type MuscleId } from '../../src/content/types';
import { getExercisesByIds, getWorkoutById, loadWorkoutPlan, parseJsonArray } from '../../src/db/repository';
import type { ExerciseRow, PersonalBestRow, ResultRow, WorkoutRow } from '../../src/db/schema';
import { mustWarmUp } from '../../src/domain/athlete';
import { battleStyle } from '../../src/domain/battle';
import { isTooMuch, swapsReason } from '../../src/domain/body';
import { isCoachWorkoutId } from '../../src/domain/coach';
import { hasMedals, medalTargets, nextMedal } from '../../src/domain/medals';
import { muscleLoad, workOf } from '../../src/domain/stats';
import { categoryForSwaps, easierChain, presetSwaps, SCALING_LABELS } from '../../src/domain/scaling';
import type { PartialKey, ScalingCategory, WorkoutStructure } from '../../src/domain/types';
import { formatDuration, formatScore, minutesLabel, titleCase } from '../../src/domain/utils';
import { minutesRange, structureLabel } from '../../src/engine/workoutEngine';
import { useLayout } from '../../src/hooks/useLayout';
import { useLoadFailed } from '../../src/hooks/useLoadFailed';
import { haptic, playSound } from '../../src/services/cues';
import { getCoachWorkoutInfo, markCoachWorkoutSeen, removeCoachWorkout, type CoachWorkoutInfo } from '../../src/services/coachService';
import { archiveCustomWorkout } from '../../src/services/customWorkoutService';
import { difficultyLabel } from '../../src/services/recommendationService';
import { confirmDare, dareToday, getMedalCase, type DareToday, type MedalCase } from '../../src/services/rewardService';
import { limitsFor } from '../../src/services/athleteService';
import { getBeaten, getLastSize, getPb, listResults } from '../../src/services/sessionService';
import { getWorkoutTrend, type TrendPoint } from '../../src/services/statsService';
import { beginWorkout, resolveDanglingSession } from '../../src/services/startWorkout';
import { useSettings } from '../../src/store/settingsStore';
import { colors, elevation, fonts, makeStyles, radius, readable, spacing, typography, withAlpha } from '../../src/theme';

const VARIANTS: PartialKey[] = ['full', 'three_quarter', 'half', 'quarter'];
const VARIANT_LABEL: Record<PartialKey, string> = { full: 'Full', three_quarter: '¾', half: '½', quarter: '¼' };

const sameSwaps = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

const NO_SWAPS: Record<string, string> = {};

type Plan = NonNullable<Awaited<ReturnType<typeof loadWorkoutPlan>>>;
/** Who runs next to you: your best, your last attempt, or nobody. */
type Rival = 'best' | 'last' | 'none';

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function WorkoutDetailScreen() {
  const styles = useStyles();
  const defaultOpponent = useSettings((st) => st.defaultOpponent);
  const neckFriendly = useSettings((st) => st.neckFriendly);
  const athlete = useSettings((st) => st.athlete);
  const params = useLocalSearchParams<{ id: string; variant?: string; program?: string; key?: string }>();
  const router = useRouter();
  const { isWide, width, height, bigText } = useLayout();
  const insets = useSafeAreaInsets();
  const [chosenSize, setPartialKey] = useState<PartialKey | null>((VARIANTS as string[]).includes(params.variant ?? '') ? (params.variant as PartialKey) : null);
  const partialKey = chosenSize ?? 'full';
  const [plan, setPlan] = useState<Plan | null>(null);
  const [missing, setMissing] = useState(false);
  const [exercises, setExercises] = useState<Map<string, ExerciseRow>>(new Map());
  /** What the athlete's own limits change here. */
  const [limits, setLimits] = useState<Record<string, string>>({});
  /** Swaps chosen by hand. Until then the limits decide. */
  const [chosenSwaps, setSwaps] = useState<Record<string, string> | null>(null);
  // Somebody who built a workout knows what is in it: there the swaps are an offer.
  const swaps = chosenSwaps ?? (plan?.workout.source === 'custom' ? NO_SWAPS : limits);
  const [easierOpen, setEasierOpen] = useState(false);
  const [pb, setPb] = useState<PersonalBestRow | null>(null);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [wins, setWins] = useState(0);
  const [warmup, setWarmup] = useState<WorkoutRow | null>(null);
  const [medals, setMedals] = useState<MedalCase | null>(null);
  const [dare, setDare] = useState<DareToday | null>(null);
  /** Set when the coach made this one: the notes and the day it is meant for. */
  const [coachInfo, setCoachInfo] = useState<CoachWorkoutInfo | null>(null);
  const [confirming, setConfirming] = useState(false);
  /** Nobody can look at a monster for long without poking it. */
  const [pokes, setPokes] = useState(0);
  const onPoke = () => {
    setPokes((n) => n + 1);
    haptic('light');
    playSound('pop');
  };
  const [picked, setPicked] = useState<Rival | null>(null);
  const [starting, setStarting] = useState(false);

  const chainOf = useCallback((id: string) => easierChain(id, (x) => exercises.get(x)?.easierVariantId), [exercises]);
  /** Everything a movement can be done as: as written, easier, or what suits the athlete. */
  const optionsFor = (rx: string) => [...new Set([...chainOf(rx), ...(limits[rx] ? [limits[rx]] : [])])];
  // Only swaps for movements in the chosen size count (a ¼ workout may not include them all).
  const activeSwaps = useMemo(() => {
    if (!plan) return swaps;
    const present = new Set(plan.structure.rounds.flatMap((r) => r.steps.map((st) => st.exerciseId)));
    return Object.fromEntries(Object.entries(swaps).filter(([rx]) => present.has(rx)));
  }, [plan, swaps]);
  const scaling: ScalingCategory = useMemo(() => categoryForSwaps(activeSwaps, chainOf), [activeSwaps, chainOf]);

  // No size in the link: open the one finished here last, because that is the one with a time to beat.
  useEffect(() => {
    // Not knowing it is no reason to stay away.
    if (!chosenSize) void getLastSize(params.id).catch(() => null).then((size) => setPartialKey((now) => now ?? size ?? 'full'));
  }, [params.id, chosenSize]);

  const failed = useLoadFailed(!plan);
  const load = useCallback(async () => {
    if (!chosenSize) return;
    const p = await loadWorkoutPlan(params.id, chosenSize);
    if (!p) {
      setMissing(true);
      return;
    }
    const own = (await limitsFor(p.structure)).swaps;
    setPlan(p);
    setLimits(own);
    const ids = p.fullStructure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId));
    let map = await getExercisesByIds([...ids, ...Object.values(own)]);
    // Pull in two levels of easier variants for the scaling picker.
    for (let depth = 0; depth < 2; depth++) {
      const more = [...map.values()].map((e) => e.easierVariantId).filter((x): x is string => !!x && !map.has(x));
      if (!more.length) break;
      map = new Map([...map, ...(await getExercisesByIds(more))]);
    }
    setExercises(map);
    setTrend(await getWorkoutTrend(p.workout.id, p.version.id));
    setWins((await getBeaten()).get(p.workout.id)?.wins ?? 0);
    setMedals(await getMedalCase(p.workout.id).catch(() => null));
    setDare(await dareToday({ id: p.workout.id, kind: p.workout.kind, structure: p.sizes.full ?? p.fullStructure }).catch(() => null));
  }, [params.id, chosenSize]);

  const loadScores = useCallback(async () => {
    if (!plan) return;
    setPb(await getPb(plan.workout.id, plan.version.id, plan.variant.id, scaling));
    setResults(await listResults(plan.workout.id, plan.variant.id, scaling, plan.version.id));
  }, [plan, scaling]);

  useFocusEffect(
    useCallback(() => {
      load().catch(failed);
    }, [load, failed]),
  );
  useFocusEffect(
    useCallback(() => {
      void loadScores();
    }, [loadScores]),
  );
  useFocusEffect(
    useCallback(() => {
      if (!isCoachWorkoutId(params.id)) return setCoachInfo(null);
      void getCoachWorkoutInfo(params.id).then(setCoachInfo);
      void markCoachWorkoutSeen(params.id);
    }, [params.id]),
  );
  useEffect(() => {
    const helper = helpersFor(params.id, athlete ?? undefined);
    if (helper) getWorkoutById(helper.warmupId).then(setWarmup);
  }, [params.id, athlete]);

  const targets = useMemo(() => (plan && hasMedals(plan.workout.kind) ? medalTargets(plan.structure, activeSwaps) : null), [plan, activeSwaps]);
  const effort = useMemo(() => {
    if (!plan) return {};
    const muscles = new Map([...exercises.values()].map((e) => [e.id, { primary: parseJsonArray(e.primaryMusclesJson), secondary: parseJsonArray(e.secondaryMusclesJson) }]));
    return muscleLoad(workOf(plan.structure, activeSwaps), muscles);
  }, [plan, activeSwaps, exercises]);

  const sizes = useMemo(() => (plan ? VARIANTS.flatMap((key) => (plan.sizes[key] ? [{ key, minutes: minutesRange(plan.sizes[key]) }] : [])) : []), [plan]);

  if (missing) {
    return (
      <Screen narrow>
        <ScreenHeader title="Not found" onBack={() => router.back()} />
        <EmptyState title="This workout doesn’t exist anymore." action={<Button title="Browse workouts" onPress={() => router.replace('/library')} />} />
      </Screen>
    );
  }
  if (!plan) return <Screen>{null}</Screen>;

  const w = plan.workout;
  const fromCoach = isCoachWorkoutId(w.id);
  const color = w.identityColor;
  const tint = readable(color);
  const card = fromCoach ? COACH_CARD : monsterCard(w.id);
  const story = storyOf(w.id);
  const style = battleStyle(w.kind);
  const fight = style === 'fight';
  const structure: WorkoutStructure = plan.structure;
  const uniqueMoves = [...new Set(plan.structure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId)))];
  const scalable = uniqueMoves.filter((id) => optionsFor(id).length > 1);
  const limited = Object.keys(limits);
  const fitted = limited.length > 0 && limited.every((rx) => swaps[rx] === limits[rx]);
  /** An easier version of everything, without falling back on what the athlete asked to avoid. */
  const preset = (level: 1 | 2) =>
    Object.fromEntries(
      Object.entries(presetSwaps(uniqueMoves, chainOf, level))
        .map(([rx, id]) => [rx, isTooMuch(id, athlete) ? limits[rx] : id])
        .concat(Object.entries(limits).filter(([rx]) => chainOf(rx).length < 2))
        .filter((pair): pair is [string, string] => !!pair[1]),
    );
  const last = results[0] ?? null;
  const notes = WORKOUT_SEEDS.find((s) => s.id === w.id)?.notes ?? [];
  const equipment = parseJsonArray(w.equipmentJson).filter((e) => e !== 'bodyweight') as EquipmentId[];
  const program = params.program ? { programEnrollmentId: params.program, programSessionKey: params.key ?? null } : {};

  const won = medals?.sizes[partialKey] ?? null;
  /** The medal whose pace runs along when no past attempt does. */
  const goal = nextMedal(won) ?? 'gold';

  // Profile › "Rematch button races" decides who runs along by default.
  const rivals: { key: Rival; label: string; sessionId: string | null }[] = fight
    ? [
        ...(pb ? [{ key: 'best' as const, label: `Best ${formatScore(pb)}`, sessionId: pb.sessionId }] : []),
        ...(last && last.sessionId !== pb?.sessionId ? [{ key: 'last' as const, label: `Last ${formatScore(last)}`, sessionId: last.sessionId }] : []),
        ...(pb || last ? [{ key: 'none' as const, label: targets ? `${MEDAL_NAME[goal]} pace` : 'Nobody', sessionId: null }] : []),
      ]
    : [];
  const wanted: Rival[] = picked ? [picked] : defaultOpponent === 'last' ? ['last', 'best'] : ['best', 'last'];
  const rival = wanted.map((k) => rivals.find((r) => r.key === k)).find((r) => !!r) ?? rivals[0] ?? null;

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const proceed = await resolveDanglingSession((name) =>
        confirmAction({
          title: `${name} is still in progress`,
          message: 'Starting a new workout ends it. What you did is kept as an unfinished result.',
          confirmLabel: 'Start new',
        }),
      );
      if (!proceed) return;
      await beginWorkout({ workoutId: w.id, partialKey, scalingCategory: scaling, swaps: activeSwaps, opponentSessionId: rival?.sessionId ?? null, ...program });
      router.push('/workout/active');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not start the workout.', { tone: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const cycleSwap = (rx: string) => {
    const chain = optionsFor(rx);
    const current = swaps[rx] ?? rx;
    const next = chain[(chain.indexOf(current) + 1) % chain.length];
    setSwaps(() => {
      const copy = { ...swaps };
      if (next === rx) delete copy[rx];
      else copy[rx] = next;
      return copy;
    });
  };

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/library'));

  const onArchive = async () => {
    const ok = await confirmAction({ title: `Delete ${w.name}?`, message: 'It disappears from your library. Your results stay in your history.', confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    await archiveCustomWorkout(w.id);
    showToast('Workout deleted');
    router.back();
  };

  const onRemove = async () => {
    const ok = await confirmAction({ title: `Remove ${w.name}?`, message: 'It disappears from your library. Your history and bests stay.', confirmLabel: 'Remove', destructive: true });
    if (!ok) return;
    await removeCoachWorkout(w.id);
    showToast('Workout removed');
    leave();
  };

  const trendValues = trend.filter((t) => t.variantId === plan.variant.id && t.scaling === scaling).map((t) => t.value);
  const scoreType = plan.version.rulesJson.includes('"reps"') ? 'reps' : 'time';
  const race = rival?.sessionId ? (rival.key === 'best' && pb ? pb : last) : null;

  // The moves belong on the first screen, so the monster gets smaller on a short one.
  const portrait = isWide ? 176 : height < 760 ? 118 : 146;
  const headerBlock = (
    <View style={[styles.arena, { backgroundColor: arenaTint(color, 0.13), borderColor: withAlpha(tint, 0.28) }]}>
      <FocusLines color={tint} y={40} inner={26} opacity={colors.scheme === 'light' ? 0.2 : 0.13} />
      <Bubble>{pokes > 0 ? banter('poke', w.name.length + pokes) : wins > 0 && fight ? banter('rematch', wins) : card.taunt}</Bubble>
      <Pressable onPress={onPoke} accessibilityRole="button" accessibilityLabel={`${w.name}: ${card.species}. Poke it.`}>
        <Monster
          workoutId={w.id}
          color={color}
          size={portrait}
          mood={style === 'wake' && pokes === 0 ? 'sleep' : 'idle'}
          alive
          hit={pokes}
          style={{ marginTop: 14 - portrait * headroom(w.id, color) }}
          accessibilityLabel={`${w.name}: ${card.species}`}
        />
      </Pressable>
      <Text style={styles.name} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
        {w.name}
      </Text>
      <Text style={styles.species}>{card.species}</Text>
      <View style={styles.pills}>
        <Pill label={story?.kind === 'mission' ? 'Mission' : structureLabel(plan.structure)} color={tint} />
        <Pill label={difficultyLabel(w.difficulty)} />
        <Pill label={w.kind === 'warmup' ? 'Warm-up' : w.kind === 'cooldown' ? 'Cool-down' : w.kind === 'flow' ? 'Slow flow' : titleCase(w.focus)} />
        {(equipment.length ? equipment : []).map((e) => (
          <Pill key={e} label={EQUIPMENT_LABELS[e] ?? e} />
        ))}
        {w.source === 'custom' ? <Pill label={fromCoach ? 'Coach' : 'Custom'} /> : null}
        {neckFriendly && insideOf(w.id)?.loadsNeck ? <Pill label="Loads the neck" color={colors.behind} /> : null}
        {wins > 0 ? <Pill label={fight ? `Beaten ${wins}×` : `Done ${wins}×`} color={colors.pb} /> : null}
      </View>
    </View>
  );

  const swear = async () => {
    if (confirming || !dare?.sessionId) return;
    setConfirming(true);
    try {
      await confirmDare(dare.sessionId);
      await load();
    } catch {
      showToast('That did not stick. Try again.', { tone: 'error' });
    } finally {
      setConfirming(false);
    }
  };

  const medalBlock = targets && (
    <Card style={styles.medalCard}>
      <MedalRow targets={targets} won={won} size={38} />
      <Text style={styles.medalNote}>
        {won === 'gold' ? 'Gold in this size. Only you can beat you now.' : `${MEDAL_NAME[goal]} ${won ? 'is next' : 'comes first'}: ${targets.type === 'time' ? `finish within ${medalGoal(targets, goal)}` : `reach ${medalGoal(targets, goal)}`}.`}
      </Text>
    </Card>
  );

  const muscles = Object.entries(effort).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const muscleBlock = muscles.length > 0 && (
    <View>
      <SectionTitle style={styles.sectionHead}>Where you will feel it</SectionTitle>
      <Card style={styles.muscles}>
        <BodyMap load={effort} height={150} labels={false} color={tint} />
        <View style={styles.muscleList}>
          {muscles.map(([m, share]) => (
            <View key={m} style={styles.muscle}>
              <Text style={styles.muscleName}>{MUSCLE_LABELS[m as MuscleId] ?? m.replace(/_/g, ' ')}</Text>
              <ProgressBar progress={share} color={tint} />
            </View>
          ))}
        </View>
      </Card>
    </View>
  );

  const about = (
    <View style={styles.about}>
      {dare ? <DareLine today={dare} busy={confirming} onConfirm={() => void swear()} style={styles.dare} /> : null}
      {story || w.description ? <Text style={styles.description}>{story?.brief ?? w.description}</Text> : null}
      {coachInfo && (coachInfo.notes.length > 0 || coachInfo.suggestedDay) ? (
        <View style={styles.coach}>
          <Text style={styles.tipTitle} accessibilityRole="header">
            From your coach
          </Text>
          {coachInfo.suggestedDay ? <Text style={styles.coachDay}>{meantFor(coachInfo.suggestedDay)}</Text> : null}
          <Notes items={coachInfo.notes} color={tint} />
        </View>
      ) : null}
      <Card accent={tint} style={styles.tip}>
        <View style={[styles.tipIcon, { backgroundColor: withAlpha(tint, 0.16) }]}>
          <Icon name="target" size={18} color={tint} strokeWidth={2.2} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.tipTitle}>{fight ? 'How to beat it' : 'How to do it well'}</Text>
          <Text style={styles.tipText}>{card.tip}</Text>
        </View>
      </Card>
    </View>
  );

  const sizeBlock = (
    <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel="Workout size">
      {sizes.map(({ key, minutes }) => {
        const on = key === partialKey;
        return (
          <Pressable
            key={key}
            onPress={() => setPartialKey(key)}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={`${VARIANT_LABEL[key]} size, ${minutesLabel(minutes.min, minutes.max)}${medals?.sizes[key] ? `, ${medals.sizes[key]} medal` : ''}`}
            style={(st) => [styles.size, on && { backgroundColor: withAlpha(tint, 0.16), borderColor: tint }, st.pressed && styles.pressed]}
          >
            <TextLimit max={1.35}>
              <Text style={[styles.sizeLabel, on && { color: colors.text }]}>{VARIANT_LABEL[key]}</Text>
              <Text style={styles.sizeMinutes}>{minutesLabel(minutes.min, minutes.max)}</Text>
            </TextLimit>
            {medals?.sizes[key] ? <MedalMark medal={medals.sizes[key]!} size={20} style={styles.sizeMedal} /> : null}
          </Pressable>
        );
      })}
    </View>
  );

  const corner = fight ? <Corner athlete={athlete} /> : null;
  /** Asthma, blood pressure, age: then the warm-up is part of the fight. */
  const warmFirst = !!athlete && mustWarmUp(athlete.needs);
  const warmupRow = warmup && fight && (
    <Card onPress={() => router.push(`/workout/${warmup.id}`)} style={styles.warmup} accessibilityLabel={`Warm up with ${warmup.name} first`}>
      <MonsterTile workoutId={warmup.id} color={warmup.identityColor} size={44} />
      <View style={styles.flex}>
        <Text style={styles.warmupTitle}>{warmFirst ? `Wake up ${warmup.name} first. Corner’s orders.` : `Cold? Wake up ${warmup.name} first`}</Text>
        <Text style={styles.swapSub}>Warm-up, {minutesLabel(warmup.estimatedMinutesMin, warmup.estimatedMinutesMax)}</Text>
      </View>
      <Icon name="forward" size={16} color={colors.textMuted} />
    </Card>
  );

  const why = athlete ? swapsReason(limits, athlete) : '';
  const limitsNote = limited.length > 0 && (
    <View style={styles.fit}>
      <Icon name="swap" size={16} color={tint} strokeWidth={2.2} />
      <Text style={styles.fitText}>
        {fitted ? `${limited.length} ${limited.length === 1 ? 'move' : 'moves'} swapped: ${why}.` : `${limited.length} ${limited.length === 1 ? 'move here is' : 'moves here are'} on your go-easy list.`}
      </Text>
      <Button title={fitted ? 'As written' : 'Swap'} variant="secondary" size="sm" onPress={() => setSwaps(fitted ? {} : limits)} accessibilityHint={fitted ? 'Puts the original moves back' : 'Trades them for moves that suit you'} />
    </View>
  );

  const workoutBlock = (
    <View>
      <SectionTitle style={styles.sectionHead} right={scaling === 'rx' || fitted ? undefined : <Pill label={SCALING_LABELS[scaling]} color={colors.behind} />}>{story ? (story.kind === 'boss' ? 'The boss' : 'The mission') : fight ? 'The fight' : 'The plan'}</SectionTitle>
      {limitsNote}
      <StructurePreview structure={structure} exercises={exercises} swaps={swaps} onExercisePress={(id) => router.push(`/exercise/${id}`)} phases={story?.phases?.map((p) => p.title)} />
      {notes.length > 0 ? (
        <View style={styles.notes} accessibilityLabel="Coaching notes">
          <Notes items={notes} color={tint} />
        </View>
      ) : null}
    </View>
  );

  const easierBlock = scalable.length > 0 && (
    <View style={styles.swapList}>
      <Pressable onPress={() => setEasierOpen((v) => !v)} accessibilityRole="button" aria-expanded={easierOpen} style={(st) => [styles.swapHead, st.pressed && styles.pressed]}>
        <Icon name="swap" size={18} color={colors.textSecondary} />
        <View style={styles.flex}>
          <Text style={styles.swapName}>Make it easier</Text>
          <Text style={styles.swapSub}>{scaling === 'rx' ? 'Swap any move for a kinder one' : `${Object.keys(activeSwaps).length} swapped, saved as ${SCALING_LABELS[scaling].toLowerCase()}`}</Text>
        </View>
        <View style={{ transform: [{ rotate: easierOpen ? '-90deg' : '90deg' }] }}>
          <Icon name="forward" size={16} color={colors.textMuted} />
        </View>
      </Pressable>
      {easierOpen ? (
        <>
          <View style={styles.presets} accessibilityRole="radiogroup" accessibilityLabel="How hard">
            <Chip role="radio" label="As written" selected={scaling === 'rx'} onPress={() => setSwaps({})} />
            {limited.length > 0 ? <Chip role="radio" label="Fits you" selected={sameSwaps(swaps, limits)} onPress={() => setSwaps(limits)} /> : null}
            {/* Two sets of swaps can be the same one: the first name for it wins. */}
            <Chip role="radio" label="Easier" selected={sameSwaps(swaps, preset(1)) && !sameSwaps(swaps, limits)} onPress={() => setSwaps(preset(1))} />
            <Chip role="radio" label="Easiest" selected={sameSwaps(swaps, preset(2)) && !sameSwaps(swaps, preset(1)) && !sameSwaps(swaps, limits)} onPress={() => setSwaps(preset(2))} />
          </View>
          {scalable.map((rx) => {
            const chosen = swaps[rx] ?? rx;
            const level = optionsFor(rx).indexOf(chosen);
            return (
              <Pressable
                key={rx}
                onPress={() => cycleSwap(rx)}
                accessibilityRole="button"
                accessibilityLabel={`${exercises.get(rx)?.name}: doing ${exercises.get(chosen)?.name}. Tap to change.`}
                style={(st) => [styles.swapRow, (st as { hovered?: boolean }).hovered && styles.swapHover]}
              >
                <ExerciseAnimation exerciseId={chosen} category={exercises.get(chosen)?.category} size={40} playing={false} />
                <View style={styles.flex}>
                  <Text style={styles.swapName}>{exercises.get(chosen)?.name ?? chosen}</Text>
                  <Text style={styles.swapSub}>{level === 0 ? 'As written' : `Instead of ${exercises.get(rx)?.name ?? rx}`}</Text>
                </View>
                <Icon name="swap" size={16} color={level === 0 ? colors.textMuted : colors.behind} />
              </Pressable>
            );
          })}
        </>
      ) : null}
    </View>
  );

  const stats = fight && results.length > 0 && (
    <Card style={styles.statsCard}>
      <View style={styles.statsRow}>
        <Stat label="Best" value={pb ? formatScore(pb) : '—'} color={pb ? colors.pb : undefined} style={styles.flex} />
        <Stat label="Last" value={last ? formatScore(last) : '—'} style={styles.flex} />
        <Stat label="Attempts" value={String(results.length)} style={styles.flex} />
      </View>
      {trendValues.length >= 2 && (
        <TrendChart values={trendValues} lowerIsBetter={scoreType === 'time'} width={isWide ? 340 : 300} format={(v) => (scoreType === 'reps' ? `${v}` : formatDuration(v))} />
      )}
      <Text style={styles.statsNote}>
        {VARIANT_LABEL[partialKey]}, {SCALING_LABELS[scaling]}. Scores only compare within the same version, size and scaling.
      </Text>
    </Card>
  );

  const actions = (
    <View style={styles.actions}>
      {rivals.length > 0 && rival ? (
        <View style={styles.rivals}>
          {bigText || width < 350 ? null : <Text style={styles.rivalLabel}>Racing</Text>}
          <Segmented options={rivals.map((r) => ({ key: r.key, label: r.label }))} value={rival.key} onChange={setPicked} fill style={styles.flex} />
          {results.length > 2 ? (
            <Button
              title="More"
              variant="ghost"
              size="sm"
              onPress={() =>
                router.push({
                  pathname: '/opponent/[workoutId]',
                  params: { workoutId: w.id, variant: partialKey, scaling, swaps: JSON.stringify(activeSwaps), ...(params.program ? { program: params.program, key: params.key } : {}) },
                })
              }
            />
          ) : null}
        </View>
      ) : null}
      <Button title={!fight ? `Start ${w.name}` : race ? `Rematch: beat ${formatScore(race)}` : `Fight ${w.name}`} icon={race ? 'bolt' : 'play'} size="lg" loading={starting} onPress={() => void start()} />
      {results.length === 0 && fight ? <Text style={styles.hint}>{targets ? `First time: you race the ${goal} pace.` : 'Your first time becomes the one to beat.'}</Text> : null}
    </View>
  );

  return (
    <Screen
      footer={
        isWide ? undefined : (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.footerInner}>{actions}</View>
          </View>
        )
      }
    >
      <ScreenHeader
        title=""
        onBack={leave}
        right={
          fromCoach ? (
            w.archived ? undefined : <Button title="Remove" icon="trash" variant="ghost" size="sm" onPress={() => void onRemove()} />
          ) : w.source === 'custom' ? (
            <View style={styles.row}>
              <Button title="Edit" icon="edit" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/builder', params: { id: w.id } })} />
              <Button title="Delete" icon="trash" variant="ghost" size="sm" onPress={onArchive} />
            </View>
          ) : undefined
        }
      />
      {isWide ? (
        <View style={styles.columns}>
          <View style={styles.main}>
            {headerBlock}
            {workoutBlock}
          </View>
          <View style={styles.side}>
            {sizeBlock}
            {warmFirst ? warmupRow : null}
            {actions}
            {corner}
            {medalBlock}
            {about}
            {muscleBlock}
            {stats}
            {easierBlock}
            {warmFirst ? null : warmupRow}
          </View>
        </View>
      ) : (
        <View style={styles.main}>
          {headerBlock}
          {sizeBlock}
          {warmFirst ? warmupRow : null}
          {workoutBlock}
          {easierBlock}
          {corner}
          {medalBlock}
          {about}
          {warmFirst ? null : warmupRow}
          {muscleBlock}
          {stats}
        </View>
      )}
    </Screen>
  );
}

function Notes({ items, color }: { items: readonly string[]; color: string }) {
  const styles = useStyles();
  return items.map((n, i) => (
    <View key={i} style={styles.noteRow}>
      <View style={[styles.noteDot, { backgroundColor: color }]} />
      <Text style={styles.note}>{n}</Text>
    </View>
  ));
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  sectionHead: { marginTop: spacing.sm },
  row: { flexDirection: 'row', gap: 4 },
  main: { flex: 1, gap: spacing.md },
  arena: { alignItems: 'center', borderRadius: radius.xl + 6, borderWidth: 1, overflow: 'hidden', paddingTop: spacing.md + 2, paddingBottom: spacing.md + 2, paddingHorizontal: spacing.md, ...elevation(1) },
  name: { ...typography.display, fontSize: 44, lineHeight: 48, color: colors.text, textAlign: 'center' },
  species: { ...typography.callout, color: colors.textSecondary, textAlign: 'center', marginTop: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: spacing.sm + 4 },
  about: { gap: spacing.md },
  dare: { backgroundColor: colors.surface },
  medalCard: { alignItems: 'center', gap: spacing.sm },
  medalNote: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
  muscles: { flexDirection: 'row', alignItems: 'center', gap: spacing.md + 4 },
  muscleList: { flex: 1, gap: spacing.sm + 4 },
  muscle: { gap: 5 },
  muscleName: { ...typography.callout, color: colors.text },
  sizeMedal: { position: 'absolute', top: -5, right: -3 },
  description: { ...typography.body, color: colors.textSecondary, maxWidth: 620 },
  tip: { flexDirection: 'row', gap: spacing.sm + 4, alignItems: 'flex-start' },
  tipIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tipTitle: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text },
  tipText: { ...typography.callout, color: colors.textSecondary, marginTop: 2 },
  sizes: { flexDirection: 'row', gap: spacing.sm },
  size: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.md + 2, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  sizeLabel: { fontFamily: fonts.display, fontSize: 17, lineHeight: 21, color: colors.textSecondary },
  sizeMinutes: { ...typography.caption, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  fit: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, marginBottom: spacing.sm + 4 },
  fitText: { ...typography.callout, color: colors.textSecondary, flex: 1 },
  warmup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  warmupTitle: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text },
  notes: { marginTop: spacing.md, gap: spacing.sm, maxWidth: 620 },
  coach: { gap: spacing.sm, maxWidth: 620 },
  coachDay: { ...typography.callout, color: colors.textSecondary, marginTop: -4 },
  noteRow: { flexDirection: 'row', gap: spacing.sm + 2 },
  noteDot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  note: { ...typography.callout, color: colors.textSecondary, flex: 1 },
  statsCard: { gap: spacing.md + 4 },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  statsNote: { ...typography.caption, color: colors.textMuted },
  actions: { gap: spacing.sm + 2 },
  rivals: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  rivalLabel: { ...typography.caption, color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingBottom: spacing.sm },
  swapList: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  swapHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 14, paddingHorizontal: spacing.md },
  swapRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.border },
  swapHover: { backgroundColor: colors.surfaceRaised },
  swapName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text },
  swapSub: { ...typography.caption, color: colors.textMuted },
  columns: { flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' },
  side: { width: 380, gap: spacing.md },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background, paddingHorizontal: spacing.md + 4, paddingTop: spacing.sm + 4 },
  footerInner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
}));
