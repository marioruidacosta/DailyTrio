import { assertEquals, assertFalse } from "@std/assert";
import { type Admin, serveHttp } from "./handler.ts";

function fake(opts: { storageFails?: boolean; deleteFails?: boolean } = {}) {
  const calls: string[] = [];
  const admin: Admin = {
    removeAvatar(uid) {
      calls.push(`storage:${uid}`);
      return opts.storageFails
        ? Promise.reject(new Error("secret-service-key leaked"))
        : Promise.resolve();
    },
    deleteUser(uid) {
      calls.push(`user:${uid}`);
      return opts.deleteFails
        ? Promise.reject(new Error("secret-service-key leaked"))
        : Promise.resolve();
    },
  };
  const userId = (t: string) => Promise.resolve(t === "good" ? "u-1" : null);
  return { calls, deps: { userId, admin } };
}

const post = (token?: string, body = "{}") =>
  new Request("http://localhost/delete-account", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });

Deno.test("deletes the storage folder before the user", async () => {
  const { calls, deps } = fake();
  const r = await serveHttp(post("good"), deps);
  assertEquals(r.status, 200);
  assertEquals(await r.json(), { deleted: true, photoRemoved: true });
  assertEquals(calls, ["storage:u-1", "user:u-1"]);
});

Deno.test("no or bad JWT gives 401 and deletes nothing", async () => {
  for (const t of [undefined, "bad"]) {
    const { calls, deps } = fake();
    const r = await serveHttp(post(t), deps);
    assertEquals(r.status, 401);
    assertEquals(calls, []);
  }
});

Deno.test("uid comes only from the JWT, never the body", async () => {
  const { calls, deps } = fake();
  await serveHttp(
    post("good", JSON.stringify({ uid: "victim", userId: "victim" })),
    deps,
  );
  assertEquals(calls, ["storage:u-1", "user:u-1"]);
});

Deno.test("storage error still deletes the user, photoRemoved false", async () => {
  const { calls, deps } = fake({ storageFails: true });
  const r = await serveHttp(post("good"), deps);
  assertEquals(r.status, 200);
  assertEquals(await r.json(), { deleted: true, photoRemoved: false });
  assertEquals(calls, ["storage:u-1", "user:u-1"]);
});

Deno.test("user delete failure gives 500 without internals", async () => {
  const { deps } = fake({ deleteFails: true });
  const r = await serveHttp(post("good"), deps);
  assertEquals(r.status, 500);
  const text = await r.text();
  assertFalse(text.includes("secret"));
  assertEquals(JSON.parse(text), { error: "server_error" });
});

Deno.test("OPTIONS preflight and non-POST", async () => {
  const { deps } = fake();
  const pre = await serveHttp(
    new Request("http://localhost/x", { method: "OPTIONS" }),
    deps,
  );
  assertEquals(pre.status, 204);
  const get = await serveHttp(new Request("http://localhost/x"), deps);
  assertEquals(get.status, 405);
});

Deno.test("a non-Bearer Authorization header → 401, nothing deleted", async () => {
  for (const auth of ["Basic good", "good", "Bearer"]) {
    const { calls, deps } = fake();
    const r = await serveHttp(
      new Request("http://localhost/delete-account", {
        method: "POST",
        headers: { Authorization: auth },
      }),
      deps,
    );
    assertEquals(r.status, 401, auth);
    assertEquals(calls, []);
  }
});

Deno.test("Auth failing is 503 auth_unavailable, nothing deleted", async () => {
  const { calls, deps } = fake();
  const r = await serveHttp(post("good"), {
    ...deps,
    userId: () => Promise.reject(new Error("auth down")),
  });
  assertEquals(r.status, 503);
  assertEquals(await r.json(), { error: "auth_unavailable" });
  assertEquals(calls, []);
});
