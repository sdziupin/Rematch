import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { AccessibilityInfo } from 'react-native';
import { voiceOf } from '../content/monsters';
import { useSettings } from '../store/settingsStore';

/**
 * Workout feedback: haptics, beeps and spoken cues, each behind its setting.
 * Every call is fire-and-forget and never throws — a missing audio device or
 * an unsupported browser API must not interrupt a workout.
 */

export type Sound = 'tick' | 'go' | 'done' | 'rest' | 'switch' | 'finish' | 'pb' | 'hit' | 'crit' | 'ko' | 'medal' | 'pop';

const SOURCES: Record<Sound, number> = {
  tick: require('../../assets/sounds/tick.wav'),
  go: require('../../assets/sounds/go.wav'),
  done: require('../../assets/sounds/done.wav'),
  rest: require('../../assets/sounds/rest.wav'),
  switch: require('../../assets/sounds/switch.wav'),
  finish: require('../../assets/sounds/finish.wav'),
  pb: require('../../assets/sounds/pb.wav'),
  hit: require('../../assets/sounds/hit.wav'),
  crit: require('../../assets/sounds/crit.wav'),
  ko: require('../../assets/sounds/ko.wav'),
  medal: require('../../assets/sounds/medal.wav'),
  pop: require('../../assets/sounds/pop.wav'),
};

let players: Partial<Record<Sound, AudioPlayer>> = {};
let modeSet = false;

/** Lets cue sounds play in silent mode and on top of the athlete's music. */
export async function prepareAudio() {
  if (modeSet) return;
  modeSet = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
  } catch {
    // Not supported everywhere; sounds still play.
  }
}

export function playSound(name: Sound) {
  if (!useSettings.getState().sound) return;
  try {
    const player = (players[name] ??= createAudioPlayer(SOURCES[name]));
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // ignore
  }
}

export function releaseAudio() {
  for (const p of Object.values(players)) {
    try {
      p?.release();
    } catch {
      // ignore
    }
  }
  players = {};
}

export type HapticKind = 'selection' | 'light' | 'medium' | 'heavy' | 'success' | 'warning';

export function haptic(kind: HapticKind = 'light') {
  if (!useSettings.getState().haptics) return;
  try {
    let p: Promise<void>;
    if (kind === 'selection') p = Haptics.selectionAsync();
    else if (kind === 'success') p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'warning') p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else p = Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    void p.catch(() => undefined);
  } catch {
    // ignore
  }
}

/** Everything it reads out is English, whatever language the phone is in. */
const LANGUAGE = 'en-US';

export function speak(text: string) {
  if (!useSettings.getState().voice) return;
  try {
    Speech.stop();
    Speech.speak(text, { language: LANGUAGE, rate: 1.02 });
  } catch {
    // ignore
  }
}

/** Said by the coach or, when nobody asked for one, by the screen reader: whoever cannot see it change has to hear it. */
export function say(text: string) {
  if (useSettings.getState().voice) speak(text);
  else AccessibilityInfo.announceForAccessibility(text);
}

/** A monster talks: after the coach, never over them, and each in a voice of its own. */
export function growl(workoutId: string, text: string) {
  if (!useSettings.getState().voice) return;
  const { pitch, rate } = voiceOf(workoutId);
  try {
    Speech.speak(text, { language: LANGUAGE, pitch, rate });
  } catch {
    // ignore
  }
}

export function stopSpeaking() {
  try {
    Speech.stop();
  } catch {
    // ignore
  }
}
