import { amrap, boss, chipper, deathBy, emom, hold, intervals, ladder, pyramid, rep, rounds, tabata } from './structures';
import type { EquipmentId, WorkoutDraft } from './types';

/**
 * Workouts written for the daily plan (see ./daily.ts). House rules: a mat and a band at most,
 * nobody has to jump, and nothing leans on the neck, so any of them can turn up on any morning.
 */
type Spec = Omit<WorkoutDraft, 'id' | 'format' | 'progressionTier' | 'equipment'> & { equipment?: EquipmentId[] };

export const daily = (w: Spec): WorkoutDraft => ({
  ...w,
  id: `w-${w.slug}`,
  format: w.structure.format,
  equipment: w.equipment ?? ['bodyweight'],
  progressionTier: w.difficulty === 'beginner' ? 'foundation' : w.difficulty === 'intermediate' ? 'standard' : w.difficulty,
});

const STRONG: WorkoutDraft[] = [
  daily({
    slug: 'snooze', name: 'SNOOZE', symbol: '⏰', focus: 'strength_endurance', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#FF5D5D',
    description: 'Three rounds that start lying down and end on your feet: the most honest way out of bed ever written.',
    notes: ['The floor moves are the warm-up. Let them be slow in round one.', 'Tempo squats: three seconds down, one still, then stand up like you mean it.'],
    structure: rounds(3, [rep('glute-bridge', 15), rep('dead-bug', 12), rep('bird-dog', 10), rep('push-up', 10), rep('tempo-squat', 10), rep('reverse-lunge', 16)], 45),
  }),
  daily({
    slug: 'mammoth', name: 'MAMMOTH', symbol: '🦣', focus: 'full_body', difficulty: 'intermediate', equipment: ['band'], identityColor: '#A9693F',
    description: 'Four slow, heavy rounds of squats, rows, push-ups and hinges. Nothing here is fast, and nothing here is small.',
    notes: ['Every rep has a slow way down. If the clock looks bad, you are doing it right.', 'Pick a band that makes the last three rows an argument.'],
    structure: rounds(4, [rep('tempo-squat', 12), rep('band-row', 15), rep('tempo-push-up', 8), rep('band-deadlift', 15)], 75),
  }),
  daily({
    slug: 'gargoyle', name: 'GARGOYLE', symbol: '🗿', focus: 'strength_endurance', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#9097A8',
    description: 'Stone still, four times over: a wall sit, a horse stance, and slow push-ups to remind you that you can move.',
    notes: ['Breathe out slowly through the holds; the shaking is allowed.', 'Holding still is the work. Do not rush the parts between.'],
    structure: rounds(4, [hold('wall-sit', 45), rep('tempo-push-up', 6), hold('horse-stance', 40), rep('bridge-march', 20)], 45),
  }),
  daily({
    slug: 'couch', name: 'COUCH', symbol: '🛋', focus: 'full_body', difficulty: 'intermediate', identityColor: '#4FA38C',
    description: 'Fifteen minutes, one small set at the top of each. Finish early and you may sit down. Briefly.',
    notes: ['Aim to finish each set with 20 seconds left. That is your rest, and it is a good one.'],
    structure: emom(15, [[rep('sumo-squat', 14)], [rep('push-up', 10)], [rep('lunge-knee-drive', 12)]]),
  }),
  daily({
    slug: 'inbox', name: 'INBOX', symbol: '📨', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#6FA8FF',
    description: 'Eleven unread messages and one Monday. Archive them slowly, one heavy set at a time, until the number says zero.',
    notes: ['Answer them in order. Reading ahead has never made an inbox smaller.', 'The slow sets are slow on purpose: three seconds down, every time.'],
    structure: chipper([
      rep('sumo-squat', 20), rep('tempo-push-up', 8), hold('wall-sit', 45), rep('band-row', 20), rep('push-up', 15), rep('band-deadlift', 20),
      rep('reverse-lunge', 24), rep('dead-bug', 16), rep('band-pull-apart', 20), rep('tempo-squat', 12), rep('glute-bridge', 25),
    ]),
  }),
  daily({
    slug: 'piano', name: 'PIANO', symbol: '🎹', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#8C7BD9',
    description: 'A piano has 88 keys, so every round has 88 reps. Three rounds, all of them slow, none of them in tune.',
    notes: ['Set down the piano between moves, not in the middle of one.', 'Rows and hinges: count two on the way back.'],
    structure: rounds(3, [rep('sumo-squat', 18), rep('band-row', 20), rep('push-up', 14), rep('band-deadlift', 18), rep('glute-bridge', 18)], 60),
  }),
];

