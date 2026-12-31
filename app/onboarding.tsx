import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, ScrollView, View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, IconButton } from '../src/components/Button';
import { FocusLines } from '../src/components/Arena';
import { confirmAction, showToast } from '../src/components/Dialogs';
import { VersusScene } from '../src/components/FightScene';
import { MonsterTile } from '../src/components/Monster';
import { BodyStep, GearStep, GoalStep, LevelStep, NeedsStep, Option, PlanRows, PlanWeek, QUESTIONS, STEP_WIDTH, WeekStep, weekdayOf, type Draft, type Question } from '../src/components/PlanSteps';
import { Text } from '../src/components/Text';
import { Wordmark } from '../src/components/Wordmark';
import { ChipRow } from '../src/components/ui';
import { monsterCard } from '../src/content/monsters';
import { WORKOUT_SEEDS } from '../src/content/workouts';
import { updateProfile } from '../src/db/repository';
import { DAY_NAMES } from '../src/domain/athlete';
import { REMINDER_HOURS, hourLabel } from '../src/domain/glance';
import { useLayout } from '../src/hooks/useLayout';
import { fightToday, openQuestionnaire, previewWeek, saveAnswers, type Answers, type Questionnaire } from '../src/services/athleteService';
import { haptic } from '../src/services/cues';
import { saveDeviceSettings } from '../src/services/deviceSettings';
import { askForNotifications } from '../src/services/notificationAccess';
import { notificationsSupported } from '../src/services/notificationService';
import { dropSplash } from '../src/services/splash';
import { useSettings } from '../src/store/settingsStore';
import { colors, makeStyles, radius, spacing, typography } from '../src/theme';

type Step = 'welcome' | Question | 'plan';

const ASK: Record<Question, { title: string; line: string }> = {
  goal: { title: 'What are you after?', line: 'It decides what your week is made of.' },
  level: { title: 'Moved much lately?', line: 'The last month counts, school sports do not. Monsters start in a size to match.' },
  week: { title: 'Which days can you fight?', line: 'Pick the ones that survive a bad week. You can always ask for more.' },
  gear: { title: 'What is lying around?', line: 'Nothing is a fine answer. Most monsters only bring themselves.' },
  body: { title: 'Anything to go easy on?', line: 'Tap what needs care. Moves that load it get swapped for ones that do not.' },
  needs: { title: 'Anything else?', line: 'Each of these changes how your fights are put together. Nobody but you sees it.' },
};

/** The questionnaire: for a newcomer, for somebody who never took it, and for changing one answer later. */
export default function Onboarding() {
  const styles = useStyles();
  const router = useRouter();
  const [q, setQ] = useState<Questionnaire | null>(null);
  useEffect(() => {
    openQuestionnaire()
      .then(setQ)
      .catch(() => router.replace('/today'));
  }, [router]);
  useEffect(() => {
    if (q) dropSplash();
  }, [q]);
  return q ? <Wizard q={q} /> : <View style={styles.safe} />;
}

