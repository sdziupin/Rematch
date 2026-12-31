import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { finalMood } from '../domain/battle';
import type { Period, Recap } from '../domain/recap';
import { useLayout } from '../hooks/useLayout';
import { colors, makeStyles, radius, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { MonsterTile } from './Monster';
import { Text } from './Text';
import { Card } from './ui';

/** The way to the look back at a month or a year: the last few who fell, and how many there were. */
export function RecapCard({ period, recap }: { period: Period; recap: Recap }) {
  const styles = useStyles();
  const router = useRouter();
  const n = recap.downed.length;
  const faces = useLayout().width < 360 ? 2 : 3;
  const title = `${period.unit === 'year' ? period.title : period.title.split(' ')[0]} in monsters`;
  const line = n === 0 ? 'Nobody fell. There is still time.' : n === 1 ? 'One of them, flat on its back.' : `${n} of them, in one pile.`;
  return (
    <Card onPress={() => router.push({ pathname: '/recap', params: { of: period.key } })} accessibilityLabel={`${title}. ${line} Open the recap.`} style={styles.card}>
      {n > 0 ? (
        <View style={styles.faces}>
          {recap.downed.slice(0, faces).map((m, i) => (
            <MonsterTile key={m.workoutId} workoutId={m.workoutId} color={m.color} size={44} mood={finalMood(m.style, true)} style={[styles.face, i > 0 && styles.next, { zIndex: faces - i }]} />
          ))}
        </View>
      ) : null}
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      <Icon name="forward" size={16} color={colors.textMuted} />
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  faces: { flexDirection: 'row' },
  face: { borderWidth: 2, borderColor: colors.surface, borderRadius: radius.md + 2 },
  next: { marginLeft: -18 },
  text: { flex: 1 },
  title: { ...typography.subheading, color: colors.text },
  line: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
}));
