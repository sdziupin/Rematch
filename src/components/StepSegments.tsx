import React from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, makeStyles } from '../theme';
import { useFillStyle } from './motion';

function Segment({ progress }: { progress: number }) {
  const styles = useStyles();
  const fill = useFillStyle(progress);
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

/**
 * Workout progress, one segment per movement and a wider gap between rounds. Segments fill
 * as movements finish; a timed movement fills with its clock.
 */
export function StepSegments({ done, total, current, perRound }: { done: number; total: number; current: number; perRound: number[] }) {
  const styles = useStyles();
  const groups = perRound.reduce((a, b) => a + b, 0) === total ? perRound : [total];
  let index = 0;
  return (
    <View style={styles.row} accessibilityLabel={`${done} of ${total} movements done`}>
      {groups.map((count, g) => (
        <View key={g} style={[styles.group, { flex: count }]}>
          {Array.from({ length: count }, () => {
            const i = index++;
            return <Segment key={i} progress={i < done ? 1 : i === done ? current : 0} />;
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: 8, marginTop: 16 },
  group: { flexDirection: 'row', gap: 2 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surfaceHover, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
}));
