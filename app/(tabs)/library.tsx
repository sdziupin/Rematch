import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { Icon } from '../../src/components/Icon';
import { medalGap } from '../../src/components/Rewards';
import { Poster, Shelf } from '../../src/components/Shelf';
import { Text } from '../../src/components/Text';
import { MonsterLineup, WorkoutTile } from '../../src/components/WorkoutCard';
import { Card, Chip, ChipRow, EmptyState, FilterButton, FilterGroup, Grid, ListScreen, Pill, ScreenHeader, SearchField, Segmented, type ListSection } from '../../src/components/ui';
import { monsterCard } from '../../src/content/monsters';
import { insideOf } from '../../src/content/moves';
import { WORKOUT_SEEDS } from '../../src/content/seed';
import { limitedShare } from '../../src/domain/body';
import { isCoachWorkoutId } from '../../src/domain/coach';
import { STORIES } from '../../src/content/stories';
import type { ProgramSeed, WorkoutCollection } from '../../src/content/types';
import { getProfile, listWorkouts, parseJsonArray, profileEquipment } from '../../src/db/repository';
import type { WorkoutRow } from '../../src/db/schema';
import type { WorkoutStructure } from '../../src/domain/types';
import { searchable } from '../../src/domain/utils';
import { formatLabel } from '../../src/engine/workoutEngine';
import { useLayout } from '../../src/hooks/useLayout';
import { useLoadFailed } from '../../src/hooks/useLoadFailed';
import { listCoachWorkouts } from '../../src/services/coachService';
import { getActiveEnrollment, listPrograms } from '../../src/services/programService';
import { difficultyLabel } from '../../src/services/recommendationService';
import { getGrudges, getMedals, type Grudge, type MedalCase } from '../../src/services/rewardService';
import { getBeaten, getWorkoutStatsMap, type Beaten } from '../../src/services/sessionService';
import { useSettings } from '../../src/store/settingsStore';
import { colors, makeStyles, radius, spacing, typography } from '../../src/theme';

