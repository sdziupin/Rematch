import React from 'react';
import { Pressable, View } from 'react-native';
import type { WorkoutRow } from '../db/schema';
import { battleStyle, finalMood } from '../domain/battle';
import { useLayout } from '../hooks/useLayout';
import { isExtra, type WeekDay } from '../services/dailyService';
import { colors, fonts, makeStyles, readable, typography } from '../theme';
import { Icon } from './Icon';
import { MonsterTile } from './Monster';
import { Text } from './Text';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The week as a row of monsters: the beaten, today's, and the silhouettes still to come. */
export function WeekStrip({ days, workouts, dared, onOpen }: { days: WeekDay[]; workouts: ReadonlyMap<string, WorkoutRow>; /** Dates whose dare was done: their tick is a flame. */ dared: ReadonlySet<string>; onOpen: (workoutId: string) => void }) {
  const styles = useStyles();
  const { width, gutter } = useLayout();
  /** Seven of them have to fit the narrowest phone. */
  const size = Math.min(40, Math.floor((width - gutter * 2) / 7) - 7);
  return (
    <View style={styles.row}>
      {days.map((d) => {
        const id = d.doneId ?? d.plan.workoutId;
        const w = workouts.get(id);
        if (!w) return null;
        const weekday = d.date.getDay();
        // Nobody is expected on a day off, so nobody is drawn waiting. The same goes for the days before all this.
        if (d.state === 'before' || (d.state !== 'done' && d.plan.theme.key === 'off' && !isExtra(d.plan))) {
          const now = isToday(d.date);
          return (
            <View key={d.key} style={styles.day} accessible accessibilityLabel={`${NAMES[weekday]}: ${d.state === 'before' ? 'before you started' : `day off${now ? ', today' : ''}`}`}>
              <Text style={[styles.letter, now && styles.letterToday]}>{LETTERS[weekday]}</Text>
              <View style={[styles.face, now && { borderColor: colors.accent }]}>
                <View style={[styles.off, { width: size, height: size, borderRadius: size / 2 }]}>
                  <View style={[styles.offMark, now && { backgroundColor: colors.accent }]} />
                </View>
              </View>
            </View>
          );
        }
        const today = d.state === 'today' || (d.state === 'done' && d.key === d.plan.date && isToday(d.date));
        const hidden = d.state === 'ahead' || d.state === 'missed' || d.state === 'off';
        return (
          <Pressable
            key={d.key}
            onPress={() => onOpen(id)}
            accessibilityRole="button"
            accessibilityLabel={`${NAMES[weekday]}: ${w.name}${d.state === 'done' ? `, beaten${dared.has(d.key) ? ', dare done' : ''}` : today ? ', today' : d.state === 'missed' ? ', rested' : ''}`}
            style={(st) => [styles.day, st.pressed && styles.pressed]}
          >
            <Text style={[styles.letter, today && styles.letterToday]}>{LETTERS[weekday]}</Text>
            <View style={[styles.face, today && { borderColor: colors.accent }, d.state === 'missed' && styles.missed]}>
              <MonsterTile
                workoutId={id}
                color={w.identityColor}
                size={size}
                mood={d.state === 'done' ? finalMood(battleStyle(w.kind), true) : 'idle'}
                silhouette={hidden ? (colors.scheme === 'light' ? '#A9ABB6' : '#4A4B57') : undefined}
                style={{ borderRadius: size / 2 }}
              />
              {d.state === 'done' ? (
                <View style={[styles.check, { backgroundColor: readable(w.identityColor) }]}>
                  {dared.has(d.key) ? <Icon name="dare" size={11} color={colors.background} strokeWidth={3} /> : <Icon name="check" size={9} color={colors.background} strokeWidth={4} />}
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const isToday = (d: Date) => new Date().toDateString() === d.toDateString();

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 5 },
  pressed: { opacity: 0.65 },
  letter: { ...typography.caption, fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 14, color: colors.textMuted },
  letterToday: { color: colors.accent },
  face: { borderWidth: 2, borderColor: 'transparent', borderRadius: 24, padding: 1.5 },
  missed: { opacity: 0.45 },
  off: { borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  offMark: { width: 12, height: 2.5, borderRadius: 2, backgroundColor: colors.borderStrong },
  check: { position: 'absolute', right: -3, bottom: -3, width: 17, height: 17, borderRadius: 9, borderWidth: 2, borderColor: colors.background, alignItems: 'center', justifyContent: 'center' },
}));