const TURBO: WorkoutDraft[] = [
  daily({
    slug: 'turbo', name: 'TURBO', symbol: '🐌', focus: 'cardio', difficulty: 'beginner', identityColor: '#8FD18B',
    description: 'Twelve bursts of 40 seconds. Your heart goes fast, your feet stay on the floor, the neighbours stay asleep.',
    notes: ['You should be able to say one short sentence, not two.', 'Count reps, then try to match the number in the last lap.'],
    structure: intervals(40, 20, 12, ['march', 'step-jack', 'skater-step', 'knee-strike']),
  }),
  daily({
    slug: 'buzz', name: 'BUZZ', symbol: '🦟', focus: 'conditioning', difficulty: 'intermediate', identityColor: '#7D86A8',
    description: 'Three quiet Tabatas: step jacks, squats and skaters. Twenty seconds on, ten off, and it never quite leaves you alone.',
    notes: ['Go hard for four intervals, then find out who you are in the other four.'],
    structure: tabata(['step-jack', 'air-squat', 'skater-step']),
  }),
  daily({
    slug: 'popcorn', name: 'POPCORN', symbol: '🍿', focus: 'conditioning', difficulty: 'intermediate', identityColor: '#F0524F',
    description: 'One squat and one push-up in the first minute, two of each in the second. It is funny until about minute nine.',
    notes: ['Rest as long as you can in the early minutes. You will miss them.', 'The fight ends when a minute beats you, not when you get bored.'],
    structure: deathBy([rep('air-squat', 1), rep('push-up', 1)]),
  }),
  daily({
    slug: 'elevator', name: 'ELEVATOR', symbol: '🛗', focus: 'conditioning', difficulty: 'intermediate', identityColor: '#8C93A8',
    description: 'Seven floors up, six floors down. The higher you are, the more reps on the floor, and there are no stairs to blame.',
    notes: ['Going up, breathe. At the top, do not look down. On the way down, press the button and go.'],
    structure: pyramid(7, [rep('air-squat', 2), rep('push-up', 1), rep('skater-step', 2)]),
  }),
  daily({
    slug: 'parcel', name: 'PARCEL', symbol: '📦', focus: 'cardio', difficulty: 'intermediate', identityColor: '#D79A5B',
    description: 'The courier says you were not at home. You were. A twelve-scene chase across town, on quiet feet, for a cardboard box.',
    notes: ['It is a long chase: start at a jog, not at a sprint.', 'Land on soft feet all the way. The parcel says "fragile". The neighbours say worse.'],
    structure: chipper([
      rep('march', 70), rep('step-jack', 40), rep('skater-step', 34), rep('lunge-knee-drive', 14), rep('sneak-walk', 16), rep('march', 90),
      rep('knee-strike', 36), rep('duck-walk', 20), rep('front-kick', 24), rep('top-shelf', 14), rep('skater-step', 34), hold('victory-dance', 45),
    ]),
  }),
  daily({
    slug: 'squirrel', name: 'SQUIRREL', symbol: '🐿', focus: 'cardio', difficulty: 'beginner', identityColor: '#D9773F',
    description: 'Fourteen minutes, and every lap buries one nut. Dodge, reach, squat, dig, and try to remember where you put the last one.',
    notes: ['A lap you can repeat beats a lap you can brag about.', 'Top Shelf: reach for the nut on your toes, then sit down with it.'],
    structure: amrap(14, [rep('skater-step', 20), rep('top-shelf', 8), rep('air-squat', 10), rep('step-jack', 20)]),
  }),
  daily({
    slug: 'traffic', name: 'TRAFFIC', symbol: '🚦', focus: 'conditioning', difficulty: 'beginner', identityColor: '#F2B53C',
    description: 'Green: go. Yellow: slow. Red: freeze. Eighteen changes of the light, and nobody is allowed to honk.',
    notes: ['On red you stand still for real. That is where you get your breath back.', 'Yellow means deep and slow, not "faster before it turns".'],
    structure: intervals(30, 15, 18, ['step-jack', 'sumo-squat', 'horse-stance', 'skater-step', 'knee-push-up', 'crane-stance']),
  }),
];

