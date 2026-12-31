import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { formatReps } from '../domain/utils';
import type { OpenSet } from '../engine/count';
import { colors, fonts, makeStyles, spacing, typography } from '../theme';
import { CountStrip } from './CountStrip';
import { ExerciseAnimation } from './ExerciseAnimation';
import { PressableScale } from './motion';
import { Text } from './Text';
import { Card } from './ui';

const keyOf = (s: OpenSet) => `${s.round}-${s.step}`;

interface CountCardProps {
  sets: OpenSet[];
  /** Every rep of the fight, the counted ones and the ones it knew about. */
  total: number;
  /** "Interval", "Minute": what the athlete calls one of them. */
  noun: string;
  nameOf: (exerciseId: string) => string;
  /** The number each set opens on. */
  guessOf: (set: OpenSet) => number;
  /** What the rival got into it. */
  noteOf?: (set: OpenSet) => string | undefined;
  onPick: (set: OpenSet, reps: number) => void;
  /** The fight has just ended: the last set had no rest to be counted in, so it is asked about right away. */
  fresh: boolean;
}

/** Every set that ended on the clock with its reps, each one a tap away from being put right. */
export function CountCard({ sets, total, noun, nameOf, guessOf, noteOf, onPick, fresh }: CountCardProps) {
  const styles = useStyles();
  const [openKey, setOpenKey] = useState<string | null>(() => {
    const last = sets[sets.length - 1];
    return sets.length === 1 || (fresh && last && !last.counted) ? keyOf(last) : null;
  });
  const open = sets.find((s) => keyOf(s) === openKey) ?? null;
  const missing = sets.filter((s) => !s.counted).length;
  const groups = useMemo(() => {
    const by = new Map<string, OpenSet[]>();
    for (const s of sets) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
    return [...by];
  }, [sets]);
  const cut = !open?.durationSec;

  const pick = (reps: number) => {
    if (!open) return;
    onPick(open, reps);
    // On to the next one nobody has counted. A number that is being put right stays where it is.
    if (open.counted) return;
    const at = sets.indexOf(open);
    const next = [...sets.slice(at + 1), ...sets.slice(0, at)].find((s) => !s.counted);
    if (next) setOpenKey(keyOf(next));
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>{sets.length === 1 && cut ? 'The bell got there first' : 'Your count'}</Text>
        <Text style={styles.total}>{total > 0 ? formatReps(total) : 'nothing yet'}</Text>
      </View>
      {open ? (
        <CountStrip
          key={keyOf(open)}
          title={open.durationSec ? `${noun} ${open.roundNumber}: ${nameOf(open.exerciseId)}` : `${nameOf(open.exerciseId)}, how many of ${open.targetReps}?`}
          note={noteOf?.(open)}
          value={open.counted ? open.reps : null}
          guess={guessOf(open)}
          most={open.most}
          onPick={pick}
          label={`Reps of ${nameOf(open.exerciseId)} in ${noun.toLowerCase()} ${open.roundNumber}`}
        />
      ) : (
        <Text style={styles.hint}>{missing === 0 ? 'Tap a number to put it right.' : missing === sets.length ? 'Nobody counted these. Tap one if you remember.' : `${missing === 1 ? 'One set is' : `${missing} sets are`} still a mystery. Tap ${missing === 1 ? 'it' : 'one'} if you remember.`}</Text>
      )}
      {sets.length > 1 ? (
        <View style={styles.groups}>
          {groups.map(([id, own]) => (
            <View key={id} style={styles.group}>
              <ExerciseAnimation exerciseId={id} size={44} playing={false} />
              <View style={styles.flex}>
                <View style={styles.head}>
                  <Text style={styles.name} numberOfLines={1}>
                    {nameOf(id)}
                  </Text>
                  <Text style={styles.sum}>{own.reduce((sum, s) => sum + s.reps, 0)}</Text>
                </View>
                <View style={styles.tiles}>
                  {own.map((s) => {
                    const on = s === open;
                    return (
                      <PressableScale
                        key={keyOf(s)}
                        onPress={() => setOpenKey(on ? null : keyOf(s))}
                        scaleTo={0.92}
                        hitSlop={4}
                        accessibilityRole="button"
                        aria-expanded={on}
                        accessibilityLabel={`${noun} ${s.roundNumber}, ${s.counted ? formatReps(s.reps) : 'not counted'}`}
                        accessibilityHint="Opens the numbers to change it"
                        style={[styles.tile, on && styles.tileOn]}
                      >
                        <Text style={[styles.tileText, !s.counted && styles.unknown]} maxFontSizeMultiplier={1.3}>
                          {s.counted ? s.reps : '?'}
                          {s.targetReps && !s.durationSec ? <Text style={styles.of}>/{s.targetReps}</Text> : null}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  card: { gap: spacing.sm + 4 },
  flex: { flex: 1, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm + 4 },
  title: { ...typography.subheading, color: colors.text, flexShrink: 1 },
  total: { ...typography.figure, color: colors.textSecondary },
  hint: { ...typography.callout, color: colors.textSecondary },
  groups: { gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  group: { flexDirection: 'row', gap: spacing.sm + 4 },
  name: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flexShrink: 1 },
  sum: { ...typography.caption, color: colors.textMuted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { minWidth: 40, height: 38, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, borderWidth: 1.5, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  tileText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
  unknown: { color: colors.textMuted },
  of: { color: colors.textMuted, fontSize: 12 },
}));
