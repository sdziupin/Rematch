import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { arenaTint, Bubble, FocusLines } from '../src/components/Arena';
import { Button } from '../src/components/Button';
import { showToast } from '../src/components/Dialogs';
import { headroom, Monster } from '../src/components/Monster';
import { useReducedMotionSetting } from '../src/components/motion';
import { Text } from '../src/components/Text';
import { Pill, Screen, ScreenHeader, Segmented } from '../src/components/ui';
import { monsterCard } from '../src/content/monsters';
import { insideOf, movesOf } from '../src/content/moves';
import { WORKOUT_SEEDS } from '../src/content/seed';
import { getProfile, getWorkoutById, profileEquipment } from '../src/db/repository';
import type { WorkoutRow } from '../src/db/schema';
import { limitedShare, withSwaps } from '../src/domain/body';
import type { WorkoutStructure } from '../src/domain/types';
import { formatScore, minutesLabel } from '../src/domain/utils';
import { formatLabel } from '../src/engine/workoutEngine';
import { useLayout } from '../src/hooks/useLayout';
import { limitsFor } from '../src/services/athleteService';
import { haptic, playSound } from '../src/services/cues';
import { quickStart } from '../src/services/quickStart';
import { difficultyLabel, recommendWorkout } from '../src/services/recommendationService';
import { getRecentWorkoutIds, getWorkoutStatsMap, hadPainRecently } from '../src/services/sessionService';
import { useSettings } from '../src/store/settingsStore';
import { colors, elevation, makeStyles, radius, readable, spacing, typography, withAlpha } from '../src/theme';

const DURATIONS = [5, 10, 15, 20, 30] as const;
const SIZE = 196;
/** How many strangers rush past before somebody stops. */
const SPIN = 9;

