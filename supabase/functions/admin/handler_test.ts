import { assertEquals } from "@std/assert";
import {
  type AdminDeps,
  aggregateReports,
  chunk,
  fetchAllPages,
  type FlaggedPlayer,
  parseAdminIds,
  photoPath,
  serveHttp,
} from "./handler.ts";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const PLAYER = "22222222-2222-4222-8222-222222222222";
const TARGET = "33333333-3333-4333-8333-333333333333";

const player = (user: string, last: string | null): FlaggedPlayer => ({
  user,
  username: "bob",
  photoUrl: null,
  photoHidden: true,
  usernameHidden: false,
  reports: { photo: 3, username: 0 },
  lastReportAt: last,
  createdAt: "2026-01-01T00:00:00Z",
});

function fake(
  opts: {
    players?: FlaggedPlayer[];
    known?: boolean;
    failing?: boolean;
    userIdThrows?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const deps: AdminDeps = {
    userId: (t) =>
      opts.userIdThrows
        ? Promise.reject(new Error("auth down: secret detail"))
        : Promise.resolve(
          t === "admin" ? ADMIN : t === "player" ? PLAYER : null,
        ),
    adminIds: new Set([ADMIN]),
    db: {
      flagged() {
        calls.push("flagged");
        if (opts.failing) {
          return Promise.reject(new Error("db down: secret detail"));
        }
        return Promise.resolve(opts.players ?? []);
      },
      restore(user, what) {
        calls.push(`restore:${user}:${what}`);
        return Promise.resolve(opts.known ?? true);
      },
      removeAvatar(user) {
        calls.push(`avatar:${user}`);
        return Promise.resolve();
      },
      deleteUser(user) {
        calls.push(`user:${user}`);
        return Promise.resolve(opts.known ?? true);
      },
    },
  };
  return { calls, deps };
}

const post = (token: string | undefined, body: unknown) =>
  new Request("http://localhost/admin", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });

Deno.test("refuses no session", async () => {
  const { deps, calls } = fake();
  const res = await serveHttp(post(undefined, { action: "whoami" }), deps);
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { error: "not_signed_in" });
  const bad = await serveHttp(post("nope", { action: "flagged" }), deps);
  assertEquals(bad.status, 401);
  assertEquals(calls, []);
});

Deno.test("whoami says false for a player and true for an admin", async () => {
  const { deps } = fake();
  const p = await serveHttp(post("player", { action: "whoami" }), deps);
  assertEquals(p.status, 200);
  assertEquals(await p.json(), { admin: false });
  const a = await serveHttp(post("admin", { action: "whoami" }), deps);
  assertEquals(await a.json(), { admin: true });
});

Deno.test("refuses a non-admin", async () => {
  const { deps, calls } = fake();
  for (
    const body of [
      { action: "flagged" },
      { action: "restore", user: TARGET, what: "photo" },
      { action: "remove", user: TARGET },
    ]
  ) {
    const res = await serveHttp(post("player", body), deps);
    assertEquals(res.status, 403);
    assertEquals(await res.json(), { error: "not_admin" });
  }
  assertEquals(calls, []);
});

Deno.test("lists flagged players newest report first", async () => {
  const players = [
    player("a", "2026-03-01T00:00:00Z"),
    player("b", null),
    player("c", "2026-05-01T00:00:00Z"),
  ];
  const { deps } = fake({ players });
  const res = await serveHttp(post("admin", { action: "flagged" }), deps);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.players.map((p: FlaggedPlayer) => p.user), ["c", "a", "b"]);
});

Deno.test("restore photo calls db.restore with photo", async () => {
  const { deps, calls } = fake();
  const res = await serveHttp(
    post("admin", { action: "restore", user: TARGET, what: "photo" }),
    deps,
  );
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true });
  assertEquals(calls, [`restore:${TARGET}:photo`]);
});

Deno.test("remove deletes the photo then the user", async () => {
  const { deps, calls } = fake();
  const res = await serveHttp(
    post("admin", { action: "remove", user: TARGET }),
    deps,
  );
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true });
  assertEquals(calls, [`avatar:${TARGET}`, `user:${TARGET}`]);
});

Deno.test("remove works when there is no photo", async () => {
  // A missing file is not an error: removeAvatar resolves, deleteUser still runs.
  const { deps, calls } = fake();
  const res = await serveHttp(
    post("admin", { action: "remove", user: TARGET }),
    deps,
  );
  assertEquals(res.status, 200);
  assertEquals(calls.at(-1), `user:${TARGET}`);
});

Deno.test("remove of an unknown user is 404", async () => {
  const { deps } = fake({ known: false });
  const res = await serveHttp(
    post("admin", { action: "remove", user: TARGET }),
    deps,
  );
  assertEquals(res.status, 404);
  assertEquals(await res.json(), { error: "unknown_user" });
});

Deno.test("bad user id is 400", async () => {
  const { deps, calls } = fake();
  const bodies = [
    { action: "remove", user: "not-a-uuid" },
    { action: "remove" },
    { action: "restore", user: "x", what: "photo" },
    { action: "restore", user: TARGET, what: "email" },
    { action: "restore", user: TARGET },
    { action: "nope" },
  ];
  for (const body of bodies) {
    const res = await serveHttp(post("admin", body), deps);
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: "bad_request" });
  }
  const junk = await serveHttp(
    new Request("http://localhost/admin", {
      method: "POST",
      headers: { Authorization: "Bearer admin" },
      body: "{",
    }),
    deps,
  );
  assertEquals(junk.status, 400);
  assertEquals(calls, []);
});

