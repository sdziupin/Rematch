import React, { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Medal } from '../domain/medals';
import { colors, readable } from '../theme';
import { useThemeStore } from '../theme/themeStore';

/** Printed metal: the same on every theme. */
export const METAL: Record<Medal, { face: string; shade: string; ink: string }> = {
  gold: { face: '#FFCB3F', shade: '#D9931A', ink: '#6B4300' },
  silver: { face: '#D9DFEA', shade: '#97A2B8', ink: '#414B60' },
  bronze: { face: '#E59B62', shade: '#AE622F', ink: '#5B2C0E' },
};
export const MEDAL_NAME: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

/** The step of the podium, so nobody has to tell metals apart by colour. */
const PLACE: Record<Medal, string> = {
  gold: 'M43 55 53 47V79',
  silver: 'M40 56C40 43 60 43 60 56 60 64 41 70 40 79H61',
  bronze: 'M40 48H58L48 60C63 58 63 80 48 80 44 80 41 78 39 75',
};

/** The medal itself, in a box of 100. Goes inside an Svg. */
export function MedalPaths({ medal }: { medal: Medal }) {
  const m = METAL[medal];
  const ink = '#141218';
  return (
    <>
      <Path d="M22 6H44L58 38 40 44ZM78 6H56L42 38 60 44Z" fill="#5C6BE8" stroke={ink} strokeWidth={6} strokeLinejoin="round" />
      <Path d="M22 6H33L48 41 40 44Z" fill="#8A97FF" />
      <Circle cx="50" cy="63" r="31" fill={m.shade} stroke={ink} strokeWidth={6} />
      <Circle cx="51.5" cy="61.5" r="26" fill={m.face} />
      <Path d={PLACE[medal]} stroke={m.ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  );
}

/** A medal in the ink-and-flat-colour style of everything else. Without one, the empty place where it would hang. */
export const MedalMark = memo(function MedalMark({ medal, size = 28, won = true, next = false, style }: { medal: Medal; size?: number; /** False: still to be won. */ won?: boolean; /** The one to go for now: its outline is in its own metal. */ next?: boolean; style?: StyleProp<ViewStyle> }) {
  useThemeStore((s) => s.version);
  const m = METAL[medal];
  const outline = next ? readable(m.face) : colors.textMuted;
  // Dashes this small are dust.
  const small = size < 24;
  return (
    <View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel={`${MEDAL_NAME[medal]} medal${won ? '' : ', not won yet'}`}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {won ? (
          <MedalPaths medal={medal} />
        ) : (
          <>
            <Circle cx="50" cy="63" r="30" fill="none" stroke={outline} strokeWidth={small ? 7 : 5} strokeDasharray={small ? undefined : '9 9'} />
            <Path d={PLACE[medal]} stroke={outline} strokeWidth={small ? 9 : 7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        )}
      </Svg>
    </View>
  );
});
