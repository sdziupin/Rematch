/** Live Activity content for a running workout. Plain values: they cross into the widget runtime. */
export interface WorkoutActivityProps {
  name: string;
  color: string;
  /** What to do now, e.g. "10 Burpees", "Rest", "Switch sides" or "Paused". */
  step: string;
  /** e.g. "Round 2 of 5". */
  detail: string;
  /** Epoch ms the clock counts up from (now minus active time). */
  anchor: number;
  /** Epoch ms the clock counts down to: the end of a rest, a timed set, a minute or the cap. Null: it counts up. */
  until: number | null;
  resting: boolean;
  /** What is true once the countdown is over and the phone is still in a pocket: "Rest is over". */
  afterwards: string;
  paused: boolean;
  /** Frozen clock while paused. */
  elapsedLabel: string;
  /** Gap to the opponent, e.g. "−0:12", or empty without one. */
  delta: string;
  deltaTone: 'ahead' | 'behind' | 'even';
}
