import { daily } from './dailies';
import { boss, emom, hold, intervals, rep, rounds } from './structures';
import type { WorkoutDraft } from './types';

/**
 * On your feet: one monster for every kind of day, with a chair and a wall for company. Nothing goes
 * to the floor, nothing jumps, and nothing asks much of the knees, the hips or the back. So whatever
 * an athlete has to go easy on, every theme of the week has somebody who fits nearly as written.
 */
const standing = (w: Omit<Parameters<typeof daily>[0], 'difficulty' | 'collection' | 'equipment'>): WorkoutDraft => daily({ ...w, difficulty: 'beginner', collection: 'standing' });

export const STANDING: WorkoutDraft[] = [
  standing({
    slug: 'fridge', name: 'FRIDGE', symbol: '🧊', focus: 'strength_endurance', identityColor: '#7FD6C2',
    description: 'Four trips to the fridge and nothing to eat. Get up from the chair, push the wall, hinge, hold. The light goes off when you close it. Probably.',
    notes: ['A chair that stays put: no wheels, its back against the wall.', 'Wall push-ups too easy? Walk your feet further out. Still too easy? Use the kitchen counter.'],
    structure: rounds(4, [rep('sit-to-stand', 12), rep('wall-push-up', 14), rep('hip-hinge', 12), hold('wall-plank', 30)], 40),
  }),
  standing({
    slug: 'jukebox', name: 'JUKEBOX', symbol: '📻', focus: 'conditioning', identityColor: '#FF7A50',
    description: 'Twelve songs, forty-five seconds each. March, step, stand up, and every fourth one is yours to dance to, badly if you like.',
    notes: ['Out of breath but able to sing along: that is the speed.', 'Big arms make it harder without asking your knees for anything.'],
    structure: intervals(45, 15, 12, ['march', 'step-jack', 'sit-to-stand', 'victory-dance']),
  }),
  standing({
    slug: 'scarecrow', name: 'SCARECROW', symbol: '🌾', focus: 'strength_endurance', identityColor: '#E3B04B',
    description: 'Three slow rounds of standing up very straight for a living. Shoulders, back and hips, no band needed and no crows harmed.',
    notes: ['Wall slides: ribs, head and hands stay on the wall. Go only as high as they do.', 'Side leg raises: hold the chair, stand tall, and lift lower than you want to.'],
    structure: rounds(3, [rep('wall-slide', 12), rep('hip-hinge', 15), rep('chin-tuck', 8), rep('side-leg-raise', 20), hold('wall-plank', 40)], 30),
  }),
  standing({
    slug: 'pinata', name: 'PIÑATA', symbol: '🪅', focus: 'conditioning', identityColor: '#FF6FB5',
    description: 'Six rounds with somebody who came here to be hit. Punch, march, punch some more, then dance, because something always falls out.',
    notes: ['No kicks today: both feet stay close to the floor, and the knees get the evening off.', 'Hands go back to your cheeks after every punch. Loose shoulders, soft fists.'],
    structure: rounds(6, [rep('jab-cross', 24), rep('march', 30), rep('hook', 24), rep('victory-dance', 10)], 30),
  }),
  standing({
    slug: 'printer', name: 'PRINTER', symbol: '🖨', focus: 'strength_endurance', identityColor: '#8FB4E8',
    description: 'One page a minute, twelve pages, all of them about your arms and your waist. No floor, no queue, some light paper jams.',
    notes: ['Finish each page with fifteen seconds left. That is your rest, and the printer needs it too.', 'Standing crunches: bring the ribs to the knee, not the chin to the chest.'],
    structure: emom(12, [[rep('wall-push-up', 16)], [rep('side-bend', 14)], [rep('standing-crunch', 18)]]),
  }),
  standing({
    slug: 'cuckoo', name: 'CUCKOO', symbol: '🕰', focus: 'full_body', identityColor: '#C98A5A',
    description: 'A boss that counts in twelves. Four phases of marching, standing up and leaning on walls, and a little bird that finds all of it hilarious.',
    notes: ['Everything is a dozen, or a few of them. Split any of it into sixes.', 'The clock stops between phases. Sit down, drink something, let the bird talk.'],
    structure: boss([
      [rep('march', 48), rep('sit-to-stand', 12), rep('wall-push-up', 12), rep('side-bend', 12)],
      [rep('step-jack', 36), rep('hip-hinge', 12), hold('wall-plank', 36)],
      [rep('side-leg-raise', 24), rep('wall-slide', 12), rep('sit-to-stand', 12), rep('wall-push-up', 12)],
      [rep('step-jack', 24), rep('hip-hinge', 12), rep('march', 60), rep('victory-dance', 24)],
    ], 45),
  }),
  standing({
    slug: 'sunflower', name: 'SUNFLOWER', symbol: '🌻', focus: 'mobility', identityColor: '#FFC93C', kind: 'flow',
    description: 'Twelve slow minutes of leaning toward the light. Sides, calves, chest and hips, all of it standing up or sitting on a chair.',
    notes: ['Every stretch should feel like a yawn. If it pulls, lean back out of it.', 'Calves, chest and hips change sides in the middle. The clock waits while you turn around.'],
    structure: rounds(2, [hold('side-bend', 40), rep('hip-hinge', 10), hold('calf-stretch', 50), hold('doorway-chest-stretch', 50), rep('wall-slide', 8), hold('figure-four', 60), hold('box-breather', 40)]),
  }),
  standing({
    slug: 'radiator', name: 'RADIATOR', symbol: '♨', focus: 'mobility', identityColor: '#FF9A6B', kind: 'warmup',
    description: 'Six minutes from stone cold to pleasantly warm, with a wall, a chair, and nothing a grumpy knee could object to.',
    notes: ['Half effort for the first four. After the last one you may open a window.'],
    structure: intervals(40, 5, 8, ['march', 'arm-circles', 'side-bend', 'sit-to-stand', 'leg-swings', 'hip-hinge', 'wall-slide', 'step-jack']),
  }),
  standing({
    slug: 'slippers', name: 'SLIPPERS', symbol: '🐰', focus: 'mobility', identityColor: '#F5A9C6', kind: 'cooldown',
    description: 'Six minutes by the wall and on a chair, for calves, chest and hips. Nobody has to get down on the floor, and nobody has to get back up.',
    notes: ['Hip stretch on the chair: back long, lean from the hips, stop at the first hint of a yawn.', 'Finish with slow breaths until you forget what you were cross about.'],
    structure: rounds(1, [hold('side-bend', 40), hold('calf-stretch', 70), hold('doorway-chest-stretch', 60), hold('figure-four', 90), hold('box-breather', 75)]),
  }),
];
