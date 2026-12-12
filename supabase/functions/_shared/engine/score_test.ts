import { assertEquals } from "@std/assert";
import { scoreSecretRule } from "./score.ts";

Deno.test("scores", () => {
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 3, hintUsed: false }),
    100,
  );
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 0, hintUsed: false }),
    100,
  );
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 9, hintUsed: false }),
    70,
  );
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 40, hintUsed: false }),
    40,
  );
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 3, hintUsed: true }),
    70,
  );
  assertEquals(
    scoreSecretRule({ status: "solved", tests: 40, hintUsed: true }),
    28,
  );
  assertEquals(
    scoreSecretRule({ status: "failed", tests: 2, hintUsed: false }),
    20,
  );
  assertEquals(
    scoreSecretRule({ status: "gave_up", tests: 2, hintUsed: false }),
    0,
  );
  assertEquals(
    scoreSecretRule({ status: "playing", tests: 2, hintUsed: false }),
    0,
  );
});
