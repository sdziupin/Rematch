import React from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius, spacing, withAlpha, makeStyles } from '../theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './motion';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** The least a fingertip needs. */
const TARGET = 44;
const HEIGHT: Record<Size, number> = { sm: 36, md: 48, lg: 56 };
const FONT: Record<Size, number> = { sm: 13.5, md: 15, lg: 16 };

export function Button({ title, onPress, variant = 'primary', size = 'md', disabled, loading, icon, style, accessibilityLabel, accessibilityHint }: ButtonProps) {
  const styles = useStyles();
  const bg = variant === 'primary' ? colors.accent : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.surfaceRaised : 'transparent';
  const textColor =
    variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.text : variant === 'outline' ? colors.text : variant === 'ghost' ? colors.textSecondary : colors.text;
  const inactive = disabled || loading;
  return (
    <PressableScale
      scaleTo={size === 'sm' ? 0.96 : 0.975}
      hitSlop={Math.max(0, (TARGET - HEIGHT[size]) / 2)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      aria-disabled={!!inactive}
      aria-busy={!!loading}
      onPress={onPress}
      disabled={inactive}
      style={(state) => {
        const hovered = state.hovered && !inactive;
        const hoverBg =
          variant === 'ghost' || variant === 'outline'
            ? withAlpha(colors.text, 0.06)
            : variant === 'secondary'
              ? colors.surfaceHover
              : withAlpha(bg, 0.9);
        return [
          styles.base,
          { minHeight: HEIGHT[size], backgroundColor: hovered ? hoverBg : bg, opacity: inactive ? 0.45 : 1 },
          variant === 'outline' && styles.outline,
          variant === 'secondary' && styles.secondary,
          state.pressed && styles.pressed,
          style,
        ];
      }}
    >
      <View style={[styles.edge, size === 'sm' && styles.edgeSmall]} />
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} color={textColor} strokeWidth={2} />}
          <Text style={[styles.text, { fontSize: FONT[size], color: textColor }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
            {title}
          </Text>
        </View>
      )}
      <View style={[styles.edge, size === 'sm' && styles.edgeSmall]} />
    </PressableScale>
  );
}

interface IconButtonProps {
  icon: IconName;
  onPress: () => void;
  label: string;
  size?: number;
  color?: string;
  background?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Round icon-only button with a 48 pt minimum touch target. */
export function IconButton({ icon, onPress, label, size = 48, color = colors.text, background = colors.surfaceRaised, disabled, style }: IconButtonProps) {
  const styles = useStyles();
  return (
    <PressableScale
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={Math.max(0, (48 - size) / 2)}
      style={(state) => [
        styles.iconButton,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: state.hovered ? colors.surfaceHover : background,
          opacity: disabled ? 0.4 : 1,
        },
        state.pressed && styles.pressed,
        style,
      ]}
    >
      <Icon name={icon} size={Math.round(size * 0.42)} color={color} strokeWidth={2} />
    </PressableScale>
  );
}

const useStyles = makeStyles(() => ({
  base: {
    flexDirection: 'row',
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  secondary: { borderWidth: 1, borderColor: colors.border },
  outline: { borderWidth: 1, borderColor: colors.borderStrong },
  // The room at the ends goes to the label before the label is cut.
  edge: { width: spacing.lg - 4, flexShrink: 1e6 },
  edgeSmall: { width: 10 },
  pressed: { opacity: 0.86 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  text: { fontFamily: fonts.semibold, letterSpacing: -0.15, flexShrink: 1 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
}));