const TALL: WorkoutDraft[] = [
  daily({
    slug: 'shrimp', name: 'SHRIMP', symbol: '🦐', focus: 'upper', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#FF9E80',
    description: 'For everyone who folds in half over a laptop: rows, wall slides and pull-aparts that unroll you one round at a time.',
    notes: ['Shoulder blades go back and down, never up toward the ears.', 'Chin stays level. The band comes to you; your head does not go to the band.'],
    structure: rounds(4, [rep('band-row', 15), rep('wall-slide', 8), rep('band-pull-apart', 15), rep('glute-bridge', 15)], 30),
  }),
  daily({
    slug: 'turtle', name: 'TURTLE', symbol: '🐢', focus: 'upper', difficulty: 'beginner', equipment: ['band', 'mat'], identityColor: '#7CC86A',
    description: 'Slow and steady for the whole back of you: hinges, rows, bird dogs and pull-aparts in four calm rounds.',
    notes: ['Slow is the point. Each return takes twice as long as each pull.', 'Neck long, jaw loose, shoulders out of your ears.'],
    structure: rounds(4, [rep('band-deadlift', 14), rep('band-row', 12), rep('bird-dog', 10), rep('band-pull-apart', 12)], 30),
  }),
  daily({
    slug: 'umbrella', name: 'UMBRELLA', symbol: '🌂', focus: 'upper', difficulty: 'beginner', equipment: ['band'], identityColor: '#5AA9E6',
    description: 'Open, up, close: three Tabatas for the back, the calves and the shoulder blades. Forecast: excellent posture.',
    notes: ['Open the band with the shoulder blades, not with the hands.', 'Ears far away from the shoulders, like under real rain.'],
    structure: tabata(['band-pull-apart', 'calf-raise', 'band-row']),
  }),
  daily({
    slug: 'meerkat', name: 'MEERKAT', symbol: '👀', focus: 'full_body', difficulty: 'beginner', equipment: ['band', 'mat'], identityColor: '#D8A76A',
    description: 'Sixteen minutes on lookout. At the top of every minute you pop up, do your job, and scan the horizon until the next one.',
    notes: ['Finish every rep as tall as you can. Taller. There you go.', 'What is left of the minute is for breathing and looking important.'],
    structure: emom(16, [[rep('top-shelf', 10)], [rep('band-row', 14)], [rep('calf-raise', 18)], [rep('bird-dog', 12)]]),
  }),
  daily({
    slug: 'cobra', name: 'COBRA', symbol: '🐍', focus: 'upper', difficulty: 'intermediate', equipment: ['band'], identityColor: '#58B368',
    description: 'Rise five steps out of the basket, sink four back in. Rows, hinges and wall slides, and a spine that enjoys the music.',
    notes: ['Grow one step at a time. The top rung is the long one.', 'Hinge from the hips with a long neck, and look a little ahead of your toes.'],
    structure: pyramid(5, [rep('band-row', 3), rep('hip-hinge', 2), rep('wall-slide', 1)]),
  }),
];