const TABS = ['benchmarks', 'standing', 'neck', 'combat', 'prep', 'programs', 'coach', 'mine'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { benchmarks: 'All', standing: 'On your feet', neck: 'Neck', combat: 'Combat', prep: 'Mobility', programs: 'Programs', coach: 'Coach', mine: 'Mine' };

const collectionIds = (collection: WorkoutCollection) => WORKOUT_SEEDS.filter((w) => w.collection === collection).map((w) => w.id);
/** Tabs that show one themed collection with its own warm-ups and cool-downs. */
const COLLECTIONS: Record<WorkoutCollection, { ids: string[]; intro: string; /** A path to climb: listed in its written order. */ path?: boolean }> = {
  standing: {
    ids: collectionIds('standing'),
    intro: 'A chair, a wall and you. Nobody lies down, nobody jumps, and grumpy knees get the evening off. One monster for every kind of day, plus a warm-up and a cool-down.',
  },
  neck: {
    ids: collectionIds('neck'),
    intro: 'Strength, posture and mobility that keep load off the neck. Move in an easy range, and stop if anything feels sharp, numb or tingling.',
  },
  combat: {
    path: true,
    ids: collectionIds('combat'),
    intro: 'Strength built from fight moves: horse stances, knuckle push-ups, uppercut squats and kicks. Start at DOJO and climb to KAIJU. Punches and sit-ups do load the neck, so on a sore day pick the Neck tab instead.',
  },
};

/** How a list is cut into sections: by level for the big one, by what a workout is for in the others. */
const LEVELS = [
  { key: 'beginner', title: 'Beginner', line: 'Small monsters. They still bite.' },
  { key: 'intermediate', title: 'Intermediate', line: 'They have a gym membership.' },
  { key: 'advanced', title: 'Advanced', line: 'Bring water and a plan.' },
  { key: 'elite', title: 'Elite', line: 'Nobody asked you to do this.' },
] as const;
const KINDS = [
  { key: 'benchmark', title: 'Workouts', line: undefined },
  { key: 'flow', title: 'Slow flows', line: 'A whole easy session on its own.' },
  { key: 'warmup', title: 'Warm-ups', line: 'Wake them up first.' },
  { key: 'cooldown', title: 'Cool-downs', line: 'Then put them to sleep.' },
] as const;

const FORMATS = ['all', 'fixed_rounds', 'chipper', 'ladder', 'amrap', 'emom', 'intervals', 'tabata', 'death_by'] as const;
const DIFFICULTIES = ['all', 'beginner', 'intermediate', 'advanced', 'elite'] as const;
const DURATIONS = ['any', '≤10', '10–20', '20+'] as const;

const needsNothing = (w: WorkoutRow) => parseJsonArray(w.equipmentJson).every((e) => e === 'bodyweight' || e === 'mat');
const isCoach = (w: WorkoutRow) => isCoachWorkoutId(w.id);
/** Built here, by the athlete. */
const isMine = (w: WorkoutRow) => w.source === 'custom' && !isCoach(w);
const middle = (w: WorkoutRow) => (w.estimatedMinutesMin + w.estimatedMinutesMax) / 2;

/** One tap for the questions people actually ask. */
const QUICK = [
  { key: 'neck', label: 'Easy on the neck', fits: (w: WorkoutRow) => insideOf(w.id)?.loadsNeck === false },
  { key: 'short', label: 'Up to 10 min', fits: (w: WorkoutRow) => middle(w) <= 10 },
  { key: 'bare', label: 'No equipment', fits: needsNothing },
] as const;
type QuickKey = (typeof QUICK)[number]['key'] | 'new' | 'fits';

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function LibraryScreen() {
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { columns, isWide, gutter } = useLayout();
  const revision = useSettings((s) => s.revision);
  const neckFriendly = useSettings((s) => s.neckFriendly);
  const athlete = useSettings((s) => s.athlete);
  const limited = !!athlete && athlete.areas.length + athlete.needs.length > 0;
  const [chosenTab, setTab] = useState<Tab>((TABS as readonly string[]).includes(params.tab ?? '') ? (params.tab as Tab) : 'benchmarks');
  const [workouts, setWorkouts] = useState<WorkoutRow[]>([]);
  /** What the coach sent and nobody has opened yet. */
  const [unseen, setUnseen] = useState<Set<string>>(new Set());
  // The coach's tab exists only while there is something in it.
  const hasCoach = workouts.some(isCoach);
  const tab: Tab = chosenTab === 'coach' && !hasCoach && workouts.length > 0 ? 'benchmarks' : chosenTab;
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getWorkoutStatsMap>>>({});
  const [beaten, setBeaten] = useState<Map<string, Beaten>>(new Map());
  const [medals, setMedals] = useState<Map<string, MedalCase>>(new Map());
  const [grudges, setGrudges] = useState<Grudge[]>([]);
  const [owned, setOwned] = useState<string[]>(['bodyweight']);
  const [activeProgramId, setActiveProgramId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState<QuickKey[]>([]);
  const [format, setFormat] = useState<(typeof FORMATS)[number]>('all');
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('all');
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>('any');
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const failed = useLoadFailed(workouts.length === 0);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [rows, s, b, profile, enrollment, fromCoach] = await Promise.all([listWorkouts(), getWorkoutStatsMap(), getBeaten(), getProfile(), getActiveEnrollment(), listCoachWorkouts()]);
        setWorkouts(rows);
        setUnseen(new Set(fromCoach.filter((c) => !c.seen).map((c) => c.workoutId)));
        setStats(s);
        setBeaten(b);
        setOwned(profileEquipment(profile));
        setActiveProgramId(enrollment?.programId ?? null);
        const [won, due] = await Promise.all([getMedals(), getGrudges()]);
        setMedals(won);
        setGrudges(due);
      })().catch(failed);
    }, [revision, failed]),
  );

  React.useEffect(() => {
    if (params.tab && (TABS as readonly string[]).includes(params.tab)) setTab(params.tab as Tab);
  }, [params.tab]);

  /** Workouts that suit the athlete as they are. Elsewhere the moves get swapped. */
  const fitting = useMemo(() => new Set(limited ? WORKOUT_SEEDS.filter((w) => limitedShare(w.structure, athlete) === 0).map((w) => w.id) : []), [limited, athlete]);
  const collection = tab in COLLECTIONS ? COLLECTIONS[tab as WorkoutCollection] : null;
  const filtered = useMemo(() => {
    const q = searchable(query.trim());
    // Your own workouts and the coach's have no quick chips, so the ones picked elsewhere do not hide them.
    const chips: readonly QuickKey[] = tab === 'mine' || tab === 'coach' ? [] : quick;
    return workouts.filter((w) => {
      const kind = w.kind ?? 'benchmark';
      if (tab === 'benchmarks' && (kind !== 'benchmark' || w.source === 'custom')) return false;
      if (collection && !collection.ids.includes(w.id)) return false;
      if (tab === 'mine' && !isMine(w)) return false;
      if (tab === 'coach' && !isCoach(w)) return false;
      if (tab === 'prep' && kind === 'benchmark') return false;
      // Movements and monsters are searchable too: "wall sit", "walrus".
      if (q && !searchable(`${w.name} ${w.focus} ${w.description ?? ''} ${insideOf(w.id)?.moves ?? ''} ${monsterCard(w.id).species}`).includes(q)) return false;
      if (chips.includes('new') && beaten.has(w.id)) return false;
      if (chips.includes('fits') && !fitting.has(w.id)) return false;
      if (!QUICK.every((f) => !chips.includes(f.key) || f.fits(w))) return false;
      if (format !== 'all' && w.format !== format) return false;
      if (difficulty !== 'all' && w.difficulty !== difficulty) return false;
      if (duration === '≤10' && middle(w) > 10) return false;
      if (duration === '10–20' && (middle(w) < 10 || middle(w) > 20)) return false;
      if (duration === '20+' && middle(w) < 20) return false;
      return !onlyOwned || parseJsonArray(w.equipmentJson).every((e) => e === 'bodyweight' || e === 'mat' || owned.includes(e));
    });
  }, [workouts, beaten, tab, collection, query, quick, fitting, format, difficulty, duration, onlyOwned, owned]);

  const sections = useMemo((): ListSection<WorkoutRow>[] => {
    if (tab === 'programs') return [];
    const byLength = (a: WorkoutRow, b: WorkoutRow) => middle(a) - middle(b) || a.name.localeCompare(b.name);
    const byPath = (a: WorkoutRow, b: WorkoutRow) => collection!.ids.indexOf(a.id) - collection!.ids.indexOf(b.id);
    const cuts = tab === 'benchmarks' ? LEVELS.map((l) => ({ ...l, of: (w: WorkoutRow) => w.difficulty === l.key })) : KINDS.map((k) => ({ ...k, of: (w: WorkoutRow) => (w.kind ?? 'benchmark') === k.key }));
    return cuts
      .map((c) => ({ key: c.key, title: tab === 'mine' || tab === 'coach' ? undefined : c.title, line: c.line, data: filtered.filter(c.of).sort(collection?.path ? byPath : byLength) }))
      .filter((c) => c.data.length > 0);
  }, [filtered, tab, collection]);

  const markOf = (w: WorkoutRow) => (limited ? (fitting.has(w.id) && !quick.includes('fits') ? 'fits you' : null) : neckFriendly && !quick.includes('neck') && tab !== 'neck' && insideOf(w.id)?.loadsNeck === false ? 'neck-friendly' : null);
  const programs = listPrograms();
  const activeFilters = (format !== 'all' ? 1 : 0) + (difficulty !== 'all' ? 1 : 0) + (duration !== 'any' ? 1 : 0) + (onlyOwned ? 1 : 0);
  const clearFilters = () => {
    setFormat('all');
    setDifficulty('all');
    setDuration('any');
    setOnlyOwned(false);
  };
  const toggleQuick = (key: QuickKey) => setQuick((q) => (q.includes(key) ? q.filter((k) => k !== key) : [...q, key]));
  const beatenHere = filtered.filter((w) => beaten.has(w.id)).length;
  const noneBuilt = tab === 'mine' && !workouts.some(isMine);
  const onTab = (next: Tab) => {
    setTab(next);
    // Keeps the link honest: coming back to a tab by its link works a second time too.
    router.setParams({ tab: next });
  };

  // Picks for whoever is only looking around. They step aside as soon as somebody searches.
  const browsing = tab === 'benchmarks' && !query && quick.length === 0 && activeFilters === 0 && !showFilters;
  const byId = new Map(workouts.map((w) => [w.id, w]));
  const due = grudges.flatMap((g) => (byId.has(g.workoutId) ? [{ ...g, workout: byId.get(g.workoutId)! }] : []));
  const plots = Object.entries(STORIES).flatMap(([slug, story]) => (byId.has(`w-${slug}`) ? [{ story, workout: byId.get(`w-${slug}`)! }] : []));
  const shelves = browsing && (
    <>
      {due.length > 0 ? (
        <Shelf title="Due for a rematch" line="The closest medal first.">
          {due.map((g) => (
            <Poster key={g.workoutId} workout={g.workout} goal={g.medal} caption={`${medalGap(g.targets, g.missing, true)} to ${g.medal}`} onPress={() => router.push({ pathname: '/workout/[id]', params: { id: g.workoutId, variant: g.partial } })} />
          ))}
        </Shelf>
      ) : null}
      {plots.length > 0 ? (
        <Shelf title="With a plot" line="Missions and bosses. Every movement is a scene.">
          {plots.map(({ workout, story }) => (
            <Poster key={workout.id} workout={workout} medal={medals.get(workout.id)?.best} caption={story.kind === 'boss' ? `${story.phases?.length} phases` : `${story.scenes?.length} scenes`} onPress={() => router.push(`/workout/${workout.id}`)} />
          ))}
        </Shelf>
      ) : null}
    </>
  );

  const header = (
    <View>
      <ScreenHeader
        title="Workouts"
        subtitle="Every monster has a weak spot."
        right={isWide ? <Button title="Build your own" icon="plus" variant="secondary" size="sm" onPress={() => router.push('/builder')} /> : undefined}
      />
      {/* The browser does not report a tab that only moved aside, so a tab more or less measures the bar anew. */}
      <Segmented key={hasCoach ? 'coach' : 'plain'} options={TABS.filter((t) => t !== 'coach' || hasCoach).map((t) => ({ key: t, label: TAB_LABEL[t] }))} value={tab} onChange={onTab} scroll={!isWide} />

      {tab === 'programs' ? (
        <View style={styles.section}>
          <Grid columns={Math.min(columns, 2)}>
            {programs.map((p) => (
              <ProgramCard key={p.id} program={p} active={p.id === activeProgramId} onPress={() => router.push(`/program/${p.id}`)} />
            ))}
          </Grid>
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.searchRow}>
            <SearchField value={query} onChange={setQuery} label="Search workouts" />
            <FilterButton open={showFilters} count={activeFilters} onPress={() => setShowFilters((v) => !v)} />
          </View>
          {tab !== 'mine' && tab !== 'coach' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.quick, { paddingHorizontal: gutter }]} style={[styles.quickRow, { marginHorizontal: -gutter }]} keyboardShouldPersistTaps="handled">
              {limited ? <Chip label="Fits you as it is" selected={quick.includes('fits')} onPress={() => toggleQuick('fits')} /> : null}
              {QUICK.map((f) => (
                <Chip key={f.key} label={f.label} selected={quick.includes(f.key)} onPress={() => toggleQuick(f.key)} />
              ))}
              <Chip label="Not beaten yet" selected={quick.includes('new')} onPress={() => toggleQuick('new')} />
            </ScrollView>
          ) : null}
          {showFilters && (
            <View style={styles.filters}>
              {tab !== 'prep' && (
                <>
                  <FilterGroup label="Format">
                    <ChipRow label="Format" options={FORMATS} value={format} onChange={setFormat} format={(f) => (f === 'all' ? 'Any' : formatLabel(f as WorkoutStructure['format']))} />
                  </FilterGroup>
                  <FilterGroup label="Level">
                    <ChipRow label="Level" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} format={(d) => (d === 'all' ? 'Any' : difficultyLabel(d))} />
                  </FilterGroup>
                </>
              )}
              <FilterGroup label="Length">
                <ChipRow label="Length" options={DURATIONS} value={duration} onChange={setDuration} format={(d) => (d === 'any' ? 'Any' : `${d} min`)} />
              </FilterGroup>
              <View style={styles.filterFooter}>
                <Chip label="Only my equipment" icon="check" selected={onlyOwned} onPress={() => setOnlyOwned((v) => !v)} />
                {activeFilters > 0 && <Button title="Reset" variant="ghost" size="sm" onPress={clearFilters} />}
              </View>
            </View>
          )}
          {collection && <Text style={styles.intro}>{collection.intro}</Text>}
          {shelves}
          {filtered.length > 0 ? (
            <Text style={styles.count}>
              {filtered.length} workout{filtered.length === 1 ? '' : 's'}
              {beatenHere > 0 ? ` · ${beatenHere} beaten` : ''}
            </Text>
          ) : workouts.length === 0 ? null : noneBuilt ? (
            <EmptyState
              icon="edit"
              title="Build your own monster"
              body="Pick the moves, set the format, and race every attempt like any other."
              action={<Button title="Build your own" icon="plus" onPress={() => router.push('/builder')} />}
            />
          ) : (
            <EmptyState icon="search" title="They are all hiding" body="Nothing matches. Try fewer filters or another word." />
          )}
        </View>
      )}
    </View>
  );

  return (
    <ListScreen
      header={header}
      sections={sections}
      columns={columns}
      keyOf={(w) => w.id}
      renderItem={(w) => (
        <WorkoutTile
          workout={w}
          pb={stats[w.id]?.pb ?? null}
          beaten={beaten.has(w.id)}
          medal={medals.get(w.id)?.best}
          mark={markOf(w)}
          tag={isCoach(w) ? (unseen.has(w.id) ? 'New' : undefined) : w.source === 'custom' && tab !== 'mine' ? 'Mine' : undefined}
          onPress={() => router.push(`/workout/${w.id}`)}
        />
      )}
      footer={!isWide && tab !== 'programs' && tab !== 'coach' && !noneBuilt ? <Button title="Build your own" icon="plus" variant="secondary" onPress={() => router.push('/builder')} /> : null}
    />
  );
}

