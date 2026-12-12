import type { Status } from "./types.ts";

/** Secret Rule: solved 100 minus 5 per test beyond 3 (floor 40), x0.7 with hint; failed 20; else 0. */
export function scoreSecretRule(
  r: { status: Status; tests: number; hintUsed: boolean },
): number {
  if (r.status === "failed") return 20;
  if (r.status !== "solved") return 0;
  const base = Math.max(40, 100 - 5 * Math.max(0, r.tests - 3));
  return Math.round(r.hintUsed ? base * 0.7 : base);
}
