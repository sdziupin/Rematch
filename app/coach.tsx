import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../src/components/Button';
import { LINK_PROBLEM } from '../src/components/coachText';
import { Icon } from '../src/components/Icon';
import { Setting } from '../src/components/Setting';
import { Text } from '../src/components/Text';
import { Card, EmptyState, Screen, ScreenHeader } from '../src/components/ui';
import { parseCoachLink, type CoachLink } from '../src/domain/coach';
import { haptic } from '../src/services/cues';
import { getCoachConnection, pairWithCoach, type CoachSyncResult } from '../src/services/coachService';
import { useSettings } from '../src/store/settingsStore';
import { colors, fonts, makeStyles, spacing, typography } from '../src/theme';

const SENT = ['Finished workouts and scores', 'Personal bests', 'Your plan answers and limits', 'The exercise list'];
const RECEIVED = ['Workouts your coach makes for you'];

type Params = Record<'v' | 'u' | 'c', string | string[]>;

/** The router has already taken the link apart, so it is put back together for the one parser that judges it. */
function linkFrom(params: Partial<Params>): string {
  const pairs = (['v', 'u', 'c'] as const).flatMap((key) => {
    const value = params[key];
    const last = Array.isArray(value) ? value[value.length - 1] : value;
    return last ? [`${key}=${encodeURIComponent(last)}`] : [];
  });
  return pairs.length ? `rematch://coach?${pairs.join('&')}` : '';
}

/** Where the coach's QR code leads: says who gets what, and connects only when asked to. */
export default function CoachScreen() {
  const router = useRouter();
  const text = linkFrom(useLocalSearchParams<Params>());
  const link = parseCoachLink(text);
  // Opened cold from the camera, there is nothing to go back to.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!link.ok) {
    return (
      <Screen narrow>
        <ScreenHeader title="Connect to your coach" onBack={leave} />
        <EmptyState title="This link does not work" body={LINK_PROBLEM[link.reason]} action={<Button title="Close" variant="secondary" onPress={leave} />} />
      </Screen>
    );
  }
  // Another link starts over.
  return <Pairing key={text} link={link} onLeave={leave} onDone={() => router.dismissTo('/profile')} />;
}

type Step = { at: 'ask' | 'connecting' | 'connected' | 'connected-later' } | { at: 'failed'; message: string; retry: boolean };

function failed(reason: Extract<CoachSyncResult, { ok: false }>['reason']): Step {
  switch (reason) {
    case 'not-found':
      return { at: 'failed', retry: false, message: 'That code was already used or has run out. Ask your coach for a new one.' };
    case 'offline':
      return { at: 'failed', retry: true, message: 'Could not reach the coach. Check your connection and try again.' };
    case 'server':
      return { at: 'failed', retry: true, message: 'The coach’s server has a problem right now. Try again in a moment.' };
    case 'rate-limited':
      return { at: 'failed', retry: true, message: 'The coach is busy. Wait a minute and try again.' };
    default:
      return { at: 'failed', retry: false, message: 'The coach did not accept this phone. Check that REMATCH is up to date and ask for a new code.' };
  }
}

function Pairing({ link, onLeave, onDone }: { link: Extract<CoachLink, { ok: true }>; onLeave: () => void; onDone: () => void }) {
  const styles = useStyles();
  const healthSync = useSettings((s) => s.healthSync);
  const [shareHealth, setShareHealth] = useState(false);
  const [step, setStep] = useState<Step>({ at: 'ask' });
  const [current, setCurrent] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    void getCoachConnection().then((c) => setCurrent(c?.host ?? null));
  }, []);

  const connect = async () => {
    if (busy.current) return;
    busy.current = true;
    setStep({ at: 'connecting' });
    const before = await getCoachConnection();
    const result = await pairWithCoach(link, { shareHealth: healthSync && shareHealth });
    // The code can be accepted and the first sync still fail. Then there is a new connection all the same.
    const after = result.ok ? null : await getCoachConnection();
    const paired = result.ok || (!!after && after.deviceId !== before?.deviceId);
    if (paired) haptic('success');
    setStep(result.ok ? { at: 'connected' } : paired ? { at: 'connected-later' } : failed(result.reason));
    busy.current = false;
  };

  if (step.at === 'connected' || step.at === 'connected-later') {
    return (
      <Screen narrow>
        <ScreenHeader title="Connect to your coach" onBack={onDone} />
        <EmptyState
          icon="check"
          title="Connected."
          body={
            step.at === 'connected'
              ? 'Your coach can see your training now, and what they make for you appears under Workouts.'
              : 'The first sync did not go through, so your coach has nothing to see yet. REMATCH will try again on its own.'
          }
          action={<Button title="Done" onPress={onDone} />}
        />
      </Screen>
    );
  }

  const connecting = step.at === 'connecting';
  const final = step.at === 'failed' && !step.retry;
  return (
    <Screen narrow>
      <ScreenHeader title="Connect to your coach" onBack={onLeave} />
      <View style={styles.stack}>
        <Text style={styles.question}>
          Send your training data to <Text style={styles.host}>{link.host}</Text>?
        </Text>
        {current ? <Text style={styles.note}>This phone is connected to {current} now. Connecting again replaces that.</Text> : null}
        <Card style={styles.lists}>
          <List title="What is sent" items={SENT} />
          <List title="What comes back" items={RECEIVED} />
        </Card>
        {healthSync ? (
          <Card style={styles.group}>
            <Setting
              label="Also share Health data"
              hint="Daily steps, active energy, exercise minutes, weight, resting heart rate, sleep and other workouts. Off unless you turn it on."
              value={shareHealth}
              onChange={setShareHealth}
              disabled={connecting}
              last
            />
          </Card>
        ) : null}
        {step.at === 'failed' ? (
          <View style={styles.problem} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icon name="info" size={18} color={colors.danger} />
            <Text style={styles.problemText}>{step.message}</Text>
          </View>
        ) : null}
        <View style={styles.actions}>
          {final ? null : <Button title={step.at === 'failed' ? 'Try again' : 'Connect'} size="lg" loading={connecting} onPress={() => void connect()} />}
          <Button title={final ? 'Close' : 'Not now'} variant={final ? 'secondary' : 'ghost'} disabled={connecting} onPress={onLeave} />
        </View>
      </View>
    </Screen>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      <Text style={styles.listTitle}>{title}</Text>
      {items.map((item) => (
        <View key={item} style={styles.item}>
          <Icon name="check" size={16} color={colors.textMuted} />
          <Text style={styles.itemText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  stack: { gap: spacing.md },
  question: { ...typography.body, color: colors.textSecondary },
  host: { fontFamily: fonts.semibold, color: colors.text },
  note: { ...typography.callout, color: colors.textSecondary },
  lists: { gap: spacing.lg },
  list: { gap: spacing.sm },
  listTitle: { ...typography.overline, color: colors.textMuted, marginBottom: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  itemText: { ...typography.callout, color: colors.text, flex: 1 },
  group: { padding: 0, overflow: 'hidden' },
  problem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 2 },
  problemText: { ...typography.callout, color: colors.text, flex: 1 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
}));
