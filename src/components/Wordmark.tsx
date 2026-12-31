import React from 'react';
import { View } from 'react-native';
import { colors, fonts, makeStyles } from '../theme';
import { Text } from './Text';

/** The REMATCH wordmark: two offset marks (you and past you) and the name. */
export function Wordmark({ size = 18, short }: { size?: number; /** Only the marks, where the name does not fit. */ short?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.wordmark} accessibilityRole="header" accessibilityLabel="REMATCH">
      <View style={{ width: size, height: size }}>
        <View style={[styles.markBack, { width: size * 0.62, height: size * 0.62, borderRadius: size * 0.31 }]} />
        <View style={[styles.markFront, { width: size * 0.62, height: size * 0.62, borderRadius: size * 0.31 }]} />
      </View>
      {short ? null : <Text style={[styles.brand, { fontSize: size, lineHeight: size * 1.2 }]}>REMATCH</Text>}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  markBack: { position: 'absolute', right: 0, bottom: 0, borderWidth: 1.5, borderColor: colors.textMuted },
  markFront: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.accent },
  brand: { fontFamily: fonts.display, letterSpacing: 1.2, color: colors.text },
}));
