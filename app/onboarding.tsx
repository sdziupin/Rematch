import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../src/components/Button';
import { FocusLines } from '../src/components/Arena';
import { VersusScene } from '../src/components/FightScene';
import { Wordmark } from '../src/components/Wordmark';
import { Chip, ChipRow, Screen } from '../src/components/ui';
import { EQUIPMENT, EQUIPMENT_LABELS, type EquipmentId } from '../src/content/types';
import { getProfile, updateProfile } from '../src/db/repository';
import { titleCase } from '../src/domain/utils';
import { useLayout } from '../src/hooks/useLayout';
import { saveDeviceSettings } from '../src/services/deviceSettings';
import { useSettings } from '../src/store/settingsStore';
import { colors, makeStyles, radius, spacing, typography } from '../src/theme';

const GOALS = ['general_fitness', 'conditioning', 'strength_endurance', 'consistency'] as const;
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
const TIMES = [10, 15, 20, 30] as const;
const FREQ = [2, 3, 4, 5] as const;
const NECK = ['yes', 'no'] as const;

export default function Onboarding() {
  const styles = useStyles();
  const router = useRouter();
  const { isWide, width, gutter } = useLayout();
  const [goal, setGoal] = useState<(typeof GOALS)[number]>('conditioning');
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('intermediate');
  const [equipment, setEquipment] = useState<EquipmentId[]>(['bodyweight', 'mat']);
  const [minutes, setMinutes] = useState<(typeof TIMES)[number]>(15);
  const [freq, setFreq] = useState<(typeof FREQ)[number]>(3);
  const [neck, setNeck] = useState(useSettings.getState().neckFriendly);
  const [saving, setSaving] = useState(false);

  const toggleEquip = (e: EquipmentId) => setEquipment((prev) => (prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]));

  const finish = async () => {
    setSaving(true);
    await updateProfile({ goal, level, typicalMinutes: minutes, frequencyDays: freq, equipmentJson: JSON.stringify(equipment), onboardingComplete: true });
    await saveDeviceSettings({ neckFriendly: neck });
    useSettings.getState().applyProfile(await getProfile());
    router.replace('/today');
  };

  return (
    <Screen narrow>
      <Wordmark size={16} />
      <View style={styles.scene}>
        <FocusLines color="#4ECDC4" y={52} inner={26} opacity={colors.scheme === 'light' ? 0.18 : 0.13} />
        <VersusScene workoutId="w-tempest" name="Your first monster" color="#4ECDC4" style="fight" width={Math.min(420, width - gutter * 2 - 24)} line="You? Really?" />
      </View>
      <Text style={[styles.headline, isWide && styles.headlineWide]}>Every workout is a monster.</Text>
      <Text style={styles.intro}>Knock it out, collect it, then come back for a rematch: next time you race your own time, move by move. A new one waits for you every day.</Text>

      <Text style={styles.setupTitle}>Set up in 20 seconds</Text>
      <Section title="What are you training for?">
        <ChipRow options={GOALS} value={goal} onChange={setGoal} format={titleCase} />
      </Section>
      <Section title="Your level">
        <ChipRow options={LEVELS} value={level} onChange={setLevel} format={titleCase} />
      </Section>
      <Section title="Equipment you have" hint="No equipment? Plenty of workouts need nothing at all.">
        <View style={styles.wrap}>
          {EQUIPMENT.filter((e) => e !== 'bodyweight').map((e) => (
            <Chip key={e} label={EQUIPMENT_LABELS[e]} selected={equipment.includes(e)} onPress={() => toggleEquip(e)} />
          ))}
        </View>
      </Section>
      <Section title="Go easy on the neck?" hint="Your daily workout then skips overhead work, sit-ups, punches and hard jumps.">
        <ChipRow options={NECK} value={neck ? 'yes' : 'no'} onChange={(v) => setNeck(v === 'yes')} format={(v) => (v === 'yes' ? 'Yes, please' : 'No need')} />
      </Section>
      <Section title="Typical session">
        <ChipRow options={TIMES} value={minutes} onChange={setMinutes} format={(m) => `${m} min`} />
      </Section>
      <Section title="Sessions per week" last>
        <ChipRow options={FREQ} value={freq} onChange={setFreq} format={(f) => `${f} a week`} />
      </Section>

      <Button title="Meet my first monster" icon="forward" size="lg" onPress={finish} loading={saving} style={{ marginTop: spacing.xl }} />
      <Text style={styles.footnote}>Everything stays on this device. Change any of this later in Profile.</Text>
    </Screen>
  );
}

function Section({ title, hint, last, children }: { title: string; hint?: string; last?: boolean; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.section, last && styles.sectionLast]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  scene: { alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md + 4, paddingBottom: spacing.md, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  headline: { ...typography.display, fontSize: 40, lineHeight: 44, color: colors.text, marginTop: spacing.lg },
  headlineWide: { fontSize: 52, lineHeight: 56 },
  intro: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textSecondary, marginTop: spacing.sm + 4, marginBottom: spacing.xl },
  setupTitle: { ...typography.overline, color: colors.textMuted, marginBottom: spacing.sm },
  section: { paddingVertical: spacing.md + 4, gap: spacing.sm + 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionLast: { borderBottomWidth: 0 },
  sectionTitle: { ...typography.subheading, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hint: { ...typography.caption, color: colors.textMuted },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
}));
