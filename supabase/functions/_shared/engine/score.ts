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

/** Glyph: solved 100 minus 20 per wrong try (floor 20), x0.7 with hint; failed or gave up 0. */
export function scoreGlyph(
  r: { status: Status; wrongTries: number; hintUsed: boolean },
): number {
  if (r.status !== "solved") return 0;
  const base = Math.max(20, 100 - 20 * r.wrongTries);
  return Math.round(r.hintUsed ? base * 0.7 : base);
}

/** Bridge: solved 100 (at or under the common-word shortest), 80 for one more link, 60 for two more; x0.7 with hint; gave up 0. */
export function scoreBridge(
  r: { status: Status; links: number; shortest: number; hintUsed: boolean },
): number {
  // A solved chain has at least one link; anything else is a bug upstream, never a free 100.
  if (r.status !== "solved" || !(r.links >= 1)) return 0;
  const extra = Math.max(0, r.links - r.shortest);
  const base = Math.max(60, 100 - 20 * extra);
  return Math.round(r.hintUsed ? base * 0.7 : base);
}
