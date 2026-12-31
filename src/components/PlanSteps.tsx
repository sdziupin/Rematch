import React, { useMemo } from 'react';
import { TextInput, View } from 'react-native';
import { WORKOUT_SEEDS } from '../content/workouts';
import type { DailyPlan } from '../content/daily';
import { EQUIPMENT, EQUIPMENT_LABELS, type EquipmentId } from '../content/types';
import { AREAS, AREA_LABELS, DAY_NAMES, GOALS, GOAL_INFO, LEVELS, LEVEL_INFO, NEEDS, NEED_INFO, NOTE_MAX, WHY_MAX, daysLabel, weekInWords, weekOrder, type Area, type Goal, type Level, type Need } from '../domain/athlete';
import { useLayout } from '../hooks/useLayout';
import type { Answers } from '../services/athleteService';
import { colors, fonts, makeStyles, radius, spacing, typography } from '../theme';
import { Patient } from './Patient';
import { ExerciseAnimation } from './ExerciseAnimation';
import { Icon } from './Icon';
import { Monster, MonsterTile } from './Monster';
import { PressableScale } from './motion';
import { Text } from './Text';
import { Chip, ChipRow } from './ui';

/** The answers while they are being given: goal and level wait for a choice. */
export type Draft = Omit<Answers, 'goal' | 'level'> & { goal: Goal | null; level: Level | null };

export interface StepProps {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
}

const TIMES = [10, 15, 20, 30, 45] as const;

const toggle = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

/** The dot of a radio, the tick of a checkbox. */
function Mark({ on, multi }: { on: boolean; multi?: boolean }) {
  const styles = useStyles();
  return <View style={[styles.mark, multi && styles.markBox, on && styles.markOn]}>{on ? <Icon name="check" size={13} color={colors.background} strokeWidth={3.5} /> : null}</View>;
}

export function Option({ label, line, on, multi, art, onPress }: { label: string; line: string; on: boolean; multi?: boolean; art?: React.ReactNode; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      aria-checked={on}
      accessibilityLabel={`${label}. ${line}`}
      style={(s) => [styles.option, !art && styles.optionPlain, s.hovered && styles.optionHover, on && styles.optionOn]}
    >
      {art}
      <View style={styles.flex}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={styles.optionLine}>{line}</Text>
      </View>
      <Mark on={on} multi={multi} />
    </PressableScale>
  );
}

/** A line of the athlete's own. Never required. */
function OwnWords({ label, hint, value, placeholder, max, onChange }: { label: string; hint: string; value: string | undefined; placeholder: string; max: number; onChange: (v: string) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.own}>
      <Text style={styles.ownLabel}>
        {label} <Text style={styles.optional}>(optional)</Text>
      </Text>
      <TextInput
        value={value ?? ''}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        keyboardAppearance={colors.scheme}
        selectionColor={colors.accent}
        maxLength={max}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        multiline
        accessibilityLabel={label}
      />
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// The six questions
// ---------------------------------------------------------------------------

const GOAL_DEMO: Record<Goal, string> = { strength_endurance: 'push-up', fat_loss: 'jab-cross', conditioning: 'high-knees', mobility: 'worlds-greatest-stretch', consistency: 'victory-dance', general_fitness: 'jumping-jack' };

export function GoalStep({ draft, set }: StepProps) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.list} accessibilityRole="radiogroup">
        {GOALS.map((g) => (
          <Option
            key={g}
            {...GOAL_INFO[g]}
            on={draft.goal === g}
            onPress={() => set({ goal: g })}
            art={<ExerciseAnimation exerciseId={GOAL_DEMO[g]} size={54} playing={draft.goal === g} background={null} />}
          />
        ))}
      </View>
      <OwnWords
        label="Why, in your own words"
        placeholder="Keep up with my kids on the stairs"
        hint="We bring it up when a week starts, and after a day that got away."
        value={draft.why}
        max={WHY_MAX}
        onChange={(why) => set({ why })}
      />
    </>
  );
}

/** The same monster in the sizes these answers lead to. */
const LEVEL_SIZE: Record<Level, number> = { beginner: 30, intermediate: 44, advanced: 60 };
export function LevelStep({ draft, set }: StepProps) {
  const styles = useStyles();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {LEVELS.map((l) => (
        <Option
          key={l}
          {...LEVEL_INFO[l]}
          on={draft.level === l}
          onPress={() => set({ level: l })}
          art={
            <View style={styles.sizes}>
              <Monster workoutId="w-tempest" color="#4ECDC4" size={LEVEL_SIZE[l]} />
            </View>
          }
        />
      ))}
    </View>
  );
}