const FIGHT: WorkoutDraft[] = [
  daily({
    slug: 'ninja', name: 'NINJA', symbol: '🥷', focus: 'full_body', difficulty: 'intermediate', identityColor: '#5E6AA8',
    description: 'Tiptoes, side kicks and balance in five silent rounds. If anybody hears you, start again. (Do not start again.)',
    notes: ['Land every step on the ball of the foot.', 'Kick at knee height first. Quiet and clean beats high.'],
    structure: rounds(5, [rep('sneak-walk', 20), rep('push-up', 10), rep('side-kick', 12), hold('crane-stance', 40)], 30),
  }),
  daily({
    slug: 'crane', name: 'CRANE', symbol: '🕊', focus: 'lower', difficulty: 'intermediate', identityColor: '#F3F4F8',
    description: 'One leg at a time: balance, slow kicks and single-leg hinges. Looks elegant from far away.',
    notes: ['Hold a finger on a wall if you need it. The leg still works.', 'Halfway through every hold the clock waits while you change legs.'],
    structure: rounds(4, [hold('crane-stance', 40), rep('front-kick', 16), rep('single-leg-deadlift', 14), hold('horse-stance', 40)], 45),
  }),
  daily({
    slug: 'bouncer', name: 'BOUNCER', symbol: '🕶', focus: 'strength_endurance', difficulty: 'intermediate', identityColor: '#6B7192',
    description: 'Knees, wide squats, push-ups and front kicks. Your name is not on the list, so you will have to insist.',
    notes: ['Stand tall between moves. He respects posture.', 'Knee strikes: hips forward, chest proud, hands pull down.'],
    structure: rounds(5, [rep('knee-strike', 20), rep('sumo-squat', 15), rep('push-up', 10), rep('front-kick', 16)], 45),
  }),
  daily({
    slug: 'goose', name: 'GOOSE', symbol: '🪿', focus: 'conditioning', difficulty: 'intermediate', identityColor: '#FFB04A',
    description: 'Twelve rounds of kicks, knees and duck walks against the angriest bird in the park. Do not make eye contact.',
    notes: ['Duck walk as low as the knees allow and no lower.', 'Kick with one leg until the screen says to change. Geese like order.'],
    structure: intervals(40, 20, 12, ['front-kick', 'duck-walk', 'knee-strike', 'side-kick']),
  }),
  daily({
    slug: 'raccoon', name: 'RACCOON', symbol: '🦝', focus: 'full_body', difficulty: 'intermediate', identityColor: '#8A93A6',
    description: 'A museum, one piece of very old cheese, thirteen scenes. In through the roof, past the lasers and out before breakfast.',
    notes: ['The tiptoes are your rest. Take them slowly and nobody will hear you breathe.', 'Freeze means freeze: eyes on one point, ribs over the hips.'],
    structure: chipper([
      rep('rope-pull', 40), rep('sneak-walk', 20), hold('crane-stance', 40), rep('duck-walk', 24), rep('sumo-squat', 20), rep('hip-hinge', 15), rep('sneak-walk', 20),
      hold('horse-stance', 35), rep('side-kick', 20), rep('knee-strike', 40), rep('front-kick', 24), rep('rope-pull', 50), hold('victory-dance', 40),
    ]),
  }),
  daily({
    slug: 'knight', name: 'KNIGHT', symbol: '🛡', focus: 'strength_endurance', difficulty: 'intermediate', identityColor: '#A9B4C8',
    description: 'Five jousts: fencing lunges, push-ups in full armour, a horse stance, because somebody has to be the horse, and a kick at the shield.',
    notes: ['The arm arrives first, then the front foot. Swap sides halfway through the lunges.', 'Getting up in armour is slow. Keep the push-ups in one straight line.'],
    structure: rounds(5, [rep('fencing-lunge', 16), rep('push-up', 10), hold('horse-stance', 30), rep('front-kick', 16)], 45),
  }),
  daily({
    slug: 'kangaroo', name: 'KANGAROO', symbol: '🦘', focus: 'conditioning', difficulty: 'intermediate', identityColor: '#D98E5F',
    description: 'Fifteen one-minute rounds, like a real title fight, except that the referee is a baby in a pocket.',
    notes: ['Work first, then hands on hips until the bell.', 'Knees drive forward, not up to your nose. Stay tall.'],
    structure: emom(15, [[rep('knee-strike', 19)], [rep('push-up', 10)], [rep('side-kick', 16)]]),
  }),
];

/** Shuffled once, so the cards are a surprise the first time and a benchmark ever after. */
const DECK = [
  rep('push-up', 7), rep('sumo-squat', 12), rep('dead-bug', 10), rep('push-up', 11), rep('bridge-march', 20), rep('sumo-squat', 15), rep('push-up', 5), rep('dead-bug', 14),
  rep('sumo-squat', 21), rep('push-up', 8), rep('bridge-march', 30), rep('reverse-lunge', 18), rep('push-up', 13), rep('dead-bug', 12), rep('sumo-squat', 18), rep('push-up', 10),
];

