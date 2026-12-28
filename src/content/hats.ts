/** What the hero wears. A daily dare earns the next one; the bald head was always waiting for this. */
export type HatId = 'headband' | 'party' | 'cone' | 'chef' | 'cat' | 'viking' | 'duck' | 'propeller' | 'top' | 'crown' | 'plant' | 'hair';

export interface Hat {
  id: HatId;
  name: string;
  line: string;
  /** Dares it takes. */
  from: number;
}

export const HATS: readonly Hat[] = [
  { id: 'headband', name: 'Headband', from: 1, line: 'Adds ten percent effort. Feels like ninety.' },
  { id: 'party', name: 'Party hat', from: 3, line: 'For people who celebrate finishing the warm-up.' },
  { id: 'cone', name: 'Traffic cone', from: 5, line: 'Work in progress.' },
  { id: 'chef', name: "Chef's hat", from: 8, line: 'Today we are serving squats.' },
  { id: 'cat', name: 'Cat ears', from: 12, line: 'Lands on their feet. Mostly.' },
  { id: 'viking', name: 'Viking helmet', from: 17, line: 'Historically inaccurate. Emotionally perfect.' },
  { id: 'duck', name: 'Rubber duck', from: 22, line: 'It has opinions about your form.' },
  { id: 'propeller', name: 'Propeller cap', from: 28, line: 'Still cannot fly. Has not given up.' },
  { id: 'top', name: 'Top hat', from: 35, line: 'For very formal burpees.' },
  { id: 'crown', name: 'Crown', from: 42, line: 'Heavy is the head. Do not nod.' },
  { id: 'plant', name: 'House plant', from: 50, line: 'Water after every workout.' },
  { id: 'hair', name: 'Hair', from: 60, line: 'We do not ask where it came from.' },
];

export const hatById = (id: string | null | undefined): Hat | null => HATS.find((h) => h.id === id) ?? null;

export interface HatProgress {
  unlocked: readonly Hat[];
  next: Hat | null;
  /** Dares still missing for the next hat. */
  toNext: number;
}

export function hatsFor(dares: number): HatProgress {
  const next = HATS.find((h) => h.from > dares) ?? null;
  return { unlocked: HATS.filter((h) => h.from <= dares), next, toNext: next ? next.from - dares : 0 };
}
