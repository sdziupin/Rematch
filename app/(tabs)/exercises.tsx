import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BodyMap } from '../../src/components/charts';
import { ExerciseAnimation, useDrawnDemos } from '../../src/components/ExerciseAnimation';
import { Text } from '../../src/components/Text';
import { Chip, ChipRow, EmptyState, FilterButton, FilterGroup, Grid, Screen, ScreenHeader, SearchField } from '../../src/components/ui';
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLE_LABELS, MUSCLES, type MuscleId } from '../../src/content/types';
import { listExercises, parseJsonArray } from '../../src/db/repository';
import type { ExerciseRow } from '../../src/db/schema';
import { isTooMuch, limitLabel } from '../../src/domain/body';
import { searchable, titleCase } from '../../src/domain/utils';
import { useLayout } from '../../src/hooks/useLayout';
import { useSettings } from '../../src/store/settingsStore';
import { colors, fonts, radius, spacing, typography, makeStyles } from '../../src/theme';

const CATEGORIES = ['all', 'push', 'pull', 'squat', 'lunge', 'hinge', 'core', 'combat', 'cardio', 'conditioning', 'accessory', 'mobility', 'recovery'] as const;

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function ExercisesScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { contentWidth, isWide } = useLayout();
  const [rows, setRows] = useState<ExerciseRow[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('all');
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [onlyFitting, setOnlyFitting] = useState(false);
  const athlete = useSettings((s) => s.athlete);
  const limited = !!athlete && athlete.areas.length + athlete.needs.length > 0;
  const [hovered, setHovered] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void listExercises().then(setRows);
    }, []),
  );

  const filtered = useMemo(() => {
    const q = searchable(query.trim());
    return rows.filter((e) => {
      if (q && !searchable(`${e.name} ${e.description}`).includes(q)) return false;
      if (category !== 'all' && e.category !== category) return false;
      if (muscle && ![...parseJsonArray(e.primaryMusclesJson), ...parseJsonArray(e.secondaryMusclesJson)].includes(muscle)) return false;
      if (onlyFitting && isTooMuch(e.id, athlete)) return false;
      if (equipment && !parseJsonArray(e.equipmentJson).includes(equipment)) return false;
      return true;
    });
  }, [rows, query, category, muscle, equipment, onlyFitting, athlete]);

  const columns = contentWidth >= 1000 ? 5 : contentWidth >= 760 ? 4 : contentWidth >= 520 ? 3 : 2;
  const tileSize = Math.floor((contentWidth - (isWide ? 64 : 40) - (columns - 1) * 12) / columns);
  const demoSize = Math.max(120, Math.min(tileSize, 200));
  const drawn = useDrawnDemos(filtered.length);
  const activeFilters = (muscle ? 1 : 0) + (equipment ? 1 : 0) + (onlyFitting ? 1 : 0);

  return (
    <Screen>
      <ScreenHeader title="Exercises" subtitle="Every move with a demo, cues, and something easier or harder." />

      <View style={styles.searchRow}>
        <SearchField value={query} onChange={setQuery} label="Search exercises" />
        <FilterButton open={showFilters} count={activeFilters} onPress={() => setShowFilters((v) => !v)} />
      </View>
      <ChipRow label="Kind of move" options={CATEGORIES} value={category} onChange={setCategory} format={(c) => (c === 'all' ? 'All' : titleCase(c))} scroll />

      {showFilters && (
        <View style={[styles.filters, isWide && styles.filtersWide]}>
          <View style={styles.filterCol}>
            {limited && (
              <FilterGroup label="For you">
                <View style={styles.chips}>
                  <Chip label="Nothing I go easy on" icon="check" selected={onlyFitting} onPress={() => setOnlyFitting((v) => !v)} />
                </View>
              </FilterGroup>
            )}
            <FilterGroup label="Equipment">
              <View style={styles.chips}>
                {EQUIPMENT.filter((e) => e !== 'bodyweight').map((e) => (
                  <Chip key={e} label={EQUIPMENT_LABELS[e]} selected={equipment === e} onPress={() => setEquipment(equipment === e ? null : e)} />
                ))}
              </View>
            </FilterGroup>
            <FilterGroup label="Muscle">
              <View style={styles.chips}>
                {MUSCLES.map((m) => (
                  <Chip key={m} label={MUSCLE_LABELS[m]} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
                ))}
              </View>
            </FilterGroup>
          </View>
          {isWide && (
            <View style={styles.map}>
              <BodyMap load={muscle ? { [muscle]: 1 } : {}} height={220} />
              <Text style={styles.mapNote}>{muscle ? MUSCLE_LABELS[muscle] : 'Pick a muscle'}</Text>
            </View>
          )}
        </View>
      )}

      <Text style={styles.count}>
        {filtered.length} exercise{filtered.length === 1 ? '' : 's'}
      </Text>
      {filtered.length === 0 ? (
        <EmptyState icon="search" title="No exercises match" body="Clear a filter to see more." />
      ) : (
        <Grid columns={columns}>
          {filtered.map((e, i) => (
            <Pressable
              key={e.id}
              onPress={() => router.push(`/exercise/${e.id}`)}
              onHoverIn={() => setHovered(e.id)}
              onHoverOut={() => setHovered((h) => (h === e.id ? null : h))}
              accessibilityRole="button"
              accessibilityLabel={`${e.name}, ${e.category}`}
              style={(s) => [styles.tile, (s as { hovered?: boolean }).hovered && styles.tileHover, s.pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.tileArt, { minHeight: demoSize + 8 }]}>
                {i < drawn && <ExerciseAnimation exerciseId={e.id} category={e.category} size={demoSize} playing={hovered === e.id} background={null} />}
              </View>
              <View style={styles.tileText}>
                <Text style={styles.tileName} numberOfLines={3}>
                  {e.name}
                </Text>
                <Text style={[styles.tileMeta, limitLabel(e.id, athlete) && { color: colors.behind }]} numberOfLines={2}>
                  {limitLabel(e.id, athlete) ?? (parseJsonArray(e.primaryMusclesJson).map((m) => MUSCLE_LABELS[m as MuscleId] ?? m).join(', ') || titleCase(e.category))}
                </Text>
              </View>
            </Pressable>
          ))}
        </Grid>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  searchRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm + 4 },
  filters: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.lg, marginTop: spacing.sm + 4 },
  filtersWide: { flexDirection: 'row', alignItems: 'center' },
  filterCol: { flex: 1, gap: spacing.md },
  map: { width: 240, alignItems: 'center', gap: 6 },
  mapNote: { ...typography.caption, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  count: { ...typography.caption, color: colors.textMuted, marginTop: spacing.md, marginBottom: spacing.sm + 4 },
  // As tall as its neighbour, whichever of the two has the longer name.
  tile: { flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tileHover: { borderColor: colors.borderStrong },
  tileArt: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, paddingVertical: 4 },
  tileText: { paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  tileName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text },
  tileMeta: { ...typography.caption, color: colors.textMuted },
}));
