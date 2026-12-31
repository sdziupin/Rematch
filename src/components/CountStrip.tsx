import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import { formatReps } from '../domain/utils';
import { colors, fonts, makeStyles, spacing, typography } from '../theme';
import { PressableScale, useReducedMotionSetting } from './motion';
import { Text } from './Text';

const CELL = 48;

interface CountStripProps {
  title: string;
  /** Something to hold the number against: what the rival did. */
  note?: string;
  /** Null until somebody says a number. */
  value: number | null;
  /** The number the strip opens on. */
  guess: number;
  most: number;
  onPick: (reps: number) => void;
  /** For whoever cannot see which set this is about. */
  label: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * How many were there? One tap on a row of numbers that opens around the likely one: that is all
 * a pair of shaking hands has time for between two rounds. Give it a `key` per set.
 */
export function CountStrip({ title, note, value, guess, most, onPick, label, style }: CountStripProps) {
  const styles = useStyles();
  const still = useReducedMotionSetting();
  const list = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  // Where it opened stays the middle of the range, so the numbers do not run away while somebody taps.
  const [start] = useState(value ?? guess);
  const end = Math.min(most, Math.max(start * 2, start + 24, value ?? 0));
  const at = value ?? guess;

  const placed = useRef(false);
  useEffect(() => {
    if (!width) return;
    list.current?.scrollTo({ x: at * CELL, y: 0, animated: placed.current && !still });
    placed.current = true;
  }, [at, width, still]);

  const onAction = (e: AccessibilityActionEvent) => {
    const by = { increment: 1, decrement: -1, activate: 0 }[e.nativeEvent.actionName as 'increment' | 'decrement' | 'activate'];
    if (by !== undefined) onPick(Math.max(0, Math.min(most, at + by)));
  };

  return (
    <View style={[styles.box, style]}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {title}
        </Text>
        {note ? (
          <Text style={styles.note} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
      </View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={value === null ? `Double tap for ${formatReps(guess)}, or swipe up or down to change it.` : undefined}
        aria-valuemin={0}
        aria-valuemax={most}
        aria-valuenow={at}
        aria-valuetext={value === null ? 'Not counted yet' : formatReps(value)}
        accessibilityActions={[{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
      >
        {width > 0 ? (
          <ScrollView
            ref={list}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: at * CELL, y: 0 }}
            contentContainerStyle={{ paddingHorizontal: (width - CELL) / 2 }}
            // A tap that lands while the row is still gliding is a tap all the same.
            keyboardShouldPersistTaps="always"
          >
            {Array.from({ length: end + 1 }, (_, n) => (
              <PressableScale key={n} onPress={() => onPick(n)} scaleTo={0.88} style={[styles.cell, n === value ? styles.on : value === null && n === guess && styles.guess]}>
                <Text style={[styles.number, n === value ? styles.numberOn : value === null && n === guess && styles.numberGuess]} maxFontSizeMultiplier={1.2}>
                  {n}
                </Text>
              </PressableScale>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.cell} />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  box: { alignSelf: 'stretch', gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm + 4 },
  title: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, flexShrink: 1 },
  note: { ...typography.caption, color: colors.textSecondary, flexShrink: 0 },
  cell: { width: CELL, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1.5, borderColor: 'transparent' },
  guess: { borderColor: colors.accent },
  on: { backgroundColor: colors.accent, borderColor: colors.accent },
  number: { fontFamily: fonts.displaySemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  numberGuess: { color: colors.text },
  numberOn: { color: colors.onAccent },
}));
