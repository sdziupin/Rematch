import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { arenaTint, FocusLines } from '../../src/components/Arena';
import { Button } from '../../src/components/Button';
import { BodyMap, ChartHeader, Heatmap, WeeklyBars } from '../../src/components/charts';
import { showToast } from '../../src/components/Dialogs';
import { HeroFigure } from '../../src/components/ExerciseAnimation';
import { HealthCard } from '../../src/components/HealthCard';
import { Icon } from '../../src/components/Icon';
import { MedalMark } from '../../src/components/Medal';
import { MonsterTile } from '../../src/components/Monster';
import { RecapCard } from '../../src/components/RecapCard';
import { MedalCount, StickerCell } from '../../src/components/Rewards';
import { Text, useGrowth } from '../../src/components/Text';
import { Wardrobe } from '../../src/components/Wardrobe';
import { Card, ChipRow, EmptyState, Grid, ListScreen, Pill, ProgressBar, Screen, ScreenHeader, Segmented, Stat, type ListSection } from '../../src/components/ui';
import { STICKERS, type Sticker } from '../../src/content/stickers';
import { MUSCLE_LABELS, type MuscleId } from '../../src/content/types';
import { listWorkouts } from '../../src/db/repository';
import type { WorkoutRow } from '../../src/db/schema';
import { battleStyle, finalMood } from '../../src/domain/battle';
import { byMonth, dayInMonth, filterHistory, HISTORY_FILTER_LABEL, HISTORY_FILTERS, type HistoryFilter } from '../../src/domain/history';
import type { Medal } from '../../src/domain/medals';
import { monstersBeaten, rankFor, RANKS } from '../../src/domain/ranks';
import { monthOf, recapOf, seasonRecap } from '../../src/domain/recap';
import { SCALING_LABELS } from '../../src/domain/scaling';
import type { PartialKey, ScalingCategory } from '../../src/domain/types';
import { compareScores } from '../../src/domain/rematch';
import { formatGap, formatMinutes, formatRepDelta, formatScore, plural, relativeDay } from '../../src/domain/utils';
import { useLayout } from '../../src/hooks/useLayout';
import { useLoadFailed } from '../../src/hooks/useLoadFailed';
import {
  allowHealthReads,
  getCachedHealthSnapshot,
  HEALTH_PROVIDER,
  healthReadState,
  openHealthApp,
  refreshHealthSnapshot,
  type HealthReadState,
  type HealthSnapshot,
} from '../../src/services/healthService';
import { daresDone, getMedals, getStickers, settleRewards, type EarnedSticker, type MedalCase } from '../../src/services/rewardService';
import { getBeaten, listHistory, toScore, type Beaten, type HistoryItem } from '../../src/services/sessionService';
import { getBenchmarkProgress, getTrainingStats, type BenchmarkProgress, type TrainingStats } from '../../src/services/statsService';
import { useSettings } from '../../src/store/settingsStore';
import { colors, fonts, makeStyles, radius, spacing, typography, withAlpha } from '../../src/theme';

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced', 'elite'];
const VARIANT_LABEL: Record<string, string> = { full: 'Full', three_quarter: '¾', half: '½', quarter: '¼' };

