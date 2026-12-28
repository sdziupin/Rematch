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