const FLEX: WorkoutDraft[] = [
  daily({
    slug: 'lobster', name: 'LOBSTER', symbol: '🦞', focus: 'upper', difficulty: 'intermediate', equipment: ['band'], identityColor: '#E5404A',
    description: 'Arm day with a band: curls, presses, rows and push-ups, four times. Sleeves are optional by round three.',
    notes: ['Shorten the band until the last three curls are slow.', 'Shoulders stay down in every move. Big arms, quiet neck.'],
    structure: rounds(4, [rep('band-curl', 15), rep('band-chest-press', 15), rep('band-row', 15), rep('push-up', 10)], 45),
  }),
  daily({
    slug: 'noodle', name: 'NOODLE', symbol: '🍜', focus: 'core', difficulty: 'beginner', equipment: ['mat'], identityColor: '#E5484D',
    description: 'Core work with your head on the floor: dead bugs, bridge marches, toe taps and bird dogs. No sit-ups were harmed.',
    notes: ['If the low back lifts off the mat, make the move smaller.', 'Breathe out on every effort. Quietly, with dignity.'],
    structure: rounds(4, [rep('dead-bug', 14), rep('bridge-march', 24), rep('toe-tap', 20), rep('bird-dog', 12)], 30),
  }),
  daily({
    slug: 'joker', name: 'JOKER', symbol: '🃏', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#7C5CFF',
    description: 'A shuffled deck of sixteen cards. You never know what is next, and somehow it is always push-ups.',
    notes: ['One card at a time. Do not read ahead, it only encourages him.'],
    structure: ladder(DECK.length, (n) => [DECK[n - 1]]),
  }),
  daily({
    slug: 'peacock', name: 'PEACOCK', symbol: '🦚', focus: 'upper', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#2FB5A8',
    description: 'Three Tabatas for showing off: curls, push-ups and toe taps. Mirrors are allowed. Encouraged, even.',
    notes: ['Curls: pick a band you can move for all eight intervals.', 'Push-ups: go to the knees before the form goes.'],
    structure: tabata(['band-curl', 'push-up', 'toe-tap']),
  }),
  daily({
    slug: 'burger', name: 'BURGER', symbol: '🍔', focus: 'upper', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#E8A33D',
    description: 'Eleven layers from bun to bun. You eat your way down, and yes, the second half is the first one upside down.',
    notes: ['Split the patties in two before your arms do it for you.', 'Lettuce and onion are core work: low back on the mat, slow heels.'],
    structure: chipper([
      rep('push-up', 16), rep('toe-tap', 30), rep('band-curl', 20), rep('dead-bug', 18), rep('band-chest-press', 25), rep('bridge-march', 30),
      rep('band-chest-press', 25), rep('dead-bug', 18), rep('band-curl', 20), rep('toe-tap', 30), rep('push-up', 16),
    ]),
  }),
  daily({
    slug: 'accordion', name: 'ACCORDION', symbol: '🪗', focus: 'upper', difficulty: 'beginner', equipment: ['band', 'mat'], identityColor: '#E05D6F',
    description: 'Squeeze, stretch, squeeze. The band sets open from four reps to sixteen and fold back down, and it plays the whole time.',
    notes: ['Slow out, slower back. The band should never snap you shut.', 'Toe taps: exhale as the heel goes down, like letting the air out.'],
    structure: ladder(7, (n) => {
      const k = [4, 8, 12, 16, 12, 8, 4][n - 1];
      return [rep('band-chest-press', k), rep('band-pull-apart', k), rep('toe-tap', k * 2)];
    }),
  }),
  daily({
    slug: 'shaker', name: 'SHAKER', symbol: '🥤', focus: 'upper', difficulty: 'intermediate', equipment: ['band'], identityColor: '#5FC6B5',
    description: 'One scoop in the first minute, two in the second. A scoop is a push-up and a curl. Do not smell it.',
    notes: ['In the first five minutes the rest is on the house. Take all of it.', 'Go to the knees on push-ups before the hips start to sag.'],
    structure: deathBy([rep('push-up', 1), rep('band-curl', 1)]),
  }),
];

