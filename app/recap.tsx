import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, IconButton } from '../src/components/Button';
import { showToast } from '../src/components/Dialogs';
import { Icon, type IconName } from '../src/components/Icon';
import { MonsterTile } from '../src/components/Monster';
import { sharePoster } from '../src/components/PictureHost';
import { posterHeight, RecapPoster } from '../src/components/Poster';
import { Text } from '../src/components/Text';
import { Card, Screen, ScreenHeader, Segmented } from '../src/components/ui';
import { monthOf, neighbour, periodOf, recapOf, yearOf, type Period } from '../src/domain/recap';
import { dayLabel, formatDuration, formatMinutes, plural } from '../src/domain/utils';
import { formatCount } from '../src/domain/healthView';
import { useLayout } from '../src/hooks/useLayout';
import { useLoadFailed } from '../src/hooks/useLoadFailed';
import { listHistory, type HistoryItem } from '../src/services/sessionService';
import { useSettings } from '../src/store/settingsStore';
import { colors, makeStyles, radius, spacing, typography } from '../src/theme';

export { ScreenError as ErrorBoundary } from '../src/components/ErrorScreen';

const UNITS = [
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
] as const;

/** A month or a year, looked back on: the picture to show around, and what the numbers say. */
export default function RecapScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { of } = useLocalSearchParams<{ of?: string }>();
  const { contentWidth, gutter } = useLayout();
  const revision = useSettings((s) => s.revision);
  const [period, setPeriod] = useState<Period>(() => periodOf(of) ?? monthOf(Date.now()));
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const failed = useLoadFailed(!history);

  useFocusEffect(
    useCallback(() => {
      let here = true;
      listHistory().then((h) => here && setHistory(h), failed);
      return () => {
        here = false;
      };
      // A result corrected or deleted meanwhile changes what there is to look back on.
    }, [revision, failed]),
  );

  const recap = useMemo(() => (history ? recapOf(history, period) : null), [history, period]);
  if (!history || !recap) return <Screen narrow>{null}</Screen>;

  const now = Date.now();
  const first = history[history.length - 1]?.result.createdAt ?? now;
  const canGoBack = period.from > first;
  const canGoOn = period.to <= now;
  const width = Math.min(contentWidth - gutter * 2, 440);

  const onUnit = (unit: Period['unit']) => {
    if (unit === period.unit) return;
    // Into a year: the one this month is in. Out of it: its latest month that has begun.
    setPeriod(unit === 'year' ? yearOf(period.from) : monthOf(Math.min(period.to - 1, now)));
  };

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const done = await sharePoster((ref, w) => <RecapPoster ref={ref} width={w} period={period} recap={recap} />, `rematch-${period.key}`);
      if (!done) showToast('The picture did not come out. Try again.', { tone: 'error' });
    } catch {
      // Closing the sheet without sending is an answer too.
    } finally {
      setSharing(false);
    }
  };

  const { favourite, leap, busiest } = recap;
  const facts: { key: string; face?: { workoutId: string; color: string }; icon?: IconName; title: string; line: string }[] = [];
  if (favourite) facts.push({ key: 'favourite', face: favourite, title: `${favourite.name}, ${favourite.times} times`, line: 'Your favourite. It has started saving you a seat.' });
  if (leap) facts.push({ key: 'leap', face: leap, title: leap.reps ? `${leap.reps} more ${leap.reps === 1 ? 'rep' : 'reps'} against ${leap.name}` : `${formatDuration(leap.ms)} faster against ${leap.name}`, line: 'Your biggest step forward. It has asked what you eat.' });
  if (recap.records) facts.push({ key: 'records', icon: 'trophy', title: `${plural(recap.records, 'record')} broken`, line: 'All of them yours to begin with.' });
  if (recap.fresh) facts.push({ key: 'fresh', icon: 'flag', title: plural(recap.fresh, 'new face'), line: 'Beaten for the first time. They remember yours too.' });
  if (busiest) facts.push({ key: 'busiest', icon: 'calendar', title: `${formatMinutes(busiest.activeMs)} on ${dayLabel(busiest.day)}`, line: 'Your busiest day. Nobody knows what got into you.' });
  if (recap.reps) facts.push({ key: 'reps', icon: 'exercises', title: `${formatCount(recap.reps)} reps on ${plural(recap.days, 'day')}`, line: 'We counted. You were busy.' });

  return (
    <Screen narrow>
      <ScreenHeader title="Recap" onBack={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />
      <Segmented options={UNITS} value={period.unit} onChange={onUnit} fill />
      <View style={styles.pager}>
        <IconButton icon="back" label={period.unit === 'year' ? 'Year before' : 'Month before'} onPress={() => setPeriod(neighbour(period, -1))} disabled={!canGoBack} />
        <Text style={styles.period} accessibilityRole="header" accessibilityLiveRegion="polite">
          {period.title}
        </Text>
        <IconButton icon="forward" label={period.unit === 'year' ? 'Year after' : 'Month after'} onPress={() => setPeriod(neighbour(period, 1))} disabled={!canGoOn} />
      </View>
      <View
        style={[styles.poster, { width, height: posterHeight(width) }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${period.title}: ${plural(recap.downed.length, 'monster')} down, ${plural(recap.sessions, 'session')}, ${formatMinutes(recap.activeMs)} on the clock.`}
      >
        <RecapPoster width={width} period={period} recap={recap} />
      </View>
      {recap.sessions > 0 ? <Button title="Show somebody" icon="share" size="lg" loading={sharing} onPress={() => void onShare()} accessibilityHint="Opens the share sheet with this picture" style={styles.share} /> : null}
      {facts.length > 0 ? (
        <Card style={styles.facts}>
          {facts.map((f) => (
            <View key={f.key} style={styles.fact} accessible>
              {f.face ? (
                <MonsterTile workoutId={f.face.workoutId} color={f.face.color} size={44} mood="ko" />
              ) : (
                <View style={styles.icon}>
                  <Icon name={f.icon!} size={20} color={colors.textSecondary} />
                </View>
              )}
              <View style={styles.flex}>
                <Text style={styles.factTitle}>{f.title}</Text>
                <Text style={styles.factLine}>{f.line}</Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, marginBottom: spacing.sm },
  period: { ...typography.heading, color: colors.text, textAlign: 'center' },
  poster: { alignSelf: 'center', borderRadius: radius.xl, overflow: 'hidden' },
  share: { marginTop: spacing.md },
  facts: { marginTop: spacing.md, gap: spacing.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  factTitle: { ...typography.subheading, color: colors.text },
  factLine: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
}));