function ProgramCard({ program, active, onPress }: { program: ProgramSeed; active: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Card onPress={onPress} style={styles.programCard} accessibilityLabel={`${program.name}. ${program.tagline}`}>
      <View style={styles.programTop}>
        <MonsterLineup ids={program.sessions.map((s) => s.workoutId)} />
        {active ? <Pill label="Active" color={colors.accent} /> : <Pill label={difficultyLabel(program.level)} />}
      </View>
      <View style={styles.programBody}>
        <Text style={styles.programName}>{program.name}</Text>
        <Text style={styles.programTagline}>{program.tagline}</Text>
      </View>
      <View style={styles.programFooter}>
        <Text style={styles.programMeta}>
          {program.weeks} weeks · {program.daysPerWeek} sessions a week
        </Text>
        <Icon name="forward" size={16} color={colors.textMuted} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm + 4, marginTop: spacing.md + 4 },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  quickRow: { flexGrow: 0 },
  quick: { gap: 6 },
  filters: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.md },
  filterFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  intro: { ...typography.callout, color: colors.textSecondary, maxWidth: 620 },
  count: { ...typography.caption, color: colors.textMuted },
  programCard: { gap: spacing.md, padding: spacing.lg - 4 },
  programTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  programBody: { gap: 6 },
  programName: { ...typography.heading, color: colors.text, letterSpacing: 0 },
  programTagline: { ...typography.body, color: colors.textSecondary },
  programFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing.sm + 4, borderTopWidth: 1, borderTopColor: colors.border },
  programMeta: { ...typography.caption, color: colors.textMuted },
}));
