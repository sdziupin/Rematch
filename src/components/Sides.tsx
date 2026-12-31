import React, { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { sideName, type Side } from '../domain/sides';
import { colors, fonts, makeStyles, radius, typography } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';

/** Turns a drawing round to its other side, the way a card is turned over. */
export function Flip({ mirrored, children, style }: { mirrored: boolean; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const turn = useSharedValue(mirrored ? -1 : 1);
  useEffect(() => {
    turn.value = withTiming(mirrored ? -1 : 1, { duration: 440, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [mirrored, turn]);
  // Never quite zero: a view without any width cannot always be drawn again.
  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.abs(turn.value) < 0.02 ? 0.02 : turn.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Both sides of a one-sided movement: which one is done, which one is working. */
export function SidePips({ exerciseId, side, changing = false, style }: { exerciseId: string; side: Side; /** On the way from the first to the second. */ changing?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const tone = changing ? colors.rest : colors.accent;
  return (
    <View style={[styles.pips, style]} accessible accessibilityLabel={changing ? `Next side: ${sideName(exerciseId, side)}` : `${sideName(exerciseId, side)}, side ${side} of 2`}>
      {([1, 2] as const).map((n) => {
        const on = n === side;
        const done = n < side;
        return (
          <View key={n} style={[styles.pip, on && { borderColor: tone }]}>
            {done ? <Icon name="check" size={12} color={colors.textMuted} strokeWidth={2.6} /> : <View style={[styles.dot, { backgroundColor: on ? tone : colors.borderStrong }]} />}
            <Text style={[styles.pipText, on && styles.pipOn]} numberOfLines={1}>
              {sideName(exerciseId, n)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  pips: { flexDirection: 'row', gap: 6, marginTop: 6 },
  pip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 26, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.border, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pipText: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  pipOn: { fontFamily: fonts.semibold, color: colors.text },
}));
