import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { banter } from '../content/monsters';
import type { Mood } from '../monsters/face';
import { colors, makeStyles, radius, spacing, typography } from '../theme';
import { formatCountdown } from '../domain/utils';
import { Bubble, COMIC, Impact } from './Arena';
import type { Blow } from './BattleStrip';
import { Icon } from './Icon';
import { Monster } from './Monster';
import { Bump, fadeIn, ProgressRing } from './motion';
import { Text, useGrowth } from './Text';

const BURST = 74;

/**
 * The part of the fight screen you can hit. Every tap counts a rep, with its number bursting
 * out from under the finger. The buttons below do the same for anybody who cannot see it.
 */
export function TapStage({ onTap, children, style }: { /** Counts one rep and says which one it was, or null if it did not count. */ onTap?: () => number | null; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [burst, setBurst] = useState<{ key: number; n: number; x: number; y: number } | null>(null);
  const press = (e: GestureResponderEvent) => {
    const n = onTap?.() ?? null;
    if (n === null) return;
    const { locationX: x, locationY: y } = e.nativeEvent;
    setBurst((last) => ({ key: (last?.key ?? 0) + 1, n, x, y }));
  };
  return (
    <View style={style}>
      {/* A plain responder and not a button: it answers the moment it is touched and never takes the focus. */}
      <View onStartShouldSetResponder={() => !!onTap} onResponderGrant={press} style={{ flex: 1 }}>
        {/* The finger always lands on the stage itself, so its position is measured from the stage. */}
        <View pointerEvents="none" style={{ flex: 1 }}>
          {children}
        </View>
      </View>
      {burst ? <Impact key={burst.key} label={String(burst.n)} size={BURST} color={burst.key % 2 ? COMIC.lime : COMIC.yellow} style={{ left: burst.x - BURST / 2, top: burst.y - BURST * 0.9 }} /> : null}
    </View>
  );
}

/** Takes back the last set that was ticked off. It stays for a few seconds and never moves another button. */
export function UndoPill({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  useEffect(() => {
    // It is only here for a moment, so it says so. Android reads a live region by itself.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`Undo available: ${label}`);
  }, [label]);
  return (
    <Animated.View entering={fadeIn(0, 160)} style={style} accessibilityLiveRegion="polite">
      <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Undo ${label}`} style={({ pressed }) => [styles.undo, pressed && { opacity: 0.7 }]}>
        <Icon name="undo" size={16} color={colors.text} />
        <Text style={styles.undoText}>Undo</Text>
      </Pressable>
    </Animated.View>
  );
}

/** A short screen has no room for a speech bubble next to the monster; its corner says the line instead. */
export const stageTalks = (height: number) => height >= 250;

interface RestSceneProps {
  workoutId: string;
  name: string;
  color: string;
  mood: Mood;
  damage: 0 | 1 | 2;
  /** What it has to say about the last round. */
  line: string | null;
  blow: Blow | null;
  leftMs: number;
  totalMs: number;
  /** The space there is. */
  width: number;
  height: number;
  /** The largest ring that still looks right. */
  max: number;
  glideMs: number;
  seed: number;
  onPoke?: () => void;
}

/** Between rounds the camera cuts to the monster: how it took the last one, what it thinks, and how long it has left. */
export function RestScene({ workoutId, name, color, mood, damage, line, blow, leftMs, totalMs, width, height, max, glideMs, seed, onPoke }: RestSceneProps) {
  const styles = useStyles();
  // It is hit a moment after it comes into view, so the last blow of the round is seen landing.
  const [hit, setHit] = useState(0);
  const poked = useRef(0);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (blow) setHit((n) => n + 1);
  }, [blow]);

  const talks = stageTalks(height);
  // One line of talk always has its place. A longer one, or bigger letters, take theirs from the ring.
  const [bubble, setBubble] = useState(0);
  const clock = 24 + 50 * (useGrowth(42) - 1);
  const ring = Math.max(104, Math.min(width, height - (talks ? Math.max(58, bubble + 14) : 0) - clock, max));
  const seconds = Math.ceil(leftMs / 1000);
  const big = ring >= 170;
  return (
    <View style={styles.rest}>
      {talks && (said ?? line) ? (
        <Animated.View key={said ?? line} entering={fadeIn(0, 180)} onLayout={(e) => setBubble(e.nativeEvent.layout.height)} style={styles.says}>
          <Bubble>{(said ?? line)!}</Bubble>
        </Animated.View>
      ) : null}
      <View>
        <ProgressRing progress={leftMs / Math.max(1, totalMs)} size={ring} stroke={6} color={colors.rest} glideMs={glideMs}>
          <Pressable
            onPress={() => {
              poked.current += 1;
              setHit((n) => n + 1);
              setSaid(banter('poke', seed + poked.current));
              onPoke?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Poke ${name}`}
          >
            <Monster workoutId={workoutId} color={color} size={Math.round(ring * 0.74)} mood={mood} damage={damage} alive hit={hit} style={{ marginBottom: ring * 0.07 }} accessibilityLabel={name} />
          </Pressable>
        </ProgressRing>
        {blow?.label ? <Impact key={blow.n} label={blow.label} size={Math.round(ring * 0.46)} color={COMIC.yellow} style={{ left: -ring * 0.06, top: ring * 0.02 }} /> : null}
        <View style={styles.time} accessible accessibilityRole="timer" accessibilityLabel={`${seconds} ${seconds === 1 ? 'second' : 'seconds'} of rest left`}>
          <Bump trigger={seconds <= 3 ? seconds : 0} amount={1.2}>
            <Text style={[styles.timeText, !big && styles.timeSmall, seconds <= 3 && { color: colors.accent }]}>{formatCountdown(leftMs)}</Text>
          </Bump>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  undo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 12, paddingRight: 14, borderRadius: radius.full, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderStrong },
  undoText: { ...typography.callout, color: colors.text },
  rest: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm + 6 },
  says: { maxWidth: 330 },
  // Sits on the bottom edge of the ring, like a clock on a belt.
  time: { alignSelf: 'center', marginTop: -34, backgroundColor: colors.background, borderRadius: radius.full, borderWidth: 3, borderColor: colors.rest, paddingHorizontal: 18, minWidth: 104, alignItems: 'center' },
  timeText: { ...typography.numeral, fontSize: 42, lineHeight: 50, letterSpacing: -1.4, color: colors.text },
  timeSmall: { fontSize: 32, lineHeight: 38 },
}));
