import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { HATS, hatById, hatsFor, type Hat, type HatId } from '../content/hats';
import { haptic, playSound } from '../services/cues';
import { saveDeviceSettings } from '../services/deviceSettings';
import { useSettings } from '../store/settingsStore';
import { colors, fonts, makeStyles, radius, spacing, typography, withAlpha } from '../theme';
import { FocusLines } from './Arena';
import { HeroFigure } from './ExerciseAnimation';
import { Icon } from './Icon';
import { HatHead, HatRoad } from './Rewards';
import { Text } from './Text';

const TILE = 56;

/** Everything the hero owns for the head. A hat that is still to be earned can be tried on, not worn. */
export function Wardrobe({ dares }: { dares: number }) {
  const styles = useStyles();
  const worn = useSettings((s) => s.hat);
  const [trying, setTrying] = useState<HatId | null>(null);
  const hats = hatsFor(dares);
  const hat = hatById(trying ?? worn);
  // Deleting a result can take its dare away, but never a hat off somebody's head.
  const isLocked = (h: Hat | null) => !!h && h.from > dares && h.id !== worn;
  const missing = hat && isLocked(hat) ? hat.from - dares : 0;

  const pick = (id: HatId | null) => {
    const locked = isLocked(hatById(id));
    haptic('light');
    setTrying(locked ? id : null);
    if (locked || id === worn) return;
    playSound('pop');
    void saveDeviceSettings({ hat: id });
  };

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <FocusLines color={colors.accent} x={22} y={52} inner={22} opacity={colors.scheme === 'light' ? 0.09 : 0.06} />
        <HeroFigure act="idle" size={148} hat={hat?.id ?? null} style={styles.hero} />
        <View style={styles.flex} accessible accessibilityLiveRegion="polite">
          <Text style={styles.name}>{hat ? hat.name : 'No hat'}</Text>
          <Text style={styles.line}>{hat ? hat.line : 'Aerodynamic. Low maintenance.'}</Text>
          <Text style={[styles.state, missing > 0 && { color: colors.textMuted }]}>
            {missing > 0 ? `Only trying it on. ${missing === 1 ? 'One more dare' : `${missing} more dares`} and it is yours.` : hat ? 'On your head right now.' : 'Every daily dare gets you closer to one.'}
          </Text>
        </View>
      </View>
      <View style={styles.hats} accessibilityRole="radiogroup" accessibilityLabel="Hats">
        {[null, ...HATS].map((h) => {
          const id = h?.id ?? null;
          const locked = isLocked(h);
          const on = !trying && worn === id;
          return (
            <Pressable
              key={id ?? 'none'}
              onPress={() => pick(id)}
              accessibilityRole="radio"
              aria-checked={on}
              accessibilityLabel={h ? `${h.name}${locked ? `, needs ${h.from} ${h.from === 1 ? 'dare' : 'dares'}` : ''}` : 'No hat'}
              style={(st) => [styles.tile, on && styles.tileOn, trying !== null && trying === id && styles.tileTrying, st.pressed && styles.pressed]}
            >
              <HatHead hat={id} size={locked ? 40 : 46} style={locked ? styles.locked : undefined} />
              {h && locked ? (
                <View style={styles.price}>
                  <Icon name="dare" size={11} color={colors.textMuted} strokeWidth={2.4} />
                  <Text style={styles.priceText}>{h.from}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <HatRoad hats={hats} style={styles.road} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  card: { marginTop: spacing.lg, borderRadius: radius.xl + 4, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden', paddingBottom: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md, padding: spacing.md, paddingBottom: spacing.sm, overflow: 'hidden', backgroundColor: withAlpha(colors.accent, 0.05) },
  // Room for a hat that is taller than the frame.
  hero: { marginTop: 14, marginLeft: -10 },
  name: { ...typography.heading, color: colors.text },
  line: { ...typography.callout, color: colors.textSecondary, marginTop: 2 },
  state: { ...typography.caption, color: colors.accent, marginTop: spacing.sm },
  hats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md - 4 },
  tile: { width: TILE, height: TILE + 8, borderRadius: radius.lg, borderWidth: 2, borderColor: 'transparent', backgroundColor: withAlpha(colors.text, 0.06), alignItems: 'center', justifyContent: 'center' },
  tileOn: { borderColor: colors.accent },
  tileTrying: { borderColor: colors.borderStrong },
  pressed: { opacity: 0.7 },
  locked: { opacity: 0.3 },
  price: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: -1 },
  priceText: { fontFamily: fonts.display, fontSize: 11, lineHeight: 14, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  road: { marginTop: spacing.md, marginHorizontal: spacing.md },
}));
