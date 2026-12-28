import React, { useEffect, useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { HAT_RISE } from '../animation/hats';
import { HERO_ACTS } from '../animation/motions/hero';
import type { Box } from '../animation/scene';
import { HATS, hatById, type Hat, type HatId, type HatProgress } from '../content/hats';
import { WORKOUT_SEEDS } from '../content/seed';
import type { Sticker } from '../content/stickers';
import { MEDALS, MEDAL_RANK, nextMedal, type Medal, type MedalTargets } from '../domain/medals';
import { formatDuration } from '../domain/utils';
import { haptic, playSound, type Sound } from '../services/cues';
import type { DareOutcome, DareToday } from '../services/rewardService';
import { saveDeviceSettings } from '../services/deviceSettings';
import { useSettings } from '../store/settingsStore';
import { colors, fonts, makeStyles, radius, spacing, typography, withAlpha } from '../theme';
import { Button } from './Button';
import { MotionFigure } from './ExerciseAnimation';
import { Icon } from './Icon';
import { MEDAL_NAME, MedalMark } from './Medal';
import { MonsterSticker } from './Monster';
import { SPRING_SOFT, useReducedMotionSetting } from './motion';
import { Card, ProgressBar } from './ui';

// ---------------------------------------------------------------------------
// Handing something over
// ---------------------------------------------------------------------------

interface DropProps {
  /** Null: it was already there. Otherwise, when it lands, in milliseconds from now. */
  after: number | null;
  sound: Sound;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Slaps something onto its place, loudly enough to be noticed. */
export function Drop({ after, sound, children, style }: DropProps) {
  const reduce = useReducedMotionSetting();
  const [first] = useState(after);
  const at = useSharedValue(first === null || reduce ? 1 : 0);
  useEffect(() => {
    if (first === null) return;
    at.value = withDelay(first, withSpring(1, SPRING_SOFT));
    const timer = setTimeout(() => {
      playSound(sound);
      haptic('medium');
    }, first + 90);
    return () => clearTimeout(timer);
  }, [first, at, sound]);
  const animated = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value * 4), transform: [{ scale: 1 + (1 - at.value) * 1.1 }, { rotate: `${(1 - at.value) * -16}deg` }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

// ---------------------------------------------------------------------------
// Medals
// ---------------------------------------------------------------------------

/** What a medal asks for: a time to finish within or reps to reach. */
export const medalGoal = (targets: MedalTargets, medal: Medal) => (targets.type === 'time' ? formatDuration(targets[medal] * 1000) : `${targets[medal]} reps`);

/** "22 seconds" ("22 sec" where there is no room), "1:40", "12 reps": how far a medal still is. */
export const medalGap = (targets: MedalTargets, missing: number, short = false) => {
  if (targets.type !== 'time') return `${missing} ${missing === 1 ? 'rep' : 'reps'}`;
  if (missing >= 60) return formatDuration(missing * 1000);
  return short ? `${missing} sec` : `${missing} ${missing === 1 ? 'second' : 'seconds'}`;
};

/** The three medals with what each one takes. The ones still to be won are only outlined. */
export function MedalRow({ targets, won, after = null, size = 40, style }: { targets: MedalTargets; won: Medal | null; /** When the best one lands, for a medal won a moment ago. */ after?: number | null; size?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    // Without a ribbon there is nothing above the rings.
    <View style={[styles.medals, !won && { marginTop: -size * 0.24 }, style]}>
      {MEDALS.map((medal) => {
        const has = !!won && MEDAL_RANK[medal] <= MEDAL_RANK[won];
        const mark = <MedalMark medal={medal} size={size} won={has} next={medal === nextMedal(won)} />;
        return (
          <View key={medal} style={styles.medal} accessible accessibilityLabel={`${MEDAL_NAME[medal]}: ${medalGoal(targets, medal)}${has ? ', won' : ''}`}>
            {has && after !== null ? (
              <Drop after={after + (MEDAL_RANK[medal] - 1) * 170} sound={medal === won ? 'medal' : 'pop'}>
                {mark}
              </Drop>
            ) : (
              mark
            )}
            <Text style={[styles.goal, has && styles.goalWon]}>{medalGoal(targets, medal)}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Stickers
// ---------------------------------------------------------------------------

const COLOR_OF = new Map(WORKOUT_SEEDS.map((w) => [w.slug, w.identityColor]));
/** Nobody sticks them on straight. */
const tiltOf = (id: string) => (([...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 7) - 3) * 2.2;

export function StickerMark({ sticker, size = 84, earned = true }: { sticker: Sticker; size?: number; earned?: boolean }) {
  return <MonsterSticker workoutId={`w-${sticker.slug}`} color={COLOR_OF.get(sticker.slug) ?? colors.accent} mood={sticker.mood} size={size} earned={earned} style={earned ? { transform: [{ rotate: `${tiltOf(sticker.id)}deg` }] } : undefined} />;
}

/** What this fight added to the album. */
export function StickerHaul({ stickers, after, onOpen }: { stickers: readonly Sticker[]; after: number | null; onOpen: () => void }) {
  const styles = useStyles();
  return (
    <Card onPress={onOpen} accessibilityLabel={`New in your sticker album: ${stickers.map((s) => s.name).join(', ')}. Open the album.`}>
      <Text style={styles.title}>{stickers.length === 1 ? 'New sticker' : `${stickers.length} new stickers`}</Text>
      <View style={styles.haul}>
        {stickers.map((s, i) => (
          <View key={s.id} style={[styles.found, stickers.length > 2 && styles.foundMany]}>
            <Drop after={after === null ? null : after + i * 260} sound="pop">
              <StickerMark sticker={s} size={stickers.length > 2 ? 84 : 96} />
            </Drop>
            <Text style={styles.stickerName}>{s.name}</Text>
            <Text style={[styles.how, styles.middle]}>{s.how}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** A place in the album: the sticker and its story, or its outline and how to get it. */
export function StickerCell({ sticker, when }: { sticker: Sticker; /** When it was earned; null while it is not. */ when: string | null }) {
  const styles = useStyles();
  return (
    <View style={styles.cell} accessible accessibilityLabel={`${sticker.name}. ${sticker.how} ${when ? `Earned ${when}.` : 'Not earned yet.'}`}>
      <StickerMark sticker={sticker} size={88} earned={!!when} />
      <Text style={[styles.stickerName, !when && { color: colors.textSecondary }]}>{sticker.name}</Text>
      <Text style={[styles.how, styles.middle]}>{when ?? sticker.how}</Text>
    </View>
  );
}

/** How many monsters were beaten for each medal. */
export function MedalCount({ medals }: { medals: Iterable<{ best: Medal }> }) {
  const styles = useStyles();
  const count: Record<Medal, number> = { gold: 0, silver: 0, bronze: 0 };
  for (const { best } of medals) count[best] += 1;
  const total = count.gold + count.silver + count.bronze;
  return (
    <Card style={styles.count}>
      <View style={styles.flex}>
        <Text style={styles.title}>{total === 0 ? 'No medals yet' : total === 1 ? 'One medal' : `${total} medals`}</Text>
        <Text style={styles.how}>{total === 0 ? 'Every fight has a bronze, a silver and a gold.' : 'The best one from every monster.'}</Text>
      </View>
      {MEDALS.map((medal) => (
        <View key={medal} style={styles.counted} accessible accessibilityLabel={`${count[medal]} ${medal}`}>
          <MedalMark medal={medal} size={30} won={count[medal] > 0} />
          <Text style={[styles.goal, count[medal] > 0 && styles.goalWon]}>{count[medal]}</Text>
        </View>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Dares and hats
// ---------------------------------------------------------------------------

/** The hero's head, as close as the hat allows. */
const CHIN = 31;
const headBox = (rise: number) => {
  const side = 18 + Math.max(2, rise);
  return { x: 48.6 - side / 2, y: CHIN - side, size: side };
};
const HEADS = new Map<HatId | null, Box>([[null, headBox(0)], ...HATS.map((h) => [h.id, headBox(HAT_RISE[h.id])] as const)]);

export function HatHead({ hat, size = 84, style }: { hat: HatId | null; size?: number; style?: StyleProp<ViewStyle> }) {
  return <MotionFigure motion={HERO_ACTS.idle} box={HEADS.get(hat)} hat={hat} floor={false} playing={false} size={size} style={[HEAD_STYLE, style]} accessibilityLabel={hatById(hat)?.name ?? 'No hat'} />;
}
/** The frame already has room for the hat; nothing may stick out of it. */
const HEAD_STYLE = { overflow: 'hidden' } as const;

const hatsAway = ({ next, toNext }: HatProgress) => (next ? `${toNext === 1 ? 'One dare' : `${toNext} dares`} to the ${next.name.toLowerCase()}` : 'Every hat is yours already');

/** The day's dare inside the day's card: short, because the start button is waiting. */
export function DareLine({ today, busy, onConfirm, style }: { today: DareToday; busy?: boolean; onConfirm: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { state, dare, hats } = today;
  if (state === 'missed') return null;
  const done = state === 'done';
  const ask = state === 'ask';
  // Everybody with a hat knows where hats come from; what is worth saying then is that the next one is close.
  const caption = state === 'open' ? 'Finish the other parts today and it counts.' : ask ? null : done || hats.unlocked.length === 0 || hats.toNext === 1 ? hatsAway(hats) : null;
  return (
    <View style={[styles.line, style]}>
      <Icon name={done ? 'check' : 'dare'} size={18} color={colors.accent} strokeWidth={2.4} />
      <View style={styles.flex}>
        <Text style={styles.lineText}>
          <Text style={styles.lineLead}>{done ? 'Dare done. ' : ask ? 'Did you? ' : 'Dare: '}</Text>
          {done ? null : dare.text}
        </Text>
        {caption ? <Text style={styles.how}>{caption}</Text> : null}
      </View>
      {ask ? <Button title="I did it" size="sm" loading={busy} onPress={onConfirm} /> : null}
    </View>
  );
}

/** How far the next hat is, in dares. */
export function HatRoad({ hats, style }: { hats: HatProgress; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  if (!hats.next) return <Text style={[styles.how, style]}>Every hat is yours. There is no thirteenth hat.</Text>;
  const from = hats.unlocked[hats.unlocked.length - 1]?.from ?? 0;
  return (
    <View style={[styles.road, style]}>
      <ProgressBar progress={Math.max(0.04, 1 - hats.toNext / (hats.next.from - from))} style={styles.flex} />
      <Text style={styles.how}>{hatsAway(hats)}</Text>
    </View>
  );
}

const DARE_TITLE: Record<DareOutcome['state'], string> = { done: 'Dare done', ask: 'Did you do the dare?', missed: 'Dare missed', open: 'The dare is still on' };

/** How the dare of the day went. The app keeps the score where it can; for the rest it takes your word. */
export function DareResult({ outcome, hats, busy, onConfirm }: { outcome: DareOutcome; hats: HatProgress; busy?: boolean; onConfirm: () => void }) {
  const styles = useStyles();
  const { state, dare } = outcome;
  const done = state === 'done';
  return (
    <Card accent={done || state === 'ask' ? colors.accent : undefined}>
      <View style={styles.dareHead}>
        <Icon name={done ? 'check' : 'dare'} size={18} color={state === 'missed' ? colors.textMuted : colors.accent} strokeWidth={2.4} />
        <Text style={styles.dareTitle}>{DARE_TITLE[state]}</Text>
      </View>
      <Text style={styles.dareText}>{dare.text}</Text>
      {state === 'ask' ? (
        <>
          <Button title="I did it" icon="check" loading={busy} onPress={onConfirm} style={styles.confirm} />
          <Text style={[styles.how, styles.centered]}>No witnesses needed. The monster saw everything.</Text>
        </>
      ) : done ? (
        <HatRoad hats={hats} style={styles.under} />
      ) : (
        <Text style={[styles.how, styles.under]}>{state === 'open' ? 'Finish the other parts today and it counts.' : 'There is a new one tomorrow.'}</Text>
      )}
    </Card>
  );
}

/** A dare too many: somebody's head is not bald any more. */
export function NewHat({ hat, after }: { hat: Hat; after: number | null }) {
  const styles = useStyles();
  const worn = useSettings((s) => s.hat);
  const on = worn === hat.id;
  const wear = () => {
    playSound('pop');
    haptic('success');
    void saveDeviceSettings({ hat: hat.id });
  };
  return (
    <Card accent={colors.pb} style={styles.newHat}>
      <Drop after={after} sound="pb" style={styles.hatStage}>
        <HatHead hat={hat.id} size={104} />
      </Drop>
      <View style={styles.flex}>
        <Text style={styles.title}>New hat: {hat.name.toLowerCase()}</Text>
        <Text style={styles.hatLine}>{hat.line}</Text>
        <Button title={on ? 'Wearing it' : 'Wear it'} size="sm" variant={on ? 'secondary' : 'primary'} icon={on ? 'check' : 'hat'} disabled={on} onPress={wear} style={styles.wear} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  medals: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  medal: { alignItems: 'center', gap: 2, minWidth: 62 },
  goal: { ...typography.caption, fontFamily: fonts.semibold, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  goalWon: { color: colors.text },
  title: { ...typography.subheading, color: colors.text },
  haul: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm + 2 },
  found: { alignItems: 'center', width: 140 },
  foundMany: { width: 98 },
  cell: { alignItems: 'center', paddingVertical: spacing.sm },
  count: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm + 4 },
  counted: { alignItems: 'center' },
  stickerName: { ...typography.callout, fontFamily: fonts.semibold, color: colors.text, textAlign: 'center', marginTop: 4 },
  how: { ...typography.caption, color: colors.textSecondary },
  middle: { textAlign: 'center' },
  centered: { textAlign: 'center', marginTop: spacing.sm },
  under: { marginTop: spacing.sm + 2 },
  road: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 9, paddingHorizontal: 12, borderRadius: radius.md + 2, backgroundColor: withAlpha(colors.background, 0.4) },
  lineText: { ...typography.callout, color: colors.text },
  lineLead: { fontFamily: fonts.semibold, color: colors.accent },
  dareHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dareTitle: { ...typography.subheading, color: colors.text },
  dareText: { ...typography.body, color: colors.textSecondary, marginTop: 4 },
  confirm: { marginTop: spacing.md },
  newHat: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  hatStage: { borderRadius: radius.lg, backgroundColor: withAlpha(colors.pb, 0.12), padding: 6 },
  hatLine: { ...typography.callout, color: colors.textSecondary, marginTop: 2 },
  wear: { alignSelf: 'flex-start', marginTop: spacing.sm + 2 },
}));
