// Two requests to pay for the same order, stepped in every possible order.
// Without a claim: look at `paid`, charge, mark it paid. With one: look and
// mark in a single step, then charge. Returns the charges of each ordering.
export function orders(claim: boolean): number[] {
  const results: number[] = [];
  function step(
    at: readonly [number, number],
    paid: boolean,
    charges: number,
  ): void {
    const end = claim ? 2 : 3;
    if (at[0] === end && at[1] === end) {
      results.push(charges);
      return;
    }
    for (const who of [0, 1] as const) {
      if (at[who] === end) continue;
      const go = (to: number, nowPaid: boolean, total: number) =>
        step(who ? [at[0], to] : [to, at[1]], nowPaid, total);
      if (at[who] === 0) {
        if (paid) go(end, paid, charges);
        else go(1, claim, charges);
      } else if (at[who] === 1) go(2, paid, charges + 1);
      else go(3, true, charges);
    }
  }
  step([0, 0], false, 0);
  return results;
}
