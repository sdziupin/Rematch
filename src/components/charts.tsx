import React, { useState } from 'react';
import { Platform, Text, useWindowDimensions, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import type { HeatmapCell, WeekBucket } from '../domain/stats';
import { dayLabel, weekLabel } from '../domain/utils';
import { colors, typography, withAlpha, makeStyles } from '../theme';

// ---------------------------------------------------------------------------
// Progress ring
// ---------------------------------------------------------------------------

export { ProgressRing } from './motion';

// ---------------------------------------------------------------------------
// What the two calendars share
// ---------------------------------------------------------------------------

/** Title of a chart, and what the picked part of it says. */
export function ChartHeader({ title, note }: { title: string; note?: string }) {
  const styles = useChartStyles();
  // Side by side they need more room than the smallest phones have.
  const stacked = useWindowDimensions().width < 360;
  return (
    <View style={stacked ? styles.headerStacked : styles.header}>
      <Text style={styles.title}>{title}</Text>
      {note ? (
        <Text style={styles.note} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const sessions = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;
const monthOf = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short' });

/** Months under or over a row of weeks: named where one begins, unless the next name would run into it. */
function monthLabels(starts: number[], roomy: number): { i: number; text: string }[] {
  const out: { i: number; text: string }[] = [];
  starts.forEach((ts, i) => {
    if (i > 0 && new Date(starts[i - 1]).getMonth() === new Date(ts).getMonth()) return;
    if (out.length && i - out[out.length - 1].i < roomy) out.pop();
    out.push({ i, text: monthOf(ts) });
  });
  return out;
}

/**
 * A finger, a mouse or a screen reader moves over the parts of a chart. The parts are too small to
 * hit one by one, so the whole chart listens and works out which one is meant.
 */
function Pickable({ at, steps, onMove, onStep, label, value, children, style }: { at: number | null; steps: number; onMove: (x: number, y: number) => void; onStep: (by: number) => void; label: string; value: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const hover = Platform.OS === 'web' ? { onPointerMove: (e: { nativeEvent: { offsetX?: number; offsetY?: number } }) => onMove(e.nativeEvent.offsetX ?? 0, e.nativeEvent.offsetY ?? 0) } : null;
  const touch = (e: GestureResponderEvent) => onMove(e.nativeEvent.locationX, e.nativeEvent.locationY);
  return (
    <View
      style={style}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={steps - 1}
      aria-valuenow={at ?? steps - 1}
      aria-valuetext={value}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onStartShouldSetResponder={() => true}
      // The page still scrolls: a finger that moves up or down is taken over by it.
      onResponderTerminationRequest={() => true}
      onResponderGrant={touch}
      onResponderMove={touch}
      {...(hover as object)}
    >
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Activity heatmap
// ---------------------------------------------------------------------------

const CELL_GAP = 3;
const DAY_COLUMN = 18;
const MONTH_ROW = 17;

/** One square per day, a column per week. */
export function Heatmap({ title, note, columns }: { title: string; note?: string; columns: HeatmapCell[][] }) {
  const styles = useChartStyles();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const color = colors.accent;
  const days = columns.flat();
  const last = days.filter((d) => !d.future).length - 1;
  const cell = Math.min(20, Math.floor((width - DAY_COLUMN + CELL_GAP) / columns.length) - CELL_GAP);
  const pitch = cell + CELL_GAP;
  const shade = (count: number) => (count === 0 ? colors.surfaceRaised : withAlpha(color, count >= 3 ? 1 : count === 2 ? 0.68 : 0.38));
  const picked = at === null ? null : days[at];
  const say = (d: HeatmapCell) => `${dayLabel(d.day)} · ${d.count ? sessions(d.count) : 'rested'}`;
  const pick = (i: number) => setAt(Math.max(0, Math.min(last, i)));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ChartHeader title={title} note={picked ? say(picked) : note} />
      {cell > 0 ? (
        <Pickable
          at={at}
          steps={last + 1}
          onMove={(x, y) => {
            const col = Math.floor((x - DAY_COLUMN) / pitch);
            const row = Math.floor((y - MONTH_ROW) / pitch);
            if (col >= 0 && col < columns.length && row >= 0 && row < 7) pick(col * 7 + row);
          }}
          onStep={(by) => pick((at ?? last) + (at === null ? 0 : by))}
          label={`Training calendar: ${sessions(total)} in ${columns.length} weeks. Swipe up or down to go through the days.`}
          value={picked ? say(picked) : (note ?? '')}
        >
          <Svg width={DAY_COLUMN + columns.length * pitch} height={MONTH_ROW + 7 * pitch}>
            {monthLabels(columns.map((c) => c[0].day), 2).map(({ i, text }) => (
              <SvgText key={i} x={DAY_COLUMN + i * pitch} y={10} fontSize={11} fill={colors.textMuted} fontFamily="Inter_500Medium">
                {text}
              </SvgText>
            ))}
            {[0, 2, 4, 6].map((row) => (
              <SvgText key={row} x={0} y={MONTH_ROW + row * pitch + cell / 2 + 3.5} fontSize={10} fill={colors.textMuted} fontFamily="Inter_500Medium">
                {new Date(columns[0][row].day).toLocaleDateString('en-US', { weekday: 'narrow' })}
              </SvgText>
            ))}
            {columns.map((col, x) =>
              col.map((d, y) => {
                const i = x * 7 + y;
                const ring = i === at ? colors.text : i === last ? colors.textMuted : null;
                return d.future ? null : (
                  <Rect
                    key={i}
                    x={DAY_COLUMN + x * pitch + (ring ? 0.75 : 0)}
                    y={MONTH_ROW + y * pitch + (ring ? 0.75 : 0)}
                    width={cell - (ring ? 1.5 : 0)}
                    height={cell - (ring ? 1.5 : 0)}
                    rx={cell * 0.28}
                    fill={shade(d.count)}
                    stroke={ring ?? undefined}
                    strokeWidth={ring ? 1.5 : 0}
                  />
                );
              }),
            )}
          </Svg>
        </Pickable>
      ) : (
        <View style={{ height: 130 }} />
      )}
      <View style={styles.scale} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {['0', '1', '2', '3+'].map((label, count) => (
          <View key={label} style={styles.scaleStep}>
            <View style={[styles.swatch, { backgroundColor: shade(count) }]} />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
        <Text style={styles.legendText}>a day</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Weekly bars
// ---------------------------------------------------------------------------

const PLOT = 104;
/** Room for the number on top of a bar, and for the months below. */
const CAP = 20;
const AXIS = 20;

/** Sessions per week against the goal. */
export function WeeklyBars({ title, weeks, goal }: { title: string; weeks: WeekBucket[]; goal: number }) {
  const styles = useChartStyles();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const color = colors.accent;
  const last = weeks.length - 1;
  const shown = Math.min(at ?? last, last);
  const max = Math.max(goal, ...weeks.map((w) => w.count), 1);
  const band = width / Math.max(1, weeks.length);
  const barW = Math.min(20, Math.max(8, Math.round(band * 0.6)));
  const top = (count: number) => CAP + PLOT - (count / max) * PLOT;
  const say = (i: number) => (i === last ? `This week · ${weeks[i].count} of ${goal}` : `${weekLabel(weeks[i].weekStart)} · ${weeks[i].count} of ${goal}`);
  const pick = (i: number) => setAt(Math.max(0, Math.min(last, i)));
  return (
    <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ChartHeader title={title} note={say(shown)} />
      {width > 0 ? (
        <Pickable at={at} steps={weeks.length} onMove={(x) => pick(Math.floor(x / band))} onStep={(by) => pick(shown + by)} label={`Sessions per week for ${weeks.length} weeks. Swipe up or down to go through them.`} value={say(shown)}>
          <Svg width={width} height={CAP + PLOT + AXIS}>
            <Rect x={shown * band} y={0} width={band} height={CAP + PLOT} rx={6} fill={colors.surfaceRaised} />
            {weeks.map((w, i) => {
              if (!w.count) return null;
              const x = i * band + (band - barW) / 2;
              const y = top(w.count);
              const r = Math.min(4, (CAP + PLOT - y) / 2);
              return <Path key={w.weekStart} d={`M${x} ${CAP + PLOT}V${y + r}q0 ${-r} ${r} ${-r}h${barW - 2 * r}q${r} 0 ${r} ${r}V${CAP + PLOT}Z`} fill={w.count >= goal ? color : withAlpha(color, 0.45)} />;
            })}
            <Line x1={0} y1={CAP + PLOT} x2={width} y2={CAP + PLOT} stroke={colors.borderStrong} strokeWidth={1} />
            <Line x1={0} y1={top(goal)} x2={width} y2={top(goal)} stroke={colors.textSecondary} strokeWidth={1.5} strokeDasharray="6 4" />
            <SvgText x={shown * band + band / 2} y={Math.min(top(weeks[shown].count), CAP + PLOT) - 6} fontSize={13} fill={colors.text} stroke={colors.surfaceRaised} strokeWidth={weeks[shown].count === goal ? 0 : 3} fontFamily="Inter_600SemiBold" textAnchor="middle">
              {weeks[shown].count}
            </SvgText>
            <SvgText x={shown * band + band / 2} y={Math.min(top(weeks[shown].count), CAP + PLOT) - 6} fontSize={13} fill={colors.text} fontFamily="Inter_600SemiBold" textAnchor="middle">
              {weeks[shown].count}
            </SvgText>
            {monthLabels(weeks.map((w) => w.weekStart), 2).map(({ i, text }) => (
              <SvgText key={i} x={i * band + (band - barW) / 2} y={CAP + PLOT + 15} fontSize={11} fill={colors.textMuted} fontFamily="Inter_500Medium">
                {text}
              </SvgText>
            ))}
          </Svg>
        </Pickable>
      ) : (
        <View style={{ height: CAP + PLOT + AXIS }} />
      )}
      <View style={styles.scale} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.goalMark} />
        <Text style={styles.legendText}>Goal, {goal} a week</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Trend line
// ---------------------------------------------------------------------------

/**
 * Score history. For time scores the axis is flipped so "up" always means better.
 */
export function TrendChart({ values, lowerIsBetter, width = 300, height = 120, color = colors.accent, format }: { values: number[]; lowerIsBetter: boolean; width?: number; height?: number; color?: string; format: (v: number) => string }) {
  const chartStyles = useChartStyles();
  if (values.length === 0) return null;
  const pad = 14;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (values.length === 1 ? width / 2 : pad + (i / (values.length - 1)) * (width - pad * 2));
  const y = (v: number) => {
    const norm = (v - min) / span;
    return pad + (lowerIsBetter ? norm : 1 - norm) * (height - pad * 2);
  };
  const bestIdx = values.indexOf(lowerIsBetter ? min : max);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <View>
      <Svg width={width} height={height}>
        <Line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke={colors.borderStrong} strokeDasharray="2 6" />
        <Line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke={colors.borderStrong} strokeDasharray="2 6" />
        {values.length > 1 && <Polyline points={points} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
        {values.map((v, i) => (
          <Circle key={i} cx={x(i)} cy={y(v)} r={i === bestIdx ? 5 : 3} fill={i === bestIdx ? colors.pb : colors.background} stroke={i === bestIdx ? colors.pb : color} strokeWidth={2} />
        ))}
      </Svg>
      <View style={chartStyles.legend}>
        <Text style={chartStyles.legendText}>First {format(values[0])}</Text>
        <Text style={[chartStyles.legendText, { color: colors.pb }]}>Best {format(values[bestIdx])}</Text>
        <Text style={chartStyles.legendText}>Latest {format(values[values.length - 1])}</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Body map
// ---------------------------------------------------------------------------

type Shape = { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number };

const pair = (cx: number, cy: number, rx: number, ry: number): Shape[] => [
  { kind: 'ellipse', cx: 50 - cx, cy, rx, ry },
  { kind: 'ellipse', cx: 50 + cx, cy, rx, ry },
];

const FRONT: Record<string, Shape[]> = {
  shoulders: pair(19, 45, 6.5, 6),
  chest: pair(8.5, 54, 8, 6.5),
  biceps: pair(25, 66, 4.2, 8),
  forearms: pair(28.5, 87, 3.6, 9),
  abs: [{ kind: 'rect', x: 44, y: 62, w: 12, h: 30, r: 4 }],
  obliques: pair(11, 78, 3.6, 10),
  hip_flexors: pair(7, 98, 4, 4),
  quads: pair(8.5, 122, 6.5, 16),
  adductors: pair(2.6, 114, 2.4, 9),
  calves: pair(8.5, 160, 4.5, 12),
};

const BACK: Record<string, Shape[]> = {
  upper_back: [{ kind: 'rect', x: 40, y: 38, w: 20, h: 16, r: 6 }],
  shoulders: pair(19, 45, 6.5, 6),
  triceps: pair(25, 66, 4.2, 8),
  forearms: pair(28.5, 87, 3.6, 9),
  lats: pair(10, 66, 6, 11),
  lower_back: [{ kind: 'rect', x: 44, y: 78, w: 12, h: 14, r: 4 }],
  glutes: pair(7, 104, 7, 7.5),
  hamstrings: pair(8.5, 128, 6, 14),
  calves: pair(8.5, 160, 5, 12),
};

function Silhouette() {
  const body = colors.surfaceRaised;
  return (
    <G>
      <Circle cx={50} cy={17} r={10} fill={body} />
      <Rect x={46} y={26} width={8} height={8} fill={body} />
      <Rect x={30} y={36} width={40} height={60} rx={14} fill={body} />
      <Rect x={18} y={40} width={11} height={56} rx={5.5} fill={body} transform="rotate(6 23 40)" />
      <Rect x={71} y={40} width={11} height={56} rx={5.5} fill={body} transform="rotate(-6 77 40)" />
      <Rect x={34} y={92} width={14} height={86} rx={7} fill={body} />
      <Rect x={52} y={92} width={14} height={86} rx={7} fill={body} />
    </G>
  );
}

function MuscleShapes({ map, load, color }: { map: Record<string, Shape[]>; load: Record<string, number>; color: string }) {
  return (
    <G>
      {Object.entries(map).flatMap(([muscle, shapes]) =>
        shapes.map((s, i) => {
          const v = load[muscle] ?? 0;
          const fill = v > 0 ? withAlpha(color, 0.25 + 0.75 * v) : withAlpha(colors.textMuted, 0.16);
          return s.kind === 'ellipse' ? (
            <Ellipse key={`${muscle}${i}`} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={fill} />
          ) : (
            <Rect key={`${muscle}${i}`} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={fill} />
          );
        }),
      )}
    </G>
  );
}

/** Front and back muscle map. `load` maps muscle ids to 0–1. */
export function BodyMap({ load, height = 220, color = colors.accent, labels = true }: { load: Record<string, number>; height?: number; color?: string; labels?: boolean }) {
  const chartStyles = useChartStyles();
  const width = height / 2;
  const trained = Object.entries(load)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m.replace(/_/g, ' '));
  return (
    <View style={chartStyles.bodyRow} accessible accessibilityLabel={trained.length ? `Muscles worked: ${trained.join(', ')}` : 'No muscles worked yet'}>
      {(['front', 'back'] as const).map((side) => (
        <View key={side} style={chartStyles.bodyCol}>
          <Svg width={width} height={height} viewBox="0 0 100 200">
            <Silhouette />
            <MuscleShapes map={side === 'front' ? FRONT : BACK} load={load} color={color} />
          </Svg>
          {labels && <Text style={chartStyles.legendText}>{side === 'front' ? 'Front' : 'Back'}</Text>}
        </View>
      ))}
    </View>
  );
}

const useChartStyles = makeStyles(() => ({
  chart: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  headerStacked: { gap: 1 },
  title: { ...typography.subheading, color: colors.text },
  note: { ...typography.caption, color: colors.textSecondary, flexShrink: 1 },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scaleStep: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 11, height: 11, borderRadius: 3 },
  goalMark: { width: 16, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textSecondary },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  legendText: { ...typography.caption, color: colors.textMuted },
  bodyRow: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  bodyCol: { alignItems: 'center', gap: 4 },
}));
