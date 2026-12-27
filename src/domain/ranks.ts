/** What the neighbourhood calls you, by how many different monsters you have beaten. */
export interface Rank {
  title: string;
  line: string;
  /** Different monsters needed. */
  from: number;
}

export const RANKS: readonly Rank[] = [
  { from: 0, title: 'Civilian', line: 'Has seen a monster once. Crossed the street.' },
  { from: 1, title: 'Sidekick', line: 'Carries the snacks. Sometimes the fight.' },
  { from: 4, title: 'Neighbourhood Hero', line: 'Pigeons nod at you now.' },
  { from: 10, title: 'Local Legend', line: 'The bakery gives you the good bread.' },
  { from: 20, title: 'Walking Disaster', line: 'Monsters check the calendar before going out.' },
  { from: 35, title: 'Monster Landlord', line: 'They ask before they move in.' },
  { from: 55, title: 'Retired From Losing', line: 'It was fun while it lasted.' },
  { from: 80, title: 'Slightly Bored', line: 'Is that all of them?' },
];

export interface RankProgress {
  rank: Rank;
  next: Rank | null;
  /** Monsters still missing for the next rank. */
  toNext: number;
  /** 0–1: monsters beaten out of the number the next rank asks for. */
  progress: number;
}

export function rankFor(beaten: number): RankProgress {
  const at = RANKS.reduce((best, r, i) => (beaten >= r.from ? i : best), 0);
  const rank = RANKS[at];
  const next = RANKS[at + 1] ?? null;
  return {
    rank,
    next,
    toNext: next ? next.from - beaten : 0,
    progress: next ? beaten / next.from : 1,
  };
}

/** Warm-ups and cool-downs help out; only the others count as beaten. */
export function monstersBeaten(beatenIds: Iterable<string>, kindOf: (workoutId: string) => string | undefined): number {
  let n = 0;
  for (const id of beatenIds) if (!['warmup', 'cooldown'].includes(kindOf(id) ?? 'benchmark')) n++;
  return n;
}