const BOSS: WorkoutDraft[] = [
  daily({
    slug: 'kraken', name: 'KRAKEN', symbol: '🐙', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#9B5DE5',
    description: 'Eight arms, eight moves, eight reps, four times around. Cut one arm off and another one is already holding a band.',
    notes: ['Lay out the band and the mat first. Changing places costs more than the reps.', 'Eight reps are few, so make them beautiful.'],
    structure: rounds(4, [rep('air-squat', 8), rep('push-up', 8), rep('lunge-knee-drive', 8), rep('band-row', 8), rep('band-deadlift', 8), rep('band-pull-apart', 8), rep('glute-bridge', 8), rep('dead-bug', 8)], 60),
  }),
  daily({
    slug: 'hydra', name: 'HYDRA', symbol: '🐲', focus: 'full_body', difficulty: 'advanced', equipment: ['mat'], identityColor: '#4FBF8B',
    description: 'Round one has one move. Beat it and two grow back. By round six you are arguing with all of them at once.',
    notes: ['The first three rounds are a warm-up in disguise. Do not spend them.', 'Rounds five and six are the fight.'],
    structure: ladder(6, (n) => [rep('sumo-squat', 15), rep('push-up', 10), rep('reverse-lunge', 16), rep('glute-bridge', 15), rep('lunge-knee-drive', 12), rep('dead-bug', 12)].slice(0, n)),
  }),
  daily({
    slug: 'ufo', name: 'UFO', symbol: '🛸', focus: 'full_body', difficulty: 'intermediate', equipment: ['band'], identityColor: '#8BE0C8',
    description: 'Eighteen minutes, as many laps as you can before it leaves orbit. Squats, rows, push-ups, knee drives, again.',
    notes: ['First lap at the pace you want for the last one.', 'Write down nothing, remember everything: the app counts your laps.'],
    structure: amrap(18, [rep('air-squat', 15), rep('band-row', 12), rep('push-up', 8), rep('lunge-knee-drive', 12)]),
  }),
  daily({
    slug: 'jackpot', name: 'JACKPOT', symbol: '🎰', focus: 'full_body', difficulty: 'intermediate', identityColor: '#FFC24B',
    description: 'Seven rounds of 7, 14 and 21. The house always wins, except on Saturdays.',
    notes: ['Push-ups in one go every round: that is the whole game.', 'Squats are where you can speed up without paying for it.'],
    structure: rounds(7, [rep('push-up', 7), rep('reverse-lunge', 14), rep('air-squat', 21)]),
  }),
  daily({
    slug: 'manager', name: 'MANAGER', symbol: '💼', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#7C8BB8',
    description: 'A boss in four meetings. Each one runs longer than the last, and the final one starts on a Friday at 17:59.',
    notes: ['Phase one is a warm-up with a tie on. Keep something for phase four.', 'The breaks between the meetings are yours. Take all of them.'],
    structure: boss([
      [rep('march', 60), rep('air-squat', 20), rep('push-up', 10)],
      [hold('wall-sit', 60), rep('band-row', 20), rep('bird-dog', 16)],
      [rep('push-up', 15), rep('sumo-squat', 25), rep('lunge-knee-drive', 16), rep('band-deadlift', 20)],
      [rep('step-jack', 40), rep('air-squat', 20), rep('push-up', 10), rep('glute-bridge', 25), rep('skater-step', 30)],
    ], 60),
  }),
  daily({
    slug: 'cerberus', name: 'CERBERUS', symbol: '🐕', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#C97B4A',
    description: 'Three heads, three phases. The first wants to play, the second wants to fight, and the third just wants to go for a walk.',
    notes: ['Quick feet with the first head, strong ones with the second, long steps with the third.', 'Sit down between the heads if you like. They will not mind.'],
    structure: boss([
      [rep('step-jack', 40), rep('skater-step', 30), rep('top-shelf', 12), rep('air-squat', 20)],
      [rep('push-up', 15), rep('front-kick', 24), rep('sumo-squat', 20), rep('knee-strike', 30), rep('push-up', 10)],
      [rep('reverse-lunge', 30), rep('band-row', 20), rep('bridge-march', 40), rep('dead-bug', 16), rep('march', 60)],
    ], 75),
  }),
  daily({
    slug: 'wizard', name: 'WIZARD', symbol: '🧙', focus: 'full_body', difficulty: 'intermediate', equipment: ['band', 'mat'], identityColor: '#7A6BE0',
    description: 'Four spells, none of them pronounced correctly: heavy legs, tiny arms, no floor, and then the whole book at once.',
    notes: ['Tempo squats: three seconds down. That is the spell, you cannot skip it.', 'In the third phase look at one point and let everything else wobble.'],
    structure: boss([
      [rep('tempo-squat', 12), rep('sumo-squat', 20), hold('horse-stance', 40)],
      [rep('band-curl', 20), rep('push-up', 15), rep('band-chest-press', 20)],
      [hold('crane-stance', 40), rep('side-kick', 20), rep('single-leg-deadlift', 16)],
      [rep('lunge-knee-drive', 16), rep('band-row', 20), rep('dead-bug', 16), rep('fencing-lunge', 20), rep('step-jack', 40)],
    ], 60),
  }),
];

