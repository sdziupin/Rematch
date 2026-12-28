/**
 * Workouts with a plot. A mission has a scene for every movement; a boss has a title for every
 * phase. Smaller sizes shrink the sets and keep the story, so scenes are matched by position.
 */
export interface Phase {
  title: string;
  /** What it says when the phase begins. */
  line: string;
}

export interface Story {
  kind: 'mission' | 'boss';
  /** What happened, before the start. */
  brief: string;
  /** One line per movement, in order. */
  scenes?: readonly string[];
  phases?: readonly Phase[];
  /** Once it is over. */
  end: string;
}

export const STORIES: Record<string, Story> = {
  inbox: {
    kind: 'mission',
    brief: 'Monday, 9:00. You sit down. The number in the red circle goes up by one, then by forty.',
    scenes: [
      'Newsletter. Newsletter. Newsletter. Squash them all.',
      '"Quick question." It is never quick.',
      'You are on hold. The music has started again.',
      'Drag the whole weekend into the archive.',
      'Somebody replied to all. Reply to all of them.',
      'Attachment too large. Lift with your legs.',
      'Follow up. Follow up on the follow-up.',
      'A calendar invite with no title. Lie down for a moment.',
      'Untangle the thread. It is from 2019.',
      'Invoice, final reminder. Slowly. Painfully.',
      'Out of office: on. Hips up, laptop down.',
    ],
    end: 'Zero unread. Enjoy it, it lasts about four minutes.',
  },
  parcel: {
    kind: 'mission',
    brief: 'A card on the door: "Sorry we missed you." You were behind that door. You heard them write it.',
    scenes: [
      'Down the stairs, in socks. Go.',
      'There is the van! Wave with everything you have.',
      'Left, right. Everybody walks slowly today.',
      'Over the bins. We will not talk about the bins.',
      'A dog, asleep. A very large dog. Tiptoe.',
      'Not asleep. Move.',
      'Elevator doors closing. Get a knee in there.',
      'Under the market stall. Sorry. Sorry. Nice tomatoes.',
      'The van door is stuck. Knock with your foot.',
      'Yours! Lift it high, so that everybody can see.',
      'Home the long way. The dog remembers you.',
      'It is a phone case. Dance anyway.',
    ],
    end: 'Delivered. Signed by you, in slightly shaky handwriting.',
  },
  raccoon: {
    kind: 'mission',
    brief: 'The city museum owns one piece of cheese from 1786. It is behind glass, which is frankly an insult.',
    scenes: [
      'Down from the skylight, hand over hand.',
      'Past the guard. Asleep. Probably.',
      'Camera! You are a statue. A modern one.',
      'Under the lasers. Tail in.',
      'Lift the glass. Slowly. Slowly.',
      'Lean in. Swap the cheese for a potato.',
      'Back the way you came, looking innocent.',
      'The floor creaked. Nobody move.',
      'That door was locked. Was.',
      'The alarm! Up the fire stairs.',
      'Two more guards. Polite, but firm.',
      'Rope to the roof. The balloon is waiting.',
      'It is excellent cheese.',
    ],
    end: 'The papers call it the heist of the century. Nobody mentions the potato.',
  },
  burger: {
    kind: 'mission',
    brief: 'It arrived with a flag on top. The flag says "good luck".',
    scenes: ['Top bun', 'Lettuce', 'Tomato', 'Onion', 'First patty', 'Cheese', 'Second patty', 'More onion', 'More tomato', 'Lettuce again', 'Bottom bun'],
    end: 'Finished, flag included. Would you like to see the dessert menu?',
  },
  manager: {
    kind: 'boss',
    brief: 'It is Saturday. The calendar says "quick sync". There are four of them.',
    phases: [
      { title: 'The quick sync', line: 'Just five minutes of your time!' },
      { title: 'A meeting about the meeting', line: 'Please have a seat. For a while.' },
      { title: 'Performance review', line: 'Where do you see yourself in five sets?' },
      { title: 'Friday, 17:59', line: 'Oh, before you go. One small thing.' },
    ],
    end: 'Meeting adjourned. The minutes will not be shared.',
  },
  cerberus: {
    kind: 'boss',
    brief: 'The gate says "Beware of the dog". Somebody added an "s". Then somebody underlined it.',
    phases: [
      { title: 'The head that wants to play', line: 'BALL? Is that a ball? Throw the ball!' },
      { title: 'The head that wants to fight', line: 'Grrr. (Tail still wagging.)' },
      { title: 'The head that wants a walk', line: 'Did somebody say... walk?' },
    ],
    end: 'All three are asleep in one pile. You may close the gate now.',
  },
  wizard: {
    kind: 'boss',
    brief: 'The spell book got left on the bus. So these are from memory.',
    phases: [
      { title: 'The spell of heavy legs', line: 'Gravitas maximus! It... yes, it worked!' },
      { title: 'The spell of tiny arms', line: 'Noodlus! Behold, noodles.' },
      { title: 'The spell of no floor', line: 'And now the floor is optional.' },
      { title: 'The whole book at once', line: 'I remember! I remember ALL of them!' },
    ],
    end: 'The wizard has turned into a hat. It happens.',
  },
};

export const storyOf = (workoutId: string): Story | null => STORIES[workoutId.replace(/^w-/, '')] ?? null;

export function sceneAt(workoutId: string, exerciseIndex: number): string | null {
  return storyOf(workoutId)?.scenes?.[exerciseIndex] ?? null;
}

export function phaseAt(workoutId: string, roundIndex: number): Phase | null {
  return storyOf(workoutId)?.phases?.[roundIndex] ?? null;
}
