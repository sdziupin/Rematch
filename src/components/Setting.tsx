import React from 'react';
import { Platform, Switch, View } from 'react-native';
import { colors, makeStyles, spacing, typography } from '../theme';
import { Text } from './Text';

/** One switch in a group of settings, with a line on what it does. */
export function Setting({ label, hint, value, onChange, disabled, last }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; last?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.setting, last && styles.last]}>
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.surfaceHover }}
        ios_backgroundColor={colors.surfaceHover}
        thumbColor={value ? colors.onAccent : colors.scheme === 'light' ? '#FFFFFF' : colors.textSecondary}
        // In the browser the knob is taller than its track, so it has to stand out from the card as well.
        {...(Platform.OS === 'web' ? { activeThumbColor: colors.text } : null)}
        accessibilityLabel={label}
        accessibilityHint={hint}
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  last: { borderBottomWidth: 0 },
  label: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.caption, color: colors.textSecondary, flex: 1, marginTop: 1 },
}));
