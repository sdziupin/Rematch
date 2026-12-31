import React from 'react';
import { ScrollView, View } from 'react-native';
import type { WorkoutRow } from '../db/schema';
import type { Medal } from '../domain/medals';
import { useLayout } from '../hooks/useLayout';
import { colors, fonts, makeStyles, radius, readable, spacing, typography, withAlpha } from '../theme';
import { arenaTint, FocusLines } from './Arena';
import { MedalMark } from './Medal';
import { Monster } from './Monster';
import { PressableScale } from './motion';
import { Text } from './Text';

const WIDTH = 148;
const FIGURE = 104;

/** A row of posters that slides out to the edges of the screen. */
export function Shelf({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  const styles = useStyles();
  const { gutter } = useLayout();
  return (
    <View style={styles.shelf}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.line}>{line}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -gutter, flexGrow: 0 }} contentContainerStyle={[styles.row, { paddingHorizontal: gutter }]}>
        {children}
      </ScrollView>
    </View>
  );
}

/** One monster on a poster, with a reason to go there. */
export function Poster({ workout: w, caption, medal, goal, onPress }: { workout: WorkoutRow; caption: string; /** Already won. */ medal?: Medal; /** Still to be won. */ goal?: Medal; onPress: () => void }) {
  const styles = useStyles();
  const tint = readable(w.identityColor);
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${w.name}. ${caption}.${medal ? ` ${medal} medal.` : ''}`} style={[styles.poster, { backgroundColor: arenaTint(w.identityColor, 0.14), borderColor: withAlpha(tint, 0.28) }]}>
      <FocusLines color={tint} y={36} inner={24} opacity={colors.scheme === 'light' ? 0.18 : 0.12} />
      <Monster workoutId={w.id} color={w.identityColor} size={FIGURE} accessibilityLabel={w.name} />
      <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
        {w.name}
      </Text>
      <View style={styles.reason}>
        {medal ?? goal ? <MedalMark medal={(medal ?? goal)!} won={!!medal} next={!medal} size={18} /> : null}
        <Text style={styles.caption} numberOfLines={2}>
          {caption}
        </Text>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles(() => ({
  shelf: { marginTop: spacing.sm },
  title: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  line: { ...typography.caption, color: colors.textMuted, marginTop: 1 },
  row: { gap: spacing.sm + 2, paddingTop: spacing.sm + 2 },
  poster: { width: WIDTH, alignItems: 'center', borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden', paddingTop: spacing.sm, paddingBottom: spacing.sm + 4, paddingHorizontal: spacing.sm + 2 },
  name: { ...typography.heading, fontFamily: fonts.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.3, color: colors.text, marginTop: 2 },
  reason: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 1 },
  caption: { ...typography.caption, color: colors.textSecondary, textAlign: 'center', flexShrink: 1 },
}));
