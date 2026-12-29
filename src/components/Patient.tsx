import React, { useMemo } from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { PATIENT, PATIENT_BOX, SPOTS, areaAt, wrapsFor } from '../animation/patient';
import { costumeTones } from '../animation/costume';
import { HAT_RISE } from '../animation/hats';
import { sceneAt } from '../animation/scene';
import { GROUND_Y } from '../animation/skeleton';
import type { Area } from '../domain/athlete';
import { useSettings } from '../store/settingsStore';
import { colors } from '../theme';
import { useThemeStore } from '../theme/themeStore';
import { ShapePaths } from './ExerciseAnimation';

/** Where the press landed. The web reports it under another name. */
function pressedAt(e: GestureResponderEvent): { x: number; y: number } | null {
  const n = e.nativeEvent as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number };
  const x = n.locationX ?? n.offsetX;
  const y = n.locationY ?? n.offsetY;
  return x === undefined || y === undefined ? null : { x, y };
}

/**
 * Point at what needs care and the hero gets it wrapped. A picture of the list next to it: screen
 * readers get the list.
 */
export function Patient({ areas, onToggle, height = 320 }: { areas: readonly Area[]; onToggle: (area: Area) => void; height?: number }) {
  const accent = useThemeStore((s) => s.accent);
  const version = useThemeStore((s) => s.version);
  const hat = useSettings((s) => s.hat);
  // `colors` is rewritten in place, so the theme version stands in for it.
  const tones = useMemo(() => costumeTones(accent, colors, hat), [accent, version, hat]);
  const hero = useMemo(() => sceneAt(PATIENT, 0, { offset: 0, hat }), [hat]);
  const wraps = useMemo(() => wrapsFor(areas), [areas]);
  const b = PATIENT_BOX;
  const scale = height / b.height;
  const over = hat ? HAT_RISE[hat] : 0;
  const width = b.width * scale;

  const press = (e: GestureResponderEvent) => {
    const p = pressedAt(e);
    const area = p && areaAt({ x: b.x + p.x / scale, y: b.y + p.y / scale });
    if (area) onToggle(area);
  };

  return (
    <Pressable onPress={press} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden tabIndex={-1} style={{ width, height }}>
      <View pointerEvents="none">
        <Svg width={width} height={height + over * scale} viewBox={`${b.x} ${b.y - over} ${b.width} ${b.height + over}`} style={over ? { marginTop: -over * scale } : undefined}>
          <Ellipse cx={50} cy={GROUND_Y + 0.4} rx={22} ry={2.6} fill={tones.stage} />
          <ShapePaths shapes={hero} tones={tones} />
          <ShapePaths shapes={wraps} tones={tones} />
          {(Object.keys(SPOTS) as Area[])
            .filter((a) => !areas.includes(a))
            .flatMap((a) => SPOTS[a].map((p, i) => <Circle key={`${a}${i}`} cx={p.x} cy={p.y} r={1.7} fill={tones.white} stroke={tones.ink} strokeWidth={0.9} />))}
        </Svg>
      </View>
    </Pressable>
  );
}