const SLOW: WorkoutDraft[] = [
  daily({
    slug: 'sloth', name: 'SLOTH', symbol: '🦥', focus: 'mobility', difficulty: 'beginner', equipment: ['mat'], identityColor: '#A98B6B', kind: 'flow',
    description: 'Twelve minutes at sloth speed for the hips, the spine and the bits in between. There is no way to be late.',
    notes: ['Move at half the speed you think is slow.', 'One-sided moves stop in the middle, so you can change over without losing a second.'],
    structure: intervals(50, 10, 12, ['cat-cow', 'open-book', 'hip-flexor-stretch', 'worlds-greatest-stretch', 'bird-dog', 'child-pose']),
  }),
  daily({
    slug: 'puddle', name: 'PUDDLE', symbol: '💧', focus: 'mobility', difficulty: 'beginner', equipment: ['mat'], identityColor: '#6FC3F2', kind: 'flow',
    description: 'Melt from the head down until you are flat and vaguely reflective. Long, quiet holds, nothing to win.',
    notes: ['Breathe out for longer than you breathe in.', 'A stretch should feel like a yawn, not like a negotiation.'],
    structure: rounds(1, [hold('box-breather', 75), rep('cat-cow', 10), hold('hip-flexor-stretch', 120), hold('open-book', 120), hold('doorway-chest-stretch', 80), rep('glute-bridge', 12), hold('child-pose', 90), hold('box-breather', 75)]),
  }),
  daily({
    slug: 'pillow', name: 'PILLOW', symbol: '🛏', focus: 'mobility', difficulty: 'beginner', equipment: ['mat'], identityColor: '#B9C2FF', kind: 'flow',
    description: 'A flow that never stands up. Bridges, dead bugs and open books you could almost do in bed.',
    notes: ['Slow enough that nobody can tell whether you are training or sleeping.'],
    structure: rounds(2, [rep('glute-bridge', 12), rep('toe-tap', 16), hold('open-book', 60), rep('dead-bug', 10), hold('child-pose', 45), hold('box-breather', 45)]),
  }),
  daily({
    slug: 'teapot', name: 'TEAPOT', symbol: '🫖', focus: 'mobility', difficulty: 'beginner', identityColor: '#7FB8D8', kind: 'flow',
    description: 'Ten minutes standing up, for shoulders and neck, while the kettle does its thing. No floor, no equipment, no hurry.',
    notes: ['Hands stay off the head in the neck stretches; the weight of the head is enough.', 'Everything stays in an easy range. Looser, never pulled.'],
    structure: rounds(1, [hold('arm-circles', 50), rep('wall-slide', 10), hold('doorway-chest-stretch', 80), rep('chin-tuck', 8), hold('head-turn', 60), rep('hip-hinge', 12), hold('side-neck-stretch', 60), hold('leg-swings', 60), hold('box-breather', 90)]),
  }),
  daily({
    slug: 'lava-lamp', name: 'LAVA LAMP', symbol: '🫧', focus: 'mobility', difficulty: 'beginner', equipment: ['mat'], identityColor: '#FF6FAE', kind: 'flow',
    description: 'Rise slowly, change your mind, sink slowly. Two warm loops for the hips and the spine, at the speed of wax.',
    notes: ['Let one move finish before the next one starts. Wax does not hurry.', 'Halfway through the hip flexors and the open books, float over to the other side.'],
    structure: rounds(2, [hold('child-pose', 45), rep('cat-cow', 8), rep('glute-bridge', 12), hold('hip-flexor-stretch', 70), rep('hip-hinge', 10), hold('open-book', 60), hold('box-breather', 40)]),
  }),
  daily({
    slug: 'bonsai', name: 'BONSAI', symbol: '🪴', focus: 'mobility', difficulty: 'beginner', identityColor: '#7DBB6A', kind: 'flow',
    description: 'Balance, tall shoulders and quiet breathing, all standing up. Nothing grows today, at least not so that you would notice.',
    notes: ['Look at one leaf on the wall while you balance. Wobbling is also growing.', 'Crane stance and leg swings: change legs halfway, so that both sides grow.'],
    structure: rounds(2, [hold('crane-stance', 60), rep('wall-slide', 6), hold('arm-circles', 30), rep('chin-tuck', 6), hold('doorway-chest-stretch', 50), rep('calf-raise', 15), hold('leg-swings', 40), hold('box-breather', 50)]),
  }),
];

const AROUND: WorkoutDraft[] = [
  daily({
    slug: 'toaster', name: 'TOASTER', symbol: '🍞', focus: 'mobility', difficulty: 'beginner', identityColor: '#F2A65A', kind: 'warmup',
    description: 'Six minutes from bread to toast. No floor, no equipment, works in socks.',
    notes: ['Start at half effort; the last two intervals should feel warm.'],
    structure: intervals(40, 5, 8, ['march', 'arm-circles', 'hip-hinge', 'leg-swings', 'lateral-lunge', 'step-jack', 'wall-slide', 'skater-step']),
  }),
  daily({
    slug: 'bathtub', name: 'BATHTUB', symbol: '🛁', focus: 'mobility', difficulty: 'beginner', equipment: ['mat'], identityColor: '#A6D8F0', kind: 'cooldown',
    description: 'Hips, spine and breath after a day of legs. Bring your own bubbles.',
    notes: ['Hip flexors and open books: turn over when the clock stops for you.', 'Finish when the breathing is boring.'],
    structure: rounds(1, [hold('hip-flexor-stretch', 80), hold('open-book', 80), hold('worlds-greatest-stretch', 60), hold('child-pose', 60), hold('box-breather', 75)]),
  }),
];

