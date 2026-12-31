import { hasEvenRounds, type SessionFacts } from '../domain/facts';
import type { Medal } from '../domain/medals';
import { hasPace } from '../domain/pace';
import type { WorkoutStructure } from '../domain/types';
import { isTimedIntervals } from '../engine/workoutEngine';

/**
 * One small extra challenge a day, on top of the day's monster. Half of them the app can see for
 * itself; the other half are silly and run on honour. Every one done is a step to the next hat.
 */
export interface Dare {
  id: string;
  text: string;
  /** What the app looks at. Without it, the athlete says whether it happened. */
  check?: (c: DareEvidence) => boolean;
  /** Workouts it makes sense in. */
  fits?: (structure: WorkoutStructure) => boolean;
}

export interface DareEvidence {
  facts: SessionFacts;
  medal: Medal | null;
  /** Warm-up, workout and cool-down of the day are all done. */
  courses: boolean;
}

const uses = (...ids: string[]) => (s: WorkoutStructure) => s.rounds.some((r) => r.steps.some((step) => ids.includes(step.exerciseId)));
const holds = (sec: number) => (s: WorkoutStructure) => !isTimedIntervals(s.format) && s.rounds.some((r) => r.steps.some((step) => (step.durationSec ?? 0) >= sec));
const roundsOf = (n: number) => (s: WorkoutStructure) => hasEvenRounds(s) && (s.format === 'amrap' || s.rounds.length >= n);

// A smaller size shares the dare of the full one. With a single round left there is nothing to
// compare, and a dare that does itself is no dare.

/** An odd round in the middle belongs to neither half. */
const secondWind = (rounds: readonly number[]) => {
  const half = Math.floor(rounds.length / 2);
  const sum = (part: readonly number[]) => part.reduce((a, b) => a + b, 0);
  return half > 0 && sum(rounds.slice(-half)) < sum(rounds.slice(0, half));
};

/** The app keeps the score on these. */
export const PROOF: readonly Dare[] = [
  { id: 'strong-finish', text: 'Make your last round the fastest one.', fits: roundsOf(3), check: ({ facts: { rounds } }) => rounds.length > 1 && rounds[rounds.length - 1] < Math.min(...rounds.slice(0, -1)) },
  { id: 'metronome', text: 'Keep every round within ten seconds of the first.', fits: roundsOf(3), check: ({ facts: { rounds } }) => rounds.length > 1 && rounds.every((r) => Math.abs(r - rounds[0]) <= 10_000) },
  { id: 'second-wind', text: 'Do the second half faster than the first.', fits: roundsOf(4), check: ({ facts: { rounds } }) => secondWind(rounds) },
  { id: 'full-rest', text: 'Take every rest to its very last second. No skipping.', fits: (s) => s.format === 'fixed_rounds' && !!s.restBetweenRoundsSec && s.rounds.length >= 3, check: ({ facts }) => facts.rests > 0 && facts.restsSkipped === 0 },
  { id: 'count-them', text: 'Count your reps in every single interval.', fits: (s) => isTimedIntervals(s.format) && s.rounds.some((r) => r.steps.some((step) => hasPace(step.exerciseId))), check: ({ facts }) => facts.countable > 0 && facts.counted === facts.countable },
  { id: 'clean-sheet', text: 'Finish every set before its minute runs out.', fits: (s) => s.format === 'emom', check: ({ facts }) => facts.clean },
  { id: 'minute-eight', text: 'Still be standing after minute eight.', fits: (s) => s.format === 'death_by', check: ({ facts }) => facts.windows >= 8 || facts.clean },
  { id: 'no-pause', text: 'Leave the pause button alone.', check: ({ facts }) => facts.pauses === 0 },
  { id: 'podium', text: 'Come home with a medal. Any colour.', check: ({ medal }) => medal !== null },
  { id: 'three-courses', text: 'Have all three courses: warm-up, fight, cool-down.', check: ({ courses }) => courses },
];

