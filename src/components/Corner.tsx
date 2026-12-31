import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { coachNote, type Athlete } from '../domain/athlete';
import { colors, fonts, makeStyles, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';

/** What the corner has to say before a fight: what to look out for, and the athlete's own words. */
export function Corner({ athlete, why = false, style }: { athlete: Athlete | null; /** Bring up why they started, too. */ why?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const coach = coachNote(athlete);
  const own = [athlete?.note && { label: 'Your note', text: athlete.note }, why && athlete?.why && { label: 'Why you started', text: athlete.why }].filter((l) => !!l);
  if (!coach && !own.length) return null;
  return (
    <View style={[styles.corner, style]} accessible>
      <Icon name="heart" size={18} color={colors.rest} strokeWidth={2.2} />
      <View style={styles.flex}>
        <Text style={styles.label}>From your corner</Text>
        {coach ? <Text style={styles.line}>{coach}</Text> : null}
        {own.map((l) => (
          <Text key={l.label} style={styles.line}>
            <Text style={styles.lead}>{l.label}</Text>  {l.text}
          </Text>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1, gap: 4 },
  corner: { flexDirection: 'row', gap: spacing.sm + 4, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  label: { ...typography.overline, color: colors.textMuted, marginBottom: 3 },
  line: { ...typography.callout, color: colors.textSecondary },
  lead: { fontFamily: fonts.semibold, color: colors.text },
}));
