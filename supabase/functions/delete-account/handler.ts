// Delete-account request handler. The user id comes only from the verified JWT, never the body.
// Admin work goes through the injected `Admin`, so the tests run with a fake.
export interface Admin {
  /** Removes `avatars/<uid>/avatar.jpg`. Rejects on a storage error. */
  removeAvatar(uid: string): Promise<void>;
  /** Deletes the auth user; every user table cascades from it. Rejects on error. */
  deleteUser(uid: string): Promise<void>;
}

export interface HttpDeps {
  /** Verifies the token with Supabase Auth; null when invalid, throws when Auth is unavailable. Anonymous users count. */
  userId(token: string): Promise<string | null>;
  admin: Admin;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

/** CORS, method and JWT checks, then photo removal and user deletion. Errors never echo internals. */
export async function serveHttp(
  req: Request,
  deps: HttpDeps,
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "")
    ?.[1];
  let uid: string | null = null;
  try {
    uid = token ? await deps.userId(token) : null;
  } catch {
    // Auth itself failed: nothing is deleted and the app may retry.
    return json({ error: "auth_unavailable" }, 503);
  }
  if (!uid) return json({ error: "unauthorized" }, 401);

  // A storage failure must not block deletion: the user's rows matter more than the photo.
  let photoRemoved = true;
  try {
    await deps.admin.removeAvatar(uid);
  } catch (e) {
    photoRemoved = false;
    console.error(
      "delete-account storage:",
      e instanceof Error ? e.name : "error",
    );
  }
  try {
    await deps.admin.deleteUser(uid);
  } catch (e) {
    console.error(
      "delete-account user:",
      e instanceof Error ? e.name : "error",
    );
    return json({ error: "server_error" }, 500);
  }
  return json({ deleted: true, photoRemoved }, 200);
}