/** These run on honour. */
export const SILLY: readonly Dare[] = [
  { id: 'slow-motion', text: 'Do the very last rep in slow motion. Sound effects are mandatory.' },
  { id: 'victory-pose', text: 'Finish with a victory pose and hold it for ten seconds.' },
  { id: 'bow', text: 'Bow to the monster before you start. We are not animals.' },
  { id: 'documentary', text: 'Narrate one set like a wildlife documentary.' },
  { id: 'poker-face', text: 'Keep a completely straight face for the whole last set.' },
  { id: 'socks', text: 'Wear two socks that have never met before.' },
  { id: 'theme-song', text: 'Pick a theme song and hum it through one whole set.' },
  { id: 'compliment', text: 'Pay the monster one honest compliment while you rest.' },
  { id: 'starter', text: 'Get somebody to say “go”. Pets count. So do plants.' },
  { id: 'smile', text: 'Smile through the last five reps. Teeth included.' },
  { id: 'roar', text: 'Roar once. The volume is your business.' },
  { id: 'commentator', text: 'Announce your last set like a sports commentator losing their voice.' },
  { id: 'thank-floor', text: 'Thank the floor at the end. It was there for you.' },
  { id: 'counting', text: 'Count one set in a language you barely speak.' },
  { id: 'entrance', text: 'Walk to your spot in slow motion, as if somebody were filming.' },
  { id: 'left-leg', text: 'Give your left leg a name. Thank it by name at the end.' },
  { id: 'backwards', text: 'Count one set backwards. Somehow it is shorter.' },
  { id: 'invisible-crowd', text: 'Wave to the crowd at half time. There is always a crowd.' },
  { id: 'old-master', text: 'Do the first set as a very old kung-fu master.' },
  { id: 'whisper', text: 'Whisper “is that all?” after the hardest set.' },
  { id: 'title', text: 'Give this fight a film title. The worse, the better.' },
  { id: 'spectator', text: 'Put a chair in the front row and do not let it down.' },
  { id: 'cape', text: 'Wear something as a cape for one round. A towel is a cape.' },
  { id: 'handshake', text: 'Shake your own hand at the end. Firmly.' },
  { id: 'weather', text: 'Between two sets, give the weather forecast for this room.' },
  { id: 'robot', text: 'Do one whole set as a robot whose battery is low.' },
  { id: 'interview', text: 'Give a post-fight interview. Blame the shoes.' },
  { id: 'autograph', text: 'Sign an autograph afterwards, for whoever is nearest.' },
  { id: 'high-five', text: 'High-five a wall after every round. It has waited for this.' },
  { id: 'villain', text: 'Laugh like a villain at the halfway point.' },
  { id: 'polite-push', text: 'Say “excuse me” to the floor on your first push-up.', fits: uses('push-up', 'knee-push-up', 'tempo-push-up') },
  { id: 'invisible-chair', text: 'On one squat, sit down as if there were a chair. There is no chair.', fits: uses('air-squat', 'sumo-squat', 'tempo-squat') },
  { id: 'feather', text: 'Come down in every lunge so softly that nobody hears it.', fits: uses('reverse-lunge', 'walking-lunge', 'lunge-knee-drive') },
  { id: 'chorus', text: 'Sing one whole chorus during the longest hold.', fits: holds(30) },
  { id: 'band-name', text: 'Your resistance band is starting a band. Name the band.', fits: uses('band-row', 'band-curl', 'band-pull-apart', 'band-chest-press', 'band-deadlift', 'band-twist') },
  { id: 'new-move', text: 'Invent one new move in the victory dance and give it a name.', fits: uses('victory-dance') },
  { id: 'silent', text: 'Land every step so softly that the neighbours think you moved out.', fits: uses('march', 'step-jack', 'skater-step', 'sneak-walk') },
];

/** For the slow days. */
export const CALM: readonly Dare[] = [
  { id: 'yawn', text: 'Yawn once on purpose, with your whole face.' },
  { id: 'long-breath', text: 'Finish with the longest breath out of your week.' },
  { id: 'jaw', text: 'Catch your jaw being tense, and tell it to go home.' },
  { id: 'slowest', text: 'Be the slowest living thing in the building.' },
  { id: 'listen', text: 'Find three sounds you had not noticed before.' },
  { id: 'phone-away', text: 'When it ends, stay down for ten breaths before you touch the phone.' },
  { id: 'cat', text: 'Stretch like a cat that pays no rent.' },
  { id: 'nothing', text: 'Do absolutely nothing for one full minute afterwards.' },
];

const ALL = new Map([...PROOF, ...SILLY, ...CALM].map((d) => [d.id, d]));
export const dareById = (id: string): Dare | null => ALL.get(id) ?? null;

const DAY_MS = 86_400_000;
const anyDay = (list: readonly Dare[]) => list.filter((d) => !d.fits);
const picky = (list: readonly Dare[]) => list.filter((d) => d.fits);
const SILLY_ANY = anyDay(SILLY);
const SILLY_PICKY = picky(SILLY);
const PROOF_ANY = anyDay(PROOF);
const PROOF_PICKY = picky(PROOF);

/**
 * The dare that goes with a workout on a local date (YYYY-MM-DD). Days take turns between the ones
 * the app can check and the silly ones, so no weekday is always serious.
 *
 * Every silly dare has its own place in the calendar. One that only suits some workouts gives its
 * day away when it does not fit, which is what keeps any of them from coming back too soon.
 */
export function dareFor(date: string, workout: { kind?: string | null; structure: WorkoutStructure }): Dare {
  const day = Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
  if ((workout.kind ?? 'benchmark') !== 'benchmark') return CALM[Math.floor(day / 7) % CALM.length];
  const turn = Math.floor(day / 2);
  if (day % 2 === 0) {
    const special = SILLY_PICKY[Math.floor(turn / 3) % SILLY_PICKY.length];
    return turn % 3 === 0 && special.fits!(workout.structure) ? special : at(SILLY_ANY, turn);
  }
  const fitting = PROOF_PICKY.filter((d) => d.fits!(workout.structure));
  // Two turns in three go to a dare about this very workout. Those turns are counted on their own,
  // or a list of three would never reach its first one.
  const nth = Math.floor(turn / 3) * 2 + (turn % 3) - 1;
  return turn % 3 && fitting.length ? fitting[nth % fitting.length] : PROOF_ANY[(Math.floor(turn / 3) + turn) % PROOF_ANY.length];
}

/** Walks a list in big steps that visit everybody before anybody twice. */
function at(list: readonly Dare[], turn: number): Dare {
  let step = Math.max(1, Math.round(list.length * 0.38));
  while (gcd(step, list.length) !== 1) step += 1;
  return list[(turn * step) % list.length];
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