export default function ChallengeScreen() {
  const styles = useStyles();
  const router = useRouter();
  const reduce = useReducedMotionSetting();
  const { width, bigText } = useLayout();
  const neckFriendly = useSettings((s) => s.neckFriendly);
  const athlete = useSettings((s) => s.athlete);
  const params = useLocalSearchParams<{ minutes?: string }>();
  const initial = (DURATIONS as readonly number[]).includes(Number(params.minutes)) ? (Number(params.minutes) as (typeof DURATIONS)[number]) : 15;
  const [minutes, setMinutes] = useState<(typeof DURATIONS)[number]>(initial);
  const [roll, setRoll] = useState(0);
  const [picked, setPicked] = useState<WorkoutRow | null>(null);
  /** Somebody rushing past while the reel spins. */
  const [passing, setPassing] = useState<{ id: string; color: string } | null>(null);
  const [landed, setLanded] = useState(0);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getWorkoutStatsMap>>>({});
  const [starting, setStarting] = useState(false);
  /** What a workout is made of once the athlete's limits are respected, by id. */
  const [moves, setMoves] = useState<Record<string, string>>({});
  const spinning = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pick = useCallback(
    async (m: number, seed: number) => {
      const [profile, recent, pain, s] = await Promise.all([getProfile(), getRecentWorkoutIds(), hadPainRecently(), getWorkoutStatsMap()]);
      const { workoutId } = recommendWorkout({
        minutes: m,
        level: profile?.level ?? 'intermediate',
        goal: profile?.goal ?? 'conditioning',
        equipment: profileEquipment(profile),
        recentWorkoutIds: recent,
        painRecent: pain,
        daySeed: Math.floor(Date.now() / 86_400_000) + seed,
        swapped: (id) => {
          const structure = WORKOUT_SEEDS.find((w) => w.id === id)?.structure;
          return structure ? limitedShare(structure, athlete) : 0;
        },
        pool: neckFriendly ? WORKOUT_SEEDS.filter((w) => !insideOf(w.id)?.loadsNeck) : WORKOUT_SEEDS,
      });
      setStats(s);
      const structure = athlete ? WORKOUT_SEEDS.find((w) => w.id === workoutId)?.structure : undefined;
      if (structure) {
        const { swaps } = await limitsFor(structure);
        setMoves((all) => ({ ...all, [workoutId]: movesOf(withSwaps(structure, swaps)) }));
      }
      return getWorkoutById(workoutId);
    },
    [neckFriendly, athlete],
  );

  useEffect(() => {
    let alive = true;
    void pick(minutes, roll).then((row) => {
      if (!alive || !row) return;
      const land = () => {
        setPassing(null);
        setPicked(row);
        setLanded((n) => n + 1);
        if (roll > 0) {
          haptic('medium');
          playSound('hit');
          AccessibilityInfo.announceForAccessibility(row.name);
        }
      };
      if (reduce) return land();
      let left = SPIN;
      const step = () => {
        if (left-- <= 0) return land();
        const w = WORKOUT_SEEDS[Math.floor(Math.random() * WORKOUT_SEEDS.length)];
        setPassing({ id: w.id, color: w.identityColor });
        // Slows down like a real reel.
        spinning.current = setTimeout(step, 55 + (SPIN - left) * 13);
      };
      step();
    });
    return () => {
      alive = false;
      if (spinning.current) clearTimeout(spinning.current);
    };
  }, [minutes, roll, pick, reduce]);

  const start = async () => {
    if (!picked || starting) return;
    setStarting(true);
    try {
      if (await quickStart(picked.id)) router.replace('/workout/active');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not start the workout.', { tone: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const shown = passing ?? (picked ? { id: picked.id, color: picked.identityColor } : null);
  const row = passing ? null : picked;
  const best = row ? stats[row.id]?.pb : null;
  const tint = shown ? readable(shown.color) : colors.accent;

  return (
    <Screen narrow>
      <ScreenHeader title="Surprise me" subtitle="Say how long you have. Somebody will turn up." onBack={() => router.back()} />
      <Segmented options={DURATIONS.map((d) => ({ key: String(d), label: `${d} min` }))} value={String(minutes)} onChange={(v) => setMinutes(Number(v) as (typeof DURATIONS)[number])} fill />
      {shown ? (
        <View style={[styles.arena, { backgroundColor: arenaTint(shown.color, 0.13), borderColor: withAlpha(tint, 0.28) }]}>
          <FocusLines color={tint} y={44} inner={26} opacity={colors.scheme === 'light' ? 0.2 : 0.13} />
          <View style={styles.line}>{row ? <Bubble>{monsterCard(row.id).taunt}</Bubble> : null}</View>
          <Monster
            workoutId={shown.id}
            color={shown.color}
            size={SIZE}
            alive
            hit={landed}
            silhouette={passing ? (colors.scheme === 'light' ? '#8F919E' : '#55565F') : undefined}
            style={{ marginTop: row ? 14 - SIZE * headroom(row.id, row.identityColor) : 0 }}
            accessibilityLabel={row ? `${row.name}: ${monsterCard(row.id).species}` : 'Somebody is coming'}
          />
          <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {row?.name ?? '???'}
          </Text>
          <Text style={styles.moves} numberOfLines={2}>
            {row ? (moves[row.id] ?? insideOf(row.id)?.moves ?? row.description) : ' '}
          </Text>
          <View style={styles.pills}>
            {row ? (
              <>
                <Pill label={minutesLabel(row.estimatedMinutesMin, row.estimatedMinutesMax)} color={tint} />
                <Pill label={formatLabel(row.format as WorkoutStructure['format'])} />
                <Pill label={difficultyLabel(row.difficulty)} />
                {best ? <Pill label={`Best ${formatScore(best)}`} color={colors.pb} /> : null}
              </>
            ) : null}
          </View>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button title={row ? `Fight ${row.name}` : 'Who is it going to be?'} icon="play" size="lg" loading={starting} disabled={!row} onPress={() => void start()} />
        <View style={[styles.row, bigText && styles.column]}>
          <Button title="Somebody else" icon={width < 350 ? undefined : 'swap'} variant="secondary" onPress={() => setRoll((r) => r + 1)} style={!bigText && styles.flex} disabled={!row} />
          <Button title="See the moves" icon={width < 350 ? undefined : 'list'} variant="secondary" onPress={() => row && router.push(`/workout/${row.id}`)} style={!bigText && styles.flex} disabled={!row} />
        </View>
      </View>
      <Text style={styles.note}>Picked for your level, equipment and recent sessions{athlete?.areas.length || athlete?.needs.length ? ', and for what you asked to go easy on' : neckFriendly ? ', and easy on the neck' : ''}.</Text>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm + 2 },
  column: { flexDirection: 'column' },
  arena: { alignItems: 'center', marginTop: spacing.md, borderRadius: radius.xl + 6, borderWidth: 1, overflow: 'hidden', padding: spacing.md + 2, ...elevation(1) },
  // Above the monster: a blow must not scribble over what it says.
  line: { minHeight: 42, justifyContent: 'flex-end', zIndex: 1 },
  name: { ...typography.display, fontSize: 44, lineHeight: 48, color: colors.text, textAlign: 'center' },
  moves: { ...typography.callout, color: colors.textSecondary, textAlign: 'center', marginTop: 2, minHeight: 20 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: spacing.sm + 4, minHeight: 24 },
  actions: { gap: spacing.sm + 2, marginTop: spacing.md },
  note: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
}));