function Wizard({ q }: { q: Questionnaire }) {
  const styles = useStyles();
  const router = useRouter();
  const { isWide, width, height, gutter } = useLayout();
  const weekStartsOn = useSettings((s) => s.weekStartsOn);
  const params = useLocalSearchParams<{ only?: string }>();
  /** Opened from Profile to change one answer: no way through the rest. */
  const only = QUESTIONS.find((s) => s === params.only) ?? null;
  const first: Step = only ?? (q.returning ? 'plan' : q.known ? 'goal' : 'welcome');

  const [step, setStep] = useState<Step>(first);
  const [reverse, setReverse] = useState(false);
  /** Once the plan has been seen, single answers lead back to it. */
  const [reviewed, setReviewed] = useState(first === 'plan');
  const [initial] = useState<Draft>(() => ({ ...q.answers, ...(!q.known && { goal: null, level: null }) }));
  const [draft, setDraft] = useState(initial);
  const [remind, setRemind] = useState(false);
  const [hour, setHour] = useState<(typeof REMINDER_HOURS)[number]>(17);
  const [saving, setSaving] = useState<'now' | 'later' | null>(null);
  /** The page is longer than the room it has, so the buttons get a line above them. */
  const [long, setLong] = useState(false);
  const sizes = useRef({ page: 0, room: 0 });
  const measure = (patch: Partial<typeof sizes.current>) => {
    Object.assign(sizes.current, patch);
    setLong(sizes.current.page > sizes.current.room + 1);
  };

  const set = (patch: Partial<Draft>) => {
    haptic('light');
    setDraft((d) => ({ ...d, ...patch }));
  };
  /** Whatever was skipped stays as the app would have it. */
  const answers = useMemo<Answers>(() => ({ ...draft, goal: draft.goal ?? q.answers.goal, level: draft.level ?? q.answers.level }), [draft, q]);
  const week = useMemo(() => previewWeek(answers, q), [answers, q]);
  const firstFight = week.find((d) => !d.off);
  const today = week[0];

  const go = (to: Step, back = false) => {
    setReverse(back);
    setStep(to);
    if (to === 'plan') setReviewed(true);
  };
  const next = () => {
    if (step === 'welcome') return go('goal');
    if (step === 'plan') return;
    go(reviewed ? 'plan' : (QUESTIONS[QUESTIONS.indexOf(step) + 1] ?? 'plan'), reviewed);
  };
  const leave = async () => {
    const changed = JSON.stringify(draft) !== JSON.stringify(initial);
    if (changed && !(await confirmAction({ title: 'Leave without saving?', message: 'Your plan stays as it was.', confirmLabel: 'Leave', cancelLabel: 'Stay' }))) return;
    if (router.canGoBack()) router.back();
    else router.replace('/today');
  };
  const back = () => {
    if (step === 'welcome') return;
    if (step === first && (only || q.known)) return void leave();
    if (step === 'plan') {
      if (q.returning) return void leave();
      // Walking back through the questions, not looking one up: the next step back goes further back.
      setReviewed(false);
      return go('needs', true);
    }
    if (reviewed) return go('plan', true);
    go(QUESTIONS[QUESTIONS.indexOf(step) - 1] ?? 'welcome', true);
  };
  useEffect(() => {
    if (step === 'welcome') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  });
  const title = step === 'welcome' ? null : step === 'plan' ? (q.known ? 'Your plan' : 'Your first week') : ASK[step].title;
  useEffect(() => {
    if (title) AccessibilityInfo.announceForAccessibility(title);
  }, [title]);

  /** Saves everything. A newcomer moves on to Today, everybody else goes back to where they came from. */
  const save = async (fight = false) => {
    if (saving) return;
    setSaving(fight ? 'now' : 'later');
    try {
      await saveAnswers(answers);
      if (remind) await saveDeviceSettings({ reminders: true, reminderHour: hour });
      if (fight) await fightToday();
      haptic('success');
      if (!q.known) return router.replace('/today');
      showToast('Plan saved.', { tone: 'success' });
      if (router.canGoBack()) router.back();
      else router.replace('/today');
    } catch {
      setSaving(null);
      showToast('That did not save. Try again.', { tone: 'error' });
    }
  };
  const skip = async () => {
    await updateProfile({ onboardingComplete: true });
    router.replace('/today');
  };
  const toggleRemind = async () => {
    if (remind || (await askForNotifications())) setRemind(!remind);
  };

  const stepProps = { draft, set };
  const fights = draft.days.length;
  const seed = firstFight && WORKOUT_SEEDS.find((w) => w.id === firstFight.workoutId);
  const firstDay = firstFight && (firstFight === today ? 'today' : `on ${DAY_NAMES[weekdayOf(firstFight)]}`);

  const content =
    step === 'welcome' ? (
      <>
        <Wordmark size={16} />
        <View style={styles.scene}>
          <FocusLines color="#4ECDC4" y={52} inner={26} opacity={colors.scheme === 'light' ? 0.18 : 0.13} />
          <VersusScene workoutId="w-tempest" name="The monster" color="#4ECDC4" style="fight" width={Math.min(420, width - gutter * 2 - 24, height * 0.44)} line="You? Really?" />
        </View>
        <Text style={[styles.headline, isWide && styles.headlineWide]}>Every workout is a monster.</Text>
        <Text style={styles.intro}>Beat it, collect it, then come back for a rematch against your own time, move by move.</Text>
        <Text style={styles.intro}>Six short questions first, so the ones that come fit your goal, your week and your knees. The answers stay on this device.</Text>
      </>
    ) : (
      <>
        <Text style={[styles.title, isWide && styles.titleWide]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.line}>
          {step !== 'plan' ? ASK[step].line : `${fights} ${fights === 1 ? 'fight' : 'fights'} a week, about ${fights * draft.minutes} minutes in all.${q.known ? ' Tap an answer to change it.' : ''}`}
        </Text>
        {step === 'goal' && <GoalStep {...stepProps} />}
        {step === 'level' && <LevelStep {...stepProps} />}
        {step === 'week' && <WeekStep {...stepProps} week={week} weekStartsOn={weekStartsOn} />}
        {step === 'gear' && <GearStep {...stepProps} />}
        {step === 'body' && <BodyStep {...stepProps} />}
        {step === 'needs' && <NeedsStep {...stepProps} />}
        {step === 'plan' && (
          <View style={styles.plan}>
            <PlanWeek days={week.map((plan) => ({ weekday: weekdayOf(plan), plan }))} today={weekdayOf(today)} />
            {!q.known && seed && firstFight && (
              <View style={styles.firstUp}>
                <MonsterTile workoutId={seed.id} color={seed.identityColor} size={64} />
                <View style={styles.flex}>
                  <Text style={styles.firstName}>{seed.name}</Text>
                  <Text style={styles.firstLine}>
                    {monsterCard(seed.id).species}. First up {firstDay}.
                  </Text>
                </View>
              </View>
            )}
            <PlanRows answers={answers} weekStartsOn={weekStartsOn} onOpen={(to) => go(to)} />
            {notificationsSupported && !q.known && (
              <View style={styles.remind}>
                <Option multi label="Remind me on fight days" line={`One nudge at ${hourLabel(hour)}, only if you have not fought yet.`} on={remind} onPress={() => void toggleRemind()} />
                {remind && <ChipRow label="Remind me at" options={REMINDER_HOURS} value={hour} onChange={setHour} format={hourLabel} />}
              </View>
            )}
          </View>
        )}
      </>
    );

  const empty = (step === 'body' && !draft.areas.length) || (step === 'needs' && !draft.needs.length && !draft.note?.trim());
  const footer =
    step === 'welcome' ? (
      <>
        <Button title="Plan my fights" icon="forward" size="lg" onPress={next} />
        <Button title="Skip, just send me a monster" variant="ghost" onPress={() => void skip()} />
      </>
    ) : only ? (
      <Button title="Save" size="lg" onPress={() => void save()} loading={!!saving} />
    ) : step !== 'plan' ? (
      <Button title={reviewed ? 'Done' : step === 'body' && empty ? 'Nothing hurts' : empty ? 'None of these' : 'Next'} size="lg" onPress={next} disabled={(step === 'goal' && !draft.goal) || (step === 'level' && !draft.level)} />
    ) : q.known ? (
      <Button title="Save my plan" size="lg" onPress={() => void save()} loading={!!saving} />
    ) : today.off ? (
      <>
        <Button title="Fight one today" icon="forward" size="lg" onPress={() => void save(true)} loading={saving === 'now'} />
        {firstFight ? <Button title={`Start on ${DAY_NAMES[weekdayOf(firstFight)]}`} variant="ghost" onPress={() => void save()} loading={saving === 'later'} /> : null}
      </>
    ) : (
      <Button title="Meet today’s monster" icon="forward" size="lg" onPress={() => void save()} loading={!!saving} />
    );

  const at = step === 'plan' ? QUESTIONS.length : QUESTIONS.indexOf(step as Question) + 1;
  const wide = { width: '100%', maxWidth: STEP_WIDTH, alignSelf: 'center', paddingHorizontal: gutter } as const;
  const Enter = reverse ? FadeInLeft : FadeInRight;
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {step !== 'welcome' && (
        <View style={[wide, styles.bar]}>
          <IconButton icon={first === step && step !== 'goal' ? 'close' : 'back'} label={first === step ? 'Close' : 'Back'} size={40} onPress={back} />
          {only || q.returning ? (
            <View style={styles.flex} />
          ) : (
            <View style={styles.steps} accessible accessibilityRole="progressbar" accessibilityLabel={step === 'plan' ? 'All questions answered' : `Question ${at} of ${QUESTIONS.length}`}>
              {QUESTIONS.map((s, i) => (
                <View key={s} style={[styles.stepMark, i < at && styles.stepDone]} />
              ))}
            </View>
          )}
          {/* Everything left keeps its default, and the plan shows what that is. */}
          {!only && !reviewed ? <Button title="Skip" variant="ghost" size="sm" accessibilityLabel="Skip the other questions" onPress={() => go('plan')} style={styles.skip} /> : only || q.returning ? null : <View style={styles.skip} />}
        </View>
      )}
      {/* On a wide screen the buttons follow the answers, and stop at the bottom edge when a page runs long. */}
      <View style={[styles.flex, isWide && (step === 'welcome' ? styles.middle : styles.high)]}>
        <ScrollView
          key={step}
          style={isWide ? styles.hug : styles.flex}
          contentContainerStyle={styles.scroll}
          onLayout={(e) => measure({ room: e.nativeEvent.layout.height })}
          onContentSizeChange={(_, page) => measure({ page })}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={step === first ? undefined : Enter.duration(220).reduceMotion(ReduceMotion.System)} style={[wide, step === 'welcome' && styles.welcome]}>
            {content}
          </Animated.View>
        </ScrollView>
        <View style={[wide, styles.footer, isWide && !long && styles.footerFree]}>{footer}</View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles(() => ({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  steps: { flex: 1, flexDirection: 'row', gap: 5 },
  stepMark: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.surfaceRaised },
  stepDone: { backgroundColor: colors.accent },
  skip: { minWidth: 40, paddingHorizontal: 0 },
  scroll: { flexGrow: 1, paddingBottom: spacing.lg },
  middle: { justifyContent: 'center' },
  high: { paddingTop: spacing.lg },
  hug: { flexGrow: 0, flexShrink: 1 },
  welcome: { paddingTop: spacing.md },
  scene: { alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md + 4, paddingBottom: spacing.md, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  headline: { ...typography.display, fontSize: 38, lineHeight: 42, color: colors.text, marginTop: spacing.lg },
  headlineWide: { fontSize: 48, lineHeight: 52 },
  intro: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textSecondary, marginTop: spacing.sm + 4 },
  title: { ...typography.title, color: colors.text, marginTop: spacing.sm + 4 },
  titleWide: { fontSize: 38, lineHeight: 43, letterSpacing: -1.2 },
  line: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm, marginBottom: spacing.lg },
  plan: { gap: spacing.lg },
  firstUp: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  firstName: { ...typography.heading, color: colors.text },
  firstLine: { ...typography.body, color: colors.textSecondary },
  remind: { gap: spacing.sm + 4 },
  footer: { paddingTop: spacing.sm + 4, paddingBottom: spacing.md, gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  footerFree: { borderTopColor: 'transparent' },
}));
