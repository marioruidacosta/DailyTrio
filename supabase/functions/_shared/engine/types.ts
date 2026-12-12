export type Kind = "secret_rule" | "glyph" | "bridge";
export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7; // Monday 1 … Sunday 7
export interface GeneratedPuzzle<P, S> {
  kind: Kind;
  date: string;
  difficulty: Difficulty;
  public: P;
  secret: S;
}
export type Status = "playing" | "solved" | "failed" | "gave_up";
