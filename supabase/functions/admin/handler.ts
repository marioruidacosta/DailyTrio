// Owner-only admin request handler for reported players. The caller is identified only by the
// verified JWT; every action except `whoami` needs the id to be in ADMIN_USER_IDS. Database and
// storage work goes through the injected `db`, so the tests run with a fake.
export interface FlaggedPlayer {
  user: string;
  username: string | null;
  photoUrl: string | null;
  photoHidden: boolean;
  usernameHidden: boolean;
  reports: { photo: number; username: number };
  lastReportAt: string | null;
  createdAt: string;
}

export interface AdminDeps {
  /** Verifies the token with Supabase Auth; null when invalid, throws when Auth is unavailable. */
  userId(token: string): Promise<string | null>;
  adminIds: Set<string>;
  db: {
    flagged(): Promise<FlaggedPlayer[]>;
    /** Unhides the profile column and deletes the reports for (user, what); false when there is no such profile. */
    restore(user: string, what: "photo" | "username"): Promise<boolean>;
    /** Removes avatars/<user>/avatar.jpg; a missing file is not an error. */
    removeAvatar(user: string): Promise<void>;
    /** Deletes the auth user (everything cascades); false when no such user. */
    deleteUser(user: string): Promise<boolean>;
  };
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parses the ADMIN_USER_IDS secret: comma-separated, trimmed, lower-cased; empty or unset means no admins. */
export function parseAdminIds(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "").split(",").map((s) => s.trim().toLowerCase()).filter((s) =>
      s !== ""
    ),
  );
}

const newestFirst = (a: FlaggedPlayer, b: FlaggedPlayer) =>
  (b.lastReportAt ?? "").localeCompare(a.lastReportAt ?? "");

/** CORS, method, JWT and admin checks, then the action. Errors never echo internals. */
export async function serveHttp(
  req: Request,
  deps: AdminDeps,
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
    return json({ error: "auth_unavailable" }, 503);
  }
  if (!uid) return json({ error: "not_signed_in" }, 401);
  const isAdmin = deps.adminIds.has(uid.toLowerCase());

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (
      typeof parsed !== "object" || parsed === null || Array.isArray(parsed)
    ) {
      return json({ error: "bad_request" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  const action = body.action;
  if (action === "whoami") return json({ admin: isAdmin }, 200);
  if (
    action !== "flagged" && action !== "restore" && action !== "remove"
  ) {
    return json({ error: "bad_request" }, 400);
  }
  // Non-admins are refused before anything else touches the database.
  if (!isAdmin) return json({ error: "not_admin" }, 403);

  try {
    if (action === "flagged") {
      const players = [...await deps.db.flagged()].sort(newestFirst);
      return json({ players }, 200);
    }
    const user = body.user;
    if (typeof user !== "string" || !UUID.test(user)) {
      return json({ error: "bad_request" }, 400);
    }
    if (action === "restore") {
      const what = body.what;
      if (what !== "photo" && what !== "username") {
        return json({ error: "bad_request" }, 400);
      }
      if (!await deps.db.restore(user, what)) {
        return json({ error: "unknown_user" }, 404);
      }
      return json({ ok: true }, 200);
    }
    // The owner must never remove their own account from here by a slip of the finger.
    if (user.toLowerCase() === uid.toLowerCase()) {
      return json({ error: "bad_request" }, 400);
    }
    await deps.db.removeAvatar(user);
    if (!await deps.db.deleteUser(user)) {
      return json({ error: "unknown_user" }, 404);
    }
    return json({ ok: true }, 200);
  } catch (e) {
    console.error("admin:", e instanceof Error ? e.name : "error");
    return json({ error: "server_error" }, 500);
  }
}

/** Relative public photo path with the cache version, the shape of board_rows and the web avatarPublicPath. */
export function photoPath(
  path: string | null,
  setAt: string | null,
): string | null {
  if (!path) return null;
  const v = setAt ? Math.round(Date.parse(setAt) / 1000) : 0;
  return `/storage/v1/object/public/avatars/${path}?v=${v}`;
}

export interface ReportRow {
  target: string;
  what: string;
  created_at: string | null;
}
export interface ReportStats {
  photo: number;
  username: number;
  last: string | null;
}

/** Counts reports per target and kind and keeps each target's newest report time. */
export function aggregateReports(rows: ReportRow[]): Map<string, ReportStats> {
  const stats = new Map<string, ReportStats>();
  for (const r of rows) {
    const s = stats.get(r.target) ?? { photo: 0, username: 0, last: null };
    if (r.what === "photo") s.photo++;
    else s.username++;
    if (r.created_at && (!s.last || r.created_at > s.last)) {
      s.last = r.created_at;
    }
    stats.set(r.target, s);
  }
  return stats;
}

/** Reads every page (inclusive from/to, as PostgREST .range) until one comes back short. */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => Promise<T[]>,
  size = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0;; from += size) {
    const rows = await page(from, from + size - 1);
    out.push(...rows);
    if (rows.length < size) return out;
  }
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}