/** They only come out on their own day, but the library keeps the door open all year. */
const HOLIDAYS: WorkoutDraft[] = [
  daily({
    slug: 'midnight', name: 'MIDNIGHT', symbol: '🕛', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#C9B8FF',
    description: 'A countdown you can feel: ten of everything, then nine, then eight. At zero you dance, because that is the rule.',
    notes: ['Ten to seven is the long part. After that it falls apart quickly, in a good way.', 'The dance is not optional.'],
    structure: ladder(10, (n) => {
      const left = 11 - n;
      const steps = [rep('air-squat', left), rep('push-up', left), rep('reverse-lunge', left * 2), rep('dead-bug', left)];
      return n === 10 ? [...steps, hold('victory-dance', 60)] : steps;
    }),
  }),
  daily({
    slug: 'hatchling', name: 'HATCHLING', symbol: '🐣', focus: 'full_body', difficulty: 'beginner', equipment: ['mat'], identityColor: '#FFD84A',
    description: 'The first one of the year: small, friendly and slightly confused, like all of us today.',
    notes: ['Nobody sets records on this day. Showing up is the record.'],
    structure: rounds(3, [hold('march', 45), rep('sumo-squat', 12), rep('knee-push-up', 10), rep('glute-bridge', 15), hold('victory-dance', 30)], 30),
  }),
  daily({
    slug: 'cupid', name: 'CUPID', symbol: '💘', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#FF7FB0',
    description: 'Fourteen of each, for the fourteenth. Do it with somebody, or with the person who is always there: you.',
    notes: ['With a partner: one works, one counts, then swap every move.'],
    structure: rounds(4, [rep('skater-step', 14), rep('sumo-squat', 14), rep('push-up', 8), rep('glute-bridge', 14), rep('lunge-knee-drive', 14)], 30),
  }),
  daily({
    slug: 'pumpkin', name: 'PUMPKIN', symbol: '🎃', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#FF8A2B',
    description: 'Four spooky rounds of thirteen. Tiptoe past the graveyard, freeze like a statue, wake the dead bugs.',
    notes: ['Crane stance: if you wobble, say it was the ghosts.'],
    structure: rounds(4, [rep('sneak-walk', 26), rep('sumo-squat', 13), hold('crane-stance', 31), rep('push-up', 10), rep('dead-bug', 13)], 31),
  }),
  daily({
    slug: 'gingerbread', name: 'GINGERBREAD', symbol: '🍪', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#C98A4B',
    description: 'Twelve minutes of twelves: squats, bridges, lunges and push-ups. Every lap earns one biscuit. We do not check.',
    notes: ['Steady laps beat fast ones. So do biscuits.'],
    structure: amrap(12, [rep('air-squat', 12), rep('glute-bridge', 12), rep('reverse-lunge', 12), rep('push-up', 6)]),
  }),
  daily({
    slug: 'pie', name: 'PIE', symbol: '🥧', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#E3A857',
    description: 'Three laps of 14, 15, 9, 26 and 5, with 35 seconds between them. If you know which number comes next, you are invited.',
    notes: ['Nine push-ups in one go, every lap. The rest is just decimals.'],
    structure: rounds(3, [rep('sumo-squat', 14), rep('dead-bug', 15), rep('push-up', 9), rep('skater-step', 26), rep('wall-slide', 5)], 35),
  }),
  daily({
    slug: 'mirror', name: 'MIRROR', symbol: '🪞', focus: 'full_body', difficulty: 'intermediate', equipment: ['mat'], identityColor: '#9FC9D9',
    description: 'Thirteen sets for a Friday the 13th. The second half is the first one backwards, because that is what mirrors do.',
    notes: ['The slow squats are the middle. From there you already know the way home.', 'Moves that change legs are thirteen per side, to be fair to both.'],
    structure: chipper([
      rep('sumo-squat', 13), rep('push-up', 13), rep('skater-step', 26), rep('dead-bug', 13), rep('reverse-lunge', 26), rep('bridge-march', 26), rep('tempo-squat', 13),
      rep('bridge-march', 26), rep('reverse-lunge', 26), rep('dead-bug', 13), rep('skater-step', 26), rep('push-up', 13), rep('sumo-squat', 13),
    ]),
  }),
];

export const DAILIES: WorkoutDraft[] = [...STRONG, ...TURBO, ...TALL, ...FIGHT, ...FLEX, ...BOSS, ...SLOW, ...AROUND, ...HOLIDAYS];