const VIEWS = ['overview', 'monsters', 'rewards', 'benchmarks', 'history'] as const;
type ViewKey = (typeof VIEWS)[number];
const VIEW_LABEL: Record<ViewKey, string> = { overview: 'Overview', monsters: 'Monsters', rewards: 'Rewards', benchmarks: 'Bests', history: 'History' };
const isView = (v: string | undefined): v is ViewKey => (VIEWS as readonly string[]).includes(v ?? '');

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function ProgressScreen() {
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { isWide, columns, contentWidth, gutter } = useLayout();
  const revision = useSettings((s) => s.revision);
  const weeklyGoal = useSettings((s) => s.weeklyGoal);
  const weekStartsOn = useSettings((s) => s.weekStartsOn);
  const [view, setView] = useState<ViewKey>(isView(params.tab) ? params.tab : 'overview');
  const [workouts, setWorkouts] = useState<WorkoutRow[]>([]);
  const [beaten, setBeaten] = useState<Map<string, Beaten>>(new Map());
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkProgress[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [filter, setFilter] = useState<HistoryFilter>('monsters');
  const [loot, setLoot] = useState<Loot | null>(null);
  const failed = useLoadFailed(!stats);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [s, b, h, w, won] = await Promise.all([getTrainingStats({ weeklyGoal, weekStartsOn }), getBenchmarkProgress(), listHistory(), listWorkouts(), getBeaten()]);
        setStats(s);
        setBenchmarks(b);
        setHistory(h);
        setWorkouts(w);
        setBeaten(won);
        // What is known at once, then again in case something was still waiting to be handed out.
        setLoot(await readLoot());
        await settleRewards();
        setLoot(await readLoot());
      })().catch(failed);
    }, [revision, weeklyGoal, weekStartsOn, failed]),
  );
  const [health, setHealth] = useState<HealthView | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);

  /** What is known at once, then what the health store says now. */
  const loadHealth = useCallback(async (alive: () => boolean = () => true) => {
    const state = await healthReadState();
    const cached = state === 'ready' ? await getCachedHealthSnapshot() : null;
    if (!alive()) return;
    setHealth({ state, snapshot: cached, now: Date.now() });
    if (state !== 'ready') return;
    setHealthBusy(true);
    try {
      const snapshot = await refreshHealthSnapshot();
      if (alive()) setHealth({ state, snapshot: snapshot ?? cached, now: Date.now() });
    } finally {
      setHealthBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      const load = () => void loadHealth(() => focused).catch((error) => console.warn('[rematch] Health failed to load', error));
      load();
      // Access is often given in the health app, with this screen still open behind it.
      const sub = AppState.addEventListener('change', (next) => {
        if (next === 'active') load();
      });
      return () => {
        focused = false;
        sub.remove();
      };
      // A new day bumps the revision, and today's numbers start over.
    }, [loadHealth, revision]),
  );

  const onAllowHealth = async () => {
    setHealthBusy(true);
    try {
      if (!(await allowHealthReads())) showToast(`${HEALTH_PROVIDER ?? 'Health'} is not available right now.`, { tone: 'error' });
      await loadHealth();
    } catch (error) {
      console.warn('[rematch] Health failed to load', error);
    } finally {
      setHealthBusy(false);
    }
  };

  useEffect(() => {
    if (isView(params.tab)) setView(params.tab);
  }, [params.tab]);

  const onView = (next: ViewKey) => {
    setView(next);
    // Keeps the link honest: the rank on Today opens the collection a second time too.
    router.setParams({ tab: next });
  };

  /** The collection: the beaten first, the latest on top, then everyone still out there by level. */
  const shelf = useMemo((): ListSection<WorkoutRow>[] => {
    const helps = (w: WorkoutRow) => w.kind === 'warmup' || w.kind === 'cooldown';
    const monsters = workouts.filter((w) => !helps(w));
    const down = monsters.filter((w) => beaten.has(w.id)).sort((a, b) => beaten.get(b.id)!.lastAt - beaten.get(a.id)!.lastAt);
    const up = monsters.filter((w) => !beaten.has(w.id)).sort((a, b) => LEVEL_ORDER.indexOf(a.difficulty) - LEVEL_ORDER.indexOf(b.difficulty) || a.name.localeCompare(b.name));
    return [
      { key: 'down', title: `Beaten · ${down.length}`, line: down.length === 0 ? 'Nobody yet. They are getting comfortable.' : undefined, data: down },
      { key: 'up', title: `Still out there · ${up.length}`, line: up.length === 0 ? 'Nobody. You did it. Now what?' : 'Outlines only. Beat one to see its face.', data: up },
      { key: 'help', title: 'Little helpers', line: 'Warm-ups and cool-downs. On your side, mostly.', data: workouts.filter(helps) },
    ];
  }, [workouts, beaten]);

  /** The album: what is in it, the latest first, then the empty places. */
  const album = useMemo((): ListSection<Sticker>[] => {
    if (!loot) return [];
    const got = loot.stickers;
    const at = (s: Sticker) => got.get(s.id)?.at ?? 0;
    const data = [...STICKERS].sort((a, b) => at(b) - at(a));
    return [{ key: 'stickers', title: `Stickers · ${got.size} of ${STICKERS.length}`, line: got.size ? undefined : 'Not for what you beat, but for how.', data }];
  }, [loot]);

  const months = useMemo(() => byMonth(filterHistory(history, filter)), [history, filter]);
  /** What there is to look back on: this month, or what the season asks for when somebody fell in it. */
  const lookBack = useMemo(() => {
    const now = Date.now();
    const period = monthOf(now);
    return seasonRecap(history, now) ?? { period, recap: recapOf(history, period) };
  }, [history]);

  if (!stats) return <Screen>{null}</Screen>;

  const empty = stats.totalSessions === 0;

  const healthCard = health && health.state !== 'unsupported' && (
    <HealthCard
      state={health.state}
      snapshot={health.snapshot}
      provider={HEALTH_PROVIDER ?? 'Health'}
      weekStartsOn={weekStartsOn}
      now={health.now}
      busy={healthBusy}
      onTurnOn={() => router.navigate('/profile')}
      onAllow={() => void onAllowHealth()}
      onOpenHealth={() => void openHealthApp()}
    />
  );

  const overview = (
    <View style={styles.stack}>
      <Card style={[styles.totals, !isWide && styles.totalsWrap]}>
        <Total label="Sessions" value={String(stats.totalSessions)} half={!isWide} />
        <Total label="Active time" value={formatMinutes(stats.totalActiveMs)} half={!isWide} />
        <Total label="Personal bests" value={String(stats.pbCount)} color={colors.pb} half={!isWide} />
        <Total label="Week streak" value={String(stats.weekStreak)} half={!isWide} />
      </Card>
      <RecapCard {...lookBack} />
      <Grid columns={isWide ? 2 : 1}>
        <Card style={styles.chartCard}>
          <WeeklyBars title="Sessions per week" weeks={stats.weekly} goal={weeklyGoal} />
        </Card>
        <Card style={styles.chartCard}>
          <Heatmap title="Last 18 weeks" note={stats.dayStreak > 1 ? `${stats.dayStreak} days in a row` : stats.dayStreak === 1 ? 'A streak starts with one' : 'Train today to start a streak'} columns={stats.heatmap} />
        </Card>
      </Grid>
      {healthCard}
      <Card style={styles.chartCard}>
        <ChartHeader title="Muscles worked" note="Last 30 days" />
        <View style={styles.bodyRow}>
          <BodyMap load={stats.muscleLoad} height={isWide ? 240 : 200} />
          <View style={[styles.flex, { minWidth: 180 }]}>
            {Object.entries(stats.muscleLoad)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 6)
              .map(([m, v]) => (
                <View key={m} style={styles.loadRow}>
                  <Text style={styles.loadLabel} maxFontSizeMultiplier={1.2}>
                    {MUSCLE_LABELS[m as MuscleId] ?? m.replace(/_/g, ' ')}
                  </Text>
                  <ProgressBar progress={v} style={styles.flex} />
                </View>
              ))}
            {Object.keys(stats.muscleLoad).length === 0 && <Text style={styles.caption}>Finish a workout to light up the map.</Text>}
          </View>
        </View>
      </Card>
    </View>
  );

  const benchmarkList =
    benchmarks.length === 0 ? (
      <EmptyState icon="trophy" title="No bests yet" body="Finish a workout to set your first mark. Every attempt after it is a rematch." />
    ) : (
      <Grid columns={Math.min(columns, 2)}>
        {benchmarks.map((b) => {
          // Timed sets from before the app asked how many: there is nothing to compare until somebody counts them.
          const counted = (r: BenchmarkProgress['first']) => b.scoreType !== 'reps' || (r.scoreReps ?? 0) > 0;
          const comparable = b.attempts > 1 && counted(b.first) && counted(b.latest);
          const improved = comparable ? compareScores(toScore(b.latest), toScore(b.first)) : 0;
          const delta =
            b.scoreType === 'reps' ? formatRepDelta((b.latest.scoreReps ?? 0) - (b.first.scoreReps ?? 0)) : formatGap(b.latest.completionMs, b.first.completionMs);
          const medal = loot?.medals.get(b.workout.id)?.sizes[(b.first.workoutVariantId.split('-').pop() ?? 'full') as PartialKey];
          return (
            <Card
              key={`${b.workout.id}-${b.first.workoutVariantId}-${b.first.scalingCategory}`}
              onPress={() => (counted(b.latest) ? router.push(`/workout/${b.workout.id}`) : router.push({ pathname: '/workout/result', params: { sessionId: b.latest.sessionId } }))}
              style={styles.bench}
            >
              <View style={styles.benchTop}>
                <MonsterTile workoutId={b.workout.id} color={b.workout.identityColor} size={44} />
                <View style={styles.flex}>
                  <View style={styles.benchTitle}>
                    <Text style={styles.benchName}>{b.workout.name}</Text>
                    {medal ? <MedalMark medal={medal} size={20} /> : null}
                  </View>
                  <Text style={styles.caption}>
                    {plural(b.attempts, 'attempt')} · {VARIANT_LABEL[b.first.workoutVariantId.split('-').pop() ?? ''] ?? 'Full'} · {SCALING_LABELS[b.first.scalingCategory as ScalingCategory] ?? b.first.scalingCategory}
                  </Text>
                </View>
                {comparable && <Pill label={delta} color={improved > 0 ? colors.ahead : improved < 0 ? colors.behind : undefined} />}
              </View>
              <View style={styles.benchStats}>
                <Stat label="First" value={formatScore(b.first)} small style={styles.flex} />
                <Stat label="Latest" value={formatScore(b.latest)} small style={styles.flex} />
                <Stat label="Best" value={b.best ? formatScore(b.best) : '—'} color={colors.pb} small style={styles.flex} />
              </View>
              {counted(b.latest) ? null : <Text style={styles.caption}>Nobody counted the reps. The result lets you do it now.</Text>}
            </Card>
          );
        })}
      </Grid>
    );

  const header = (
    <View>
      <ScreenHeader title="Progress" subtitle={empty ? undefined : `${plural(stats.totalSessions, 'session')} logged. Every one of them is a past you to beat.`} />
      <Segmented options={VIEWS.map((v) => ({ key: v, label: VIEW_LABEL[v] }))} value={view} onChange={onView} scroll={!isWide} />
    </View>
  );

  if (view === 'monsters') {
    const across = isWide ? 8 : 4;
    const gap = 10;
    const tile = Math.floor((contentWidth - gutter * 2 - gap * (across - 1)) / across);
    return (
      <ListScreen
        header={
          <View>
            {header}
            <RankCard beaten={monstersBeaten(beaten.keys(), (id) => workouts.find((w) => w.id === id)?.kind)} />
          </View>
        }
        sections={shelf}
        columns={across}
        gap={gap}
        keyOf={(w) => w.id}
        renderItem={(w) => <Trophy workout={w} wins={beaten.get(w.id)?.wins ?? 0} medal={loot?.medals.get(w.id)?.best} size={tile} onPress={() => router.push(`/workout/${w.id}`)} />}
      />
    );
  }

  if (view === 'rewards') {
    return (
      <ListScreen
        header={
          <View>
            {header}
            {/* Nothing until it is known: a hat on the hero's head must not look locked, even for a blink. */}
            {loot ? (
              <>
                <Wardrobe dares={loot.dares} />
                <MedalCount medals={loot.medals.values()} />
              </>
            ) : null}
          </View>
        }
        sections={album}
        columns={isWide ? 6 : 3}
        gap={10}
        keyOf={(s) => s.id}
        renderItem={(s) => {
          const got = loot?.stickers.get(s.id);
          return <StickerCell sticker={s} when={got ? relativeDay(got.at) : null} />;
        }}
      />
    );
  }

  if (view === 'history' && !empty) {
    return (
      <ListScreen
        header={
          <View>
            {header}
            <View style={styles.filters}>
              <ChipRow label="Show" options={HISTORY_FILTERS} value={filter} onChange={setFilter} format={(f) => `${HISTORY_FILTER_LABEL[f]} · ${filterHistory(history, f).length}`} scroll={!isWide} />
            </View>
            {months.length === 0 ? <EmptyState icon="list" {...NOTHING_HERE[filter]} /> : null}
          </View>
        }
        sections={months.map((m) => ({ ...m, right: <Button title="Recap" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/recap', params: { of: m.key } })} accessibilityLabel={`Recap of ${m.title}`} /> }))}
        gap={0}
        keyOf={(h) => h.result.id}
        renderItem={(h, ends) => <HistoryRow item={h} {...ends} onPress={() => router.push({ pathname: '/workout/result', params: { sessionId: h.result.sessionId } })} />}
      />
    );
  }

  return (
    <Screen>
      {header}
      <View style={{ marginTop: spacing.lg }}>
        {empty ? (
          <View style={styles.stack}>
            <EmptyState
              icon="progress"
              title="Your progress lives here"
              body="Streaks, weekly goals, a training calendar, the muscles you’ve worked and how every workout is trending."
              action={<Button title="Start a workout" icon="play" onPress={() => router.push('/today')} />}
            />
            {view === 'overview' && healthCard}
          </View>
        ) : view === 'overview' ? (
          overview
        ) : (
          benchmarkList
        )}
      </View>
    </Screen>
  );
}

interface HealthView {
  state: HealthReadState;
  snapshot: HealthSnapshot | null;
  now: number;
}

interface Loot {
  medals: Map<string, MedalCase>;
  stickers: Map<string, EarnedSticker>;
  dares: number;
}

async function readLoot(): Promise<Loot> {
  const [medals, stickers, dares] = await Promise.all([getMedals(), getStickers(), daresDone()]);
  return { medals, stickers, dares: dares.count };
}

/** Who you are to the neighbourhood, and what it takes to be somebody else. */
function RankCard({ beaten }: { beaten: number }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const { rank, next, toNext, progress } = rankFor(beaten);
  return (
    <View style={[styles.rank, { backgroundColor: arenaTint(colors.pb, 0.08) }]}>
      <FocusLines color={colors.pb} x={16} inner={20} opacity={colors.scheme === 'light' ? 0.16 : 0.08} />
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`Your rank: ${rank.title}. ${plural(beaten, 'monster')} beaten.${next ? ` ${toNext} more for ${next.title}.` : ''}`}
        accessibilityHint="Shows every rank"
        style={styles.rankTop}
      >
        <HeroFigure act={beaten > 0 ? 'cheer' : 'idle'} size={112} style={styles.rankHero} />
        <View style={styles.rankText}>
          <Text style={styles.rankTitle}>{rank.title}</Text>
          <Text style={styles.rankLine}>{rank.line}</Text>
          <ProgressBar progress={progress} color={colors.pb} height={6} style={styles.rankBar} />
          <Text style={styles.caption}>{next ? `${beaten} of ${next.from} for ${next.title}` : `${plural(beaten, 'monster')}. There is no rank above this one.`}</Text>
        </View>
      </Pressable>
      {open ? (
        <View style={styles.ranks}>
          {RANKS.map((r) => {
            const got = beaten >= r.from;
            return (
              <View key={r.title} style={styles.rankRow} accessible accessibilityLabel={`${r.title}, from ${plural(r.from, 'monster')}${got ? ', reached' : ''}`}>
                <Icon name={got ? 'check' : 'trophy'} size={14} color={got ? colors.pb : colors.textMuted} strokeWidth={got ? 3 : 2} />
                <Text style={[styles.rankName, !got && { color: colors.textMuted }, r === rank && { color: colors.pb }]}>{r.title}</Text>
                <Text style={styles.caption}>{r.from}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** A monster on the shelf: knocked out once it has been beaten, an outline until then. */
function Trophy({ workout: w, wins, medal, size, onPress }: { workout: WorkoutRow; wins: number; medal?: Medal; size: number; onPress: () => void }) {
  const styles = useStyles();
  const outline = colors.scheme === 'light' ? '#B4B6C0' : '#50515E';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${w.name}, ${wins ? `beaten ${plural(wins, 'time')}${medal ? `, ${medal} medal` : ''}` : 'not beaten yet'}`} style={(st) => [styles.trophy, st.pressed && styles.pressed]}>
      <MonsterTile workoutId={w.id} color={w.identityColor} size={size} mood={wins ? finalMood(battleStyle(w.kind), true) : 'idle'} silhouette={wins ? undefined : outline} style={wins ? undefined : styles.unknown} />
      {wins > 1 ? (
        <View style={styles.wins}>
          <Text style={styles.winsText} maxFontSizeMultiplier={1.2}>
            ×{wins}
          </Text>
        </View>
      ) : null}
      {medal ? <MedalMark medal={medal} size={24} style={styles.trophyMedal} /> : null}
      <Text style={[styles.trophyName, { fontSize: Math.min(11.5, (size + 8) / (w.name.length * 0.76)) }, !wins && { color: colors.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {w.name}
      </Text>
    </Pressable>
  );
}

const NOTHING_HERE: Record<HistoryFilter, { title: string; body: string }> = {
  monsters: { title: 'No monsters yet', body: 'You are warmed up. Go and pick a fight.' },
  bests: { title: 'No bests yet', body: 'The first finish of any fight is one. The easiest record you will ever set.' },
  helpers: { title: 'No helpers yet', body: 'Warm-ups and cool-downs end up here.' },
  all: { title: 'No sessions yet', body: 'The first one is the hardest to start.' },
};

/** One session. The rows of a month share one card. */
function HistoryRow({ item: { result, workout, isPb }, first, last, onPress }: { item: HistoryItem; first: boolean; last: boolean; onPress: () => void }) {
  const styles = useStyles();
  const state = result.isAbandoned ? 'Unfinished' : result.timeCapped ? 'Capped' : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={(st) => [styles.historyRow, first && styles.historyFirst, last && styles.historyLast, ((st as { hovered?: boolean }).hovered || st.pressed) && styles.historyHover]}
    >
      <MonsterTile workoutId={result.workoutId} color={workout?.identityColor ?? colors.accent} size={42} mood={finalMood(battleStyle(workout?.kind), !result.isAbandoned && !result.timeCapped)} />
      <View style={styles.flex}>
        <View style={styles.historyTop}>
          <Text style={styles.historyName} numberOfLines={1} maxFontSizeMultiplier={1.5}>
            {workout?.name ?? 'Workout'}
          </Text>
          {isPb ? <Pill label="PB" color={colors.pb} style={styles.historyPb} /> : null}
        </View>
        <Text style={styles.caption} numberOfLines={2}>
          {[dayInMonth(result.createdAt), SCALING_LABELS[result.scalingCategory as ScalingCategory] ?? result.scalingCategory, state].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Text style={[styles.historyScore, result.isAbandoned && { color: colors.textMuted }]}>{formatScore(result)}</Text>
    </Pressable>
  );
}

function Total({ label, value, color, half }: { label: string; value: string; color?: string; half?: boolean }) {
  const styles = useStyles();
  const { width } = useLayout();
  const grown = Math.max(1, useGrowth(30));
  // Half a phone has room for "14 h 9 min" at full size, not for "214 h 39 min".
  const size = half ? Math.min(30, (width / 2 - 44) / (value.length * 0.5 * grown)) : 30;
  return (
    <View style={[styles.total, half && styles.totalHalf]}>
      <Text style={styles.totalLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
      <Text style={[styles.totalValue, { fontSize: size }, color ? { color } : null]} numberOfLines={1} maxFontSizeMultiplier={grown}>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  pressed: { opacity: 0.7 },
  rank: { marginTop: spacing.lg, borderRadius: radius.xl + 4, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', paddingRight: spacing.md + 2 },
  rankTop: { flexDirection: 'row', alignItems: 'center' },
  // Room for a hat that is taller than the frame.
  rankHero: { marginLeft: -2, marginRight: 2, marginTop: 14, marginBottom: 6 },
  rankText: { flex: 1, paddingVertical: spacing.md },
  rankTitle: { ...typography.heading, color: colors.text },
  rankLine: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  rankBar: { marginTop: spacing.sm + 2, marginBottom: 6, backgroundColor: withAlpha(colors.text, 0.12) },
  ranks: { paddingLeft: spacing.md + 2, paddingBottom: spacing.md, gap: 9 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flex: 1 },
  trophy: { alignItems: 'center', gap: 4 },
  unknown: { opacity: 0.85 },
  trophyName: { ...typography.caption, fontSize: 11.5, lineHeight: 15, fontFamily: fonts.semibold, color: colors.text, textAlign: 'center', alignSelf: 'stretch', marginHorizontal: -4 },
  trophyMedal: { position: 'absolute', left: -5, top: -6 },
  wins: { position: 'absolute', right: -3, top: -3, minWidth: 24, minHeight: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.background, backgroundColor: colors.pb, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  winsText: { fontFamily: fonts.display, fontSize: 11, lineHeight: 13, color: colors.background },
  flex: { flex: 1 },
  stack: { gap: spacing.sm + 4 },
  caption: { ...typography.caption, color: colors.textMuted },
  totals: { flexDirection: 'row', paddingVertical: spacing.lg - 4 },
  totalsWrap: { flexWrap: 'wrap', rowGap: spacing.lg },
  total: { flex: 1, gap: 6, paddingHorizontal: 4 },
  totalHalf: { flexBasis: '45%', flexGrow: 1, flexShrink: 0 },
  totalLabel: { ...typography.overline, color: colors.textMuted },
  totalValue: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  chartCard: { gap: spacing.md + 4, padding: spacing.lg - 4, flexGrow: 1 },
  bodyRow: { flexDirection: 'row', gap: spacing.xl, alignItems: 'center', flexWrap: 'wrap' },
  loadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, marginBottom: 12 },
  loadLabel: { ...typography.caption, color: colors.textSecondary, width: 96 },
  bench: { gap: spacing.md + 4 },
  benchTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  benchTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  benchName: { ...typography.subheading, fontFamily: fonts.display, letterSpacing: 0.2, color: colors.text },
  benchStats: { flexDirection: 'row', paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  filters: { marginTop: spacing.lg },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 12, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderTopWidth: 0, borderColor: colors.border },
  historyFirst: { borderTopWidth: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  historyLast: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  historyHover: { backgroundColor: colors.surfaceRaised },
  historyTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  historyName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flexShrink: 1 },
  historyPb: { alignSelf: 'center', paddingVertical: 0 },
  historyScore: { ...typography.figure, color: colors.text, minWidth: 56, textAlign: 'right' },
}));