const SEEDS = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));

/** Seven days as the app draws them everywhere: who waits on which, and a dash when nobody does. */
export function PlanWeek({ days, today, onToggle }: { days: readonly { weekday: number; plan: DailyPlan }[]; /** Which weekday is today, when the row starts from it. */ today?: number; onToggle?: (weekday: number) => void }) {
  const styles = useStyles();
  const { contentWidth, gutter } = useLayout();
  const size = Math.min(44, Math.floor((Math.min(contentWidth, STEP_WIDTH) - gutter * 2) / 7) - 8);
  const face = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={styles.week}>
      {days.map(({ weekday, plan }) => {
        const seed = SEEDS.get(plan.workoutId);
        const on = !plan.off && !!seed;
        const now = weekday === today;
        const inner = (
          <>
            <Text style={[styles.dayName, (now || (onToggle && on)) && { color: now ? colors.accent : colors.text }]}>{DAY_NAMES[weekday].slice(0, onToggle ? 3 : 1)}</Text>
            <View style={[styles.face, { borderRadius: size }, (now || (onToggle && on)) && { borderColor: now ? colors.accent : colors.text }]}>
              {on ? (
                <MonsterTile workoutId={seed.id} color={seed.identityColor} size={size} silhouette={now ? undefined : colors.scheme === 'light' ? '#A9ABB6' : '#4A4B57'} style={{ borderRadius: size / 2 }} />
              ) : (
                <View style={[styles.off, face]}>
                  <View style={styles.offMark} />
                </View>
              )}
            </View>
          </>
        );
        if (!onToggle) {
          return (
            <View key={weekday} style={styles.day} accessible accessibilityLabel={`${DAY_NAMES[weekday]}${now ? ', today' : ''}: ${on ? plan.theme.title : 'day off'}`}>
              {inner}
            </View>
          );
        }
        return (
          <PressableScale key={weekday} scaleTo={0.92} onPress={() => onToggle(weekday)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={DAY_NAMES[weekday]} style={styles.day}>
            {inner}
          </PressableScale>
        );
      })}
    </View>
  );
}

export function WeekStep({ draft, set, week, weekStartsOn }: StepProps & { /** The coming seven days with these answers. */ week: DailyPlan[]; weekStartsOn: number }) {
  const styles = useStyles();
  const byDay = useMemo(() => new Map(week.map((plan) => [weekdayOf(plan), plan])), [week]);
  const total = draft.days.length * draft.minutes;
  return (
    <>
      <PlanWeek
        days={weekOrder(weekStartsOn).map((weekday) => ({ weekday, plan: byDay.get(weekday)! }))}
        // The last day stays: a plan with no days is a poster.
        onToggle={(d) => (draft.days.length === 1 && draft.days[0] === d ? undefined : set({ days: toggle(draft.days, d).sort() }))}
      />
      <Text style={styles.question}>How long each time?</Text>
      <ChipRow label="Time for a fight" options={TIMES} value={draft.minutes as (typeof TIMES)[number]} onChange={(minutes) => set({ minutes })} format={(m) => `${m} min`} />
      <View style={styles.total} accessible accessibilityLiveRegion="polite">
        <Text style={styles.totalValue}>
          {total} minutes a week
        </Text>
        <Text style={styles.totalLine}>
          {weekInWords(total)}
          {draft.days.length === 7 ? ' Slow days are built in.' : ''}
        </Text>
      </View>
    </>
  );
}
/** Plans carry their local date, read back at noon so no time zone can move it. */
export const weekdayOf = (plan: DailyPlan) => new Date(`${plan.date}T12:00:00`).getDay();

const GEAR_DEMO: Record<EquipmentId, string> = { bodyweight: 'air-squat', mat: 'glute-bridge', 'pull-up-bar': 'pull-up', dumbbells: 'dumbbell-curl', kettlebell: 'goblet-squat', bench: 'step-up', 'jump-rope': 'jump-rope', band: 'band-pull-apart' };
const GEAR = EQUIPMENT.filter((e) => e !== 'bodyweight');