Deno.test("empty ADMIN_USER_IDS means nobody is admin", () => {
  assertEquals(parseAdminIds(undefined), new Set());
  assertEquals(parseAdminIds(""), new Set());
  assertEquals(parseAdminIds(" , ,"), new Set());
  assertEquals(
    parseAdminIds(` ${ADMIN} , ${PLAYER},`),
    new Set([ADMIN, PLAYER]),
  );
});

Deno.test("answers OPTIONS with CORS", async () => {
  const { deps } = fake();
  const res = await serveHttp(
    new Request("http://localhost/admin", { method: "OPTIONS" }),
    deps,
  );
  assertEquals(res.status, 204);
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "*");
});

Deno.test("photoPath is relative and versioned like the board", () => {
  assertEquals(
    photoPath("u/avatar.jpg", "2026-01-01T00:00:00Z"),
    "/storage/v1/object/public/avatars/u/avatar.jpg?v=1767225600",
  );
  // rounds like SQL extract(epoch)::bigint
  assertEquals(
    photoPath("u/avatar.jpg", "2026-01-01T00:00:00.600Z"),
    "/storage/v1/object/public/avatars/u/avatar.jpg?v=1767225601",
  );
  assertEquals(
    photoPath("u/avatar.jpg", null),
    "/storage/v1/object/public/avatars/u/avatar.jpg?v=0",
  );
  assertEquals(photoPath(null, "2026-01-01T00:00:00Z"), null);
});

Deno.test("aggregateReports counts per kind and keeps the newest time", () => {
  const m = aggregateReports([
    { target: "a", what: "photo", created_at: "2026-03-01T00:00:00Z" },
    { target: "a", what: "photo", created_at: "2026-05-01T00:00:00Z" },
    { target: "a", what: "username", created_at: "2026-04-01T00:00:00Z" },
    { target: "b", what: "username", created_at: null },
  ]);
  assertEquals(m.get("a"), {
    photo: 2,
    username: 1,
    last: "2026-05-01T00:00:00Z",
  });
  assertEquals(m.get("b"), { photo: 0, username: 1, last: null });
  assertEquals(m.get("c"), undefined);
});

Deno.test("fetchAllPages pages until a short page", async () => {
  const calls: number[][] = [];
  const all = Array.from({ length: 25 }, (_, i) => i);
  const rows = await fetchAllPages((from, to) => {
    calls.push([from, to]);
    return Promise.resolve(all.slice(from, to + 1));
  }, 10);
  assertEquals(rows, all);
  assertEquals(calls, [[0, 9], [10, 19], [20, 29]]);
  // an exactly full last page needs one more (empty) call
  const exact = await fetchAllPages(
    (from, to) => Promise.resolve(all.slice(0, 20).slice(from, to + 1)),
    10,
  );
  assertEquals(exact.length, 20);
});

Deno.test("chunk splits ids into bounded groups", () => {
  assertEquals(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assertEquals(chunk([], 2), []);
});

Deno.test("restore of an unknown user is 404", async () => {
  const { deps, calls } = fake({ known: false });
  const res = await serveHttp(
    post("admin", { action: "restore", user: TARGET, what: "username" }),
    deps,
  );
  assertEquals(res.status, 404);
  assertEquals(await res.json(), { error: "unknown_user" });
  assertEquals(calls, [`restore:${TARGET}:username`]);
});

Deno.test("the admin cannot remove their own account", async () => {
  const { deps, calls } = fake();
  for (const user of [ADMIN, ADMIN.toUpperCase()]) {
    const res = await serveHttp(
      post("admin", { action: "remove", user }),
      deps,
    );
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: "bad_request" });
  }
  assertEquals(calls, []);
});

Deno.test("GET is 405", async () => {
  const { deps, calls } = fake();
  const res = await serveHttp(
    new Request("http://localhost/admin", {
      method: "GET",
      headers: { Authorization: "Bearer admin" },
    }),
    deps,
  );
  assertEquals(res.status, 405);
  assertEquals(await res.json(), { error: "method_not_allowed" });
  assertEquals(calls, []);
});

Deno.test("Auth unavailable is 503 without detail", async () => {
  const { deps, calls } = fake({ userIdThrows: true });
  const res = await serveHttp(post("admin", { action: "flagged" }), deps);
  assertEquals(res.status, 503);
  assertEquals(await res.text(), JSON.stringify({ error: "auth_unavailable" }));
  assertEquals(calls, []);
});

Deno.test("a database failure is 500 without detail", async () => {
  const { deps } = fake({ failing: true });
  const res = await serveHttp(post("admin", { action: "flagged" }), deps);
  assertEquals(res.status, 500);
  assertEquals(await res.text(), JSON.stringify({ error: "server_error" }));
});

Deno.test("a non-admin with a bad user id is still 403", async () => {
  const { deps, calls } = fake();
  for (const action of ["restore", "remove"]) {
    const res = await serveHttp(
      post("player", { action, user: "not-a-uuid", what: "photo" }),
      deps,
    );
    assertEquals(res.status, 403);
    assertEquals(await res.json(), { error: "not_admin" });
  }
  assertEquals(calls, []);
});

Deno.test("ADMIN_USER_IDS matches whatever the case", async () => {
  const ids = parseAdminIds(` ${ADMIN.toUpperCase()} ,`);
  assertEquals(ids, new Set([ADMIN]));
  const { deps } = fake();
  deps.adminIds = ids;
  const res = await serveHttp(post("admin", { action: "whoami" }), deps);
  assertEquals(await res.json(), { admin: true });
});
