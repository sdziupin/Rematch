import React, { memo } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { damageFor, type BattleStyle, type Health } from '../domain/battle';
import type { Mood } from '../monsters/face';
import { colors, fonts, makeStyles, radius, readable, spacing, typography, withAlpha } from '../theme';
import { arenaTint, Bubble, COMIC, FocusLines, HealthBar, Impact } from './Arena';
import { IconButton } from './Button';
import { Monster } from './Monster';
import { Bump } from './motion';

/** One blow. `n` makes each of them new; without a label the monster only flinches. */
export interface Blow {
  n: number;
  label: string;
  /** The end of a round. */
  big?: boolean;
}

interface BattleStripProps {
  workoutId: string;
  name: string;
  /** The workout's identity colour. */
  color: string;
  style: BattleStyle;
  health: Health;
  notches: readonly number[];
  /** Where in the workout this is: "Round 2 of 5". */
  label: string;
  mood: Mood;
  /** What the monster is saying; it talks over its own name. */
  line?: string | null;
  blow?: Blow | null;
  /** Points of health are only worth reading when movements take them. */
  points?: boolean;
  onPause?: () => void;
  /** False while the monster is on the big stage itself. */
  portrait?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/** The monster's corner during a workout: how it is holding up, and what it thinks about that. */
export const BattleStrip = memo(function BattleStrip({ workoutId, name, color, style, health, notches, label, mood, line, blow, points = true, onPause, portrait = true, containerStyle }: BattleStripProps) {
  const styles = useStyles();
  const tint = readable(color);
  const fight = style === 'fight';
  return (
    <View style={[styles.strip, !portrait && styles.stripSlim, { backgroundColor: arenaTint(color, 0.13), borderColor: withAlpha(tint, 0.28) }, containerStyle]}>
      <FocusLines color={tint} x={15} inner={12} opacity={colors.scheme === 'light' ? 0.18 : 0.11} />
      {portrait ? <View style={styles.monster}>
        <Monster workoutId={workoutId} color={color} size={92} mood={mood} alive hit={style === 'calm' ? 0 : blow?.n} damage={fight ? damageFor(health.ratio) : 0} accessibilityLabel={name} />
        {blow?.label ? <Impact key={blow.n} label={blow.label} size={blow.big ? 84 : 62} color={blow.big ? COMIC.yellow : COMIC.lime} style={blow.big ? styles.bigBlow : styles.blow} /> : null}
      </View> : null}
      <View style={styles.side}>
        <View style={styles.words}>
          {line ? (
            <Bubble tail={portrait ? 'left' : 'none'} small style={styles.bubble}>
              {line}
            </Bubble>
          ) : (
            <>
              <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
                {name}
              </Text>
              <Text style={styles.label} numberOfLines={2}>
                {label}
                {fight ? '' : ` · ${Math.round(health.ratio * 100)}% ${style === 'calm' ? 'awake' : 'asleep'}`}
              </Text>
            </>
          )}
        </View>
        <View style={styles.health}>
          <HealthBar ratio={health.ratio} color={color} notches={notches} height={11} style={styles.bar} accessibilityLabel={fight ? `${name}'s health` : style === 'calm' ? `How awake ${name} is` : `How sleepy ${name} is`} />
          {fight && points ? (
            <Bump trigger={health.left} amount={1.14}>
              <Text style={styles.points}>
                {health.left} <Text style={styles.unit}>HP</Text>
              </Text>
            </Bump>
          ) : null}
        </View>
      </View>
      {onPause ? <IconButton icon="pause" label="Pause workout" size={44} onPress={onPause} style={styles.pause} /> : null}
    </View>
  );
});

const useStyles = makeStyles(() => ({
  strip: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden', minHeight: 108, paddingLeft: 6, paddingRight: 12, gap: 8 },
  stripSlim: { minHeight: 88, paddingLeft: 16 },
  monster: { width: 92, height: 100, justifyContent: 'flex-end' },
  // On its left shoulder, clear of the name and of anything it says.
  blow: { left: -2, top: 2 },
  bigBlow: { left: -3, top: 4 },
  side: { flex: 1, gap: 7, paddingVertical: 10 },
  // Leaves the corner to the pause button; the health bar runs under it.
  words: { minHeight: 46, justifyContent: 'center', marginRight: 48 },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: 0.1, color: colors.text },
  label: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  bubble: { alignSelf: 'flex-start' },
  health: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bar: { flex: 1 },
  points: { fontFamily: fonts.display, fontSize: 15, lineHeight: 18, letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { ...typography.caption, fontSize: 11.5, lineHeight: 14, color: colors.textMuted },
  pause: { position: 'absolute', right: 10, top: 10 },
}));
