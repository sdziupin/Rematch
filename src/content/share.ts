import type { BattleStyle } from '../domain/battle';
import type { Medal } from '../domain/medals';

export interface Brag {
  name: string;
  score: string;
  outcome: 'won' | 'capped' | 'left';
  style: BattleStyle;
  medal: Medal | null;
  crits: number;
  /** The dare, when it was done. */
  dare: string | null;
}

/** What a friend gets to read: the result, a little bragging and a challenge. */
export function bragFor({ name, score, outcome, style, medal, crits, dare }: Brag): string {
  if (style === 'wake') return `I woke up ${name}. It took ${score}. Neither of us is a morning person.`;
  if (style === 'calm') return `I put ${name} to sleep in ${score}. Nobody was hurt.`;
  if (outcome !== 'won') return `${name} is still standing after ${score}. It is not over. Rematch soon.`;
  return [
    `I knocked out ${name}: ${score}.`,
    medal ? `${medal[0].toUpperCase()}${medal.slice(1)} medal.` : '',
    crits > 0 ? `${crits} critical ${crits === 1 ? 'hit' : 'hits'}.` : '',
    dare ? `And the dare is done: "${dare}"` : '',
    'Your turn.',
  ]
    .filter(Boolean)
    .join(' ');
}

export interface Gain {
  outcome: Brag['outcome'];
  style: BattleStyle;
  /** Nobody fought this one before. */
  first: boolean;
  /** How much better than the best before it: "0:48 faster", "6 more reps". */
  better: string | null;
  crits: number;
}

/** The one line under the score on the picture. */
export function posterLine({ outcome, style, first, better, crits }: Gain): string {
  if (outcome !== 'won') return 'It is not over.';
  if (style === 'wake') return 'Neither of us is a morning person.';
  if (style === 'calm') return 'Nobody was hurt.';
  if (better) return `${better} than past me.`;
  if (first) return 'First try.';
  return crits > 0 ? `${crits} critical ${crits === 1 ? 'hit' : 'hits'}.` : 'It had it coming.';
}