export function GearStep({ draft, set }: StepProps) {
  const styles = useStyles();
  const { width } = useLayout();
  const has = draft.equipment.filter((e) => e !== 'bodyweight');
  const tile = (id: EquipmentId, label: string, on: boolean, onPress: () => void) => (
    <PressableScale key={id} onPress={onPress} scaleTo={0.97} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={label} style={(s) => [styles.tile, s.hovered && styles.optionHover, on && styles.optionOn]}>
      <ExerciseAnimation exerciseId={GEAR_DEMO[id]} size={width < 360 ? 38 : 52} playing={on && id !== 'bodyweight'} background={null} />
      <Text style={[styles.tileLabel, on && { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.35}>
        {label}
      </Text>
    </PressableScale>
  );
  return (
    <View style={styles.tiles}>
      {GEAR.map((e) => tile(e, EQUIPMENT_LABELS[e], has.includes(e), () => set({ equipment: ['bodyweight', ...toggle(has, e)] })))}
      {tile('bodyweight', 'Just me', has.length === 0, () => set({ equipment: ['bodyweight'] }))}
    </View>
  );
}

const WRAPPED = ['', 'Noted. We will work around it.', 'Noted, both of them.', 'Noted. He is getting warm in there.'];
const wrapped = (n: number) => WRAPPED[n] ?? (n === AREAS.length ? 'That is a mummy. Mummies can train too.' : 'He is mostly bandage now. It still counts.');

export function BodyStep({ draft, set }: StepProps) {
  const styles = useStyles();
  const { height } = useLayout();
  const short = height < 640;
  const flip = (a: Area) => set({ areas: toggle(draft.areas, a) });
  return (
    <>
      <View style={styles.body}>
        <View style={styles.bodyStage}>
          <Patient areas={draft.areas} onToggle={flip} height={short ? 276 : 330} />
        </View>
        <View style={[styles.bodyList, short && { gap: 4 }]}>
          {AREAS.map((a) => (
            <Chip key={a} label={AREA_LABELS[a]} selected={draft.areas.includes(a)} onPress={() => flip(a)} style={[styles.areaChip, short && { minHeight: 36 }]} />
          ))}
        </View>
      </View>
      <Text style={styles.reply} accessibilityLiveRegion="polite">
        {draft.areas.length ? wrapped(draft.areas.length) : 'All good? Then he stays as he is.'}
      </Text>
    </>
  );
}

export function NeedsStep({ draft, set }: StepProps) {
  const styles = useStyles();
  const flip = (n: Need) => set({ needs: toggle(draft.needs, n) });
  return (
    <>
      <View style={styles.list}>
        {NEEDS.map((n) => (
          <Option key={n} multi {...NEED_INFO[n]} on={draft.needs.includes(n)} onPress={() => flip(n)} />
        ))}
      </View>
      <OwnWords
        label="Anything else"
        placeholder="Left knee does not like stairs. Water first."
        hint="A note to yourself. It shows up before every start and never leaves this device."
        value={draft.note}
        max={NOTE_MAX}
        onChange={(note) => set({ note })}
      />
      <View style={styles.medical}>
        <Icon name="info" size={16} color={colors.textMuted} />
        <Text style={[styles.hint, styles.flex]}>REMATCH is general fitness, not medical advice. If you are pregnant, injured or ill, ask a doctor before you start. Stop if something hurts, your chest feels tight or you get dizzy.</Text>
      </View>
    </>
  );
}

// ---------------------------------------------------------------------------
// The answers in a list
// ---------------------------------------------------------------------------

export type Question = 'goal' | 'level' | 'week' | 'gear' | 'body' | 'needs';
export const QUESTIONS: readonly Question[] = ['goal', 'level', 'week', 'gear', 'body', 'needs'];

const sentence = (parts: string[]) => parts.map((p, i) => (i ? p.charAt(0).toLowerCase() + p.slice(1) : p)).join(', ');

/** Every answer on its own row; a tap changes just that one. */
export function PlanRows({ answers: a, weekStartsOn, onOpen }: { answers: Answers; weekStartsOn: number; onOpen: (q: Question) => void }) {
  const styles = useStyles();
  const { bigText } = useLayout();
  const gear = a.equipment.filter((e) => e !== 'bodyweight').map((e) => EQUIPMENT_LABELS[e]);
  const quoted = (words: string | undefined) => (words?.trim() ? `“${words.trim()}”` : undefined);
  const rows: { q: Question; label: string; value: string; extra?: string }[] = [
    { q: 'goal', label: 'Goal', value: GOAL_INFO[a.goal].label, extra: quoted(a.why) },
    { q: 'level', label: 'Lately', value: LEVEL_INFO[a.level].label },
    { q: 'week', label: 'Week', value: daysLabel(a.days, weekStartsOn), extra: `${a.minutes} minutes each` },
    { q: 'gear', label: 'Equipment', value: gear.length ? sentence(gear) : 'Just me' },
    { q: 'body', label: 'Go easy on', value: a.areas.length ? sentence(a.areas.map((x) => AREA_LABELS[x])) : 'Nothing in particular' },
    { q: 'needs', label: 'Also', value: a.needs.length ? sentence(a.needs.map((x) => NEED_INFO[x].label)) : 'Nothing else', extra: quoted(a.note) },
  ];
  return (
    <View style={styles.rows}>
      {rows.map((r, i) => (
        <PressableScale key={r.q} onPress={() => onOpen(r.q)} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.value}${r.extra ? `. ${r.extra}` : ''}`} accessibilityHint="Changes this answer" style={(s) => [styles.rowItem, i > 0 && styles.rowLine, s.hovered && styles.optionHover]}>
          <View style={[styles.rowWords, bigText && styles.rowTall]}>
            <Text style={[styles.rowLabel, bigText && styles.rowLabelTall]}>{r.label}</Text>
            <View style={bigText ? null : styles.flex}>
              <Text style={styles.rowValue}>{r.value}</Text>
              {r.extra ? <Text style={styles.rowExtra}>{r.extra}</Text> : null}
            </View>
          </View>
          <Icon name="forward" size={16} color={colors.textMuted} />
        </PressableScale>
      ))}
    </View>
  );
}

/** How wide the questionnaire gets. */
export const STEP_WIDTH = 560;

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: 68, paddingVertical: 6, paddingLeft: spacing.sm + 2, paddingRight: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  optionPlain: { minHeight: 60, paddingLeft: spacing.md, paddingVertical: spacing.sm + 2 },
  optionHover: { backgroundColor: colors.surfaceRaised },
  optionOn: { borderColor: colors.text, backgroundColor: colors.surfaceRaised },
  optionLabel: { ...typography.subheading, color: colors.text },
  optionLine: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  markBox: { borderRadius: 7 },
  markOn: { backgroundColor: colors.text, borderColor: colors.text },
  sizes: { width: 64, height: 64, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 2 },
  own: { marginTop: spacing.lg, gap: spacing.sm },
  ownLabel: { ...typography.subheading, color: colors.text },
  optional: { ...typography.callout, color: colors.textMuted },
  input: { ...typography.body, color: colors.text, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  hint: { ...typography.caption, color: colors.textMuted },
  question: { ...typography.heading, color: colors.text, marginTop: spacing.xl, marginBottom: spacing.sm + 4 },
  total: { marginTop: spacing.xl, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  totalValue: { ...typography.heading, fontVariant: ['tabular-nums'], color: colors.text },
  totalLine: { ...typography.body, color: colors.textSecondary, marginTop: 2 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: spacing.sm },
  dayName: { ...typography.caption, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15, color: colors.textMuted },
  face: { borderWidth: 2, borderColor: 'transparent', padding: 1.5 },
  off: { borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  offMark: { width: 12, height: 2.5, borderRadius: 2, backgroundColor: colors.borderStrong },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: '47%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 68, paddingVertical: 6, paddingLeft: 6, paddingRight: spacing.sm + 2, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  tileLabel: { ...typography.bodyStrong, fontSize: 14, lineHeight: 19, color: colors.textSecondary, flex: 1 },
  body: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bodyStage: { flex: 1, alignItems: 'center' },
  bodyList: { gap: 7 },
  areaChip: { minWidth: 112, minHeight: 40, justifyContent: 'center' },
  reply: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  medical: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  rows: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 3 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  rowWords: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  rowTall: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  rowLabel: { ...typography.callout, color: colors.textMuted, width: 92 },
  rowLabelTall: { width: 'auto' },
  rowValue: { ...typography.bodyStrong, color: colors.text },
  rowExtra: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
}));
