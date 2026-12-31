/** What a pile of so many beaten monsters says about you. */
export function pileLine(n: number): string {
  if (n === 0) return 'No monsters were harmed.';
  if (n === 1) return 'One monster. It counts.';
  if (n < 5) return 'A small pile. Still a pile.';
  if (n < 10) return 'They have stopped laughing.';
  if (n < 18) return 'The neighbourhood has noticed.';
  if (n < 30) return 'They have started a support group.';
  return 'There is nobody left to warn the others.';
}
