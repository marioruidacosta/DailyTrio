// Supabase Edge Function `admin`: owner-only review of reported players (restore a hidden photo or
// username, or remove the account). POST /functions/v1/admin with the owner's JWT. Needs the
// secret ADMIN_USER_IDS (comma-separated auth user ids); without it nobody is an admin.
// Full specifier, not the root import map: the deployed function bundles without the repo's deno.json.
// deno-lint-ignore no-import-prefix
import { createClient } from "jsr:@supabase/supabase-js@2";
import { userIdOf } from "../_shared/auth.ts";
import { type FlaggedPlayer, parseAdminIds, serveHttp } from "./handler.ts";

// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every Edge Function.
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
}
const adminIds = parseAdminIds(Deno.env.get("ADMIN_USER_IDS"));
// Service-role client: bypasses RLS, so it must never leave the server.
const sb = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface ProfileRow {
  user_id: string;
  username: string;
  photo_path: string | null;
  photo_hidden: boolean;
  username_hidden: boolean;
  photo_set_at: string | null;
  created_at: string;
}
const PROFILE_COLS =
  "user_id, username, photo_path, photo_hidden, username_hidden, photo_set_at, created_at";

function fail(what: string): never {
  throw new Error(`${what} failed`);
}

async function flagged(): Promise<FlaggedPlayer[]> {
  const rep = await sb.from("reports").select("target, what, created_at");
  if (rep.error) fail("reports query");
  const stats = new Map<
    string,
    { photo: number; username: number; last: string | null }
  >();
  for (const r of rep.data ?? []) {
    const s = stats.get(r.target) ?? { photo: 0, username: 0, last: null };
    if (r.what === "photo") s.photo++;
    else s.username++;
    if (r.created_at && (!s.last || r.created_at > s.last)) {
      s.last = r.created_at;
    }
    stats.set(r.target, s);
  }
  const rows = new Map<string, ProfileRow>();
  const reported = await sb.from("profiles").select(PROFILE_COLS).in(
    "user_id",
    [...stats.keys()],
  );
  const hidden = await sb.from("profiles").select(PROFILE_COLS).or(
    "photo_hidden.eq.true,username_hidden.eq.true",
  );
  if (reported.error || hidden.error) fail("profiles query");
  for (const p of [...reported.data, ...hidden.data] as ProfileRow[]) {
    rows.set(p.user_id, p);
  }
  return [...rows.values()].map((p) => {
    const s = stats.get(p.user_id);
    return {
      user: p.user_id,
      username: p.username,
      // The avatars bucket is public, so the public object URL works even for a hidden photo.
      photoUrl: p.photo_path
        ? `${url}/storage/v1/object/public/avatars/${p.photo_path}?v=${
          p.photo_set_at ? Math.floor(Date.parse(p.photo_set_at) / 1000) : 0
        }`
        : null,
      photoHidden: p.photo_hidden,
      usernameHidden: p.username_hidden,
      reports: { photo: s?.photo ?? 0, username: s?.username ?? 0 },
      lastReportAt: s?.last ?? null,
      createdAt: p.created_at,
    };
  });
}

Deno.serve((req) =>
  serveHttp(req, {
    userId: async (token) => userIdOf(await sb.auth.getUser(token)),
    adminIds,
    db: {
      flagged,
      async restore(user, what) {
        // Unhide and clear the reports together: left behind, one new report would re-hide at once.
        const col = what === "photo" ? "photo_hidden" : "username_hidden";
        const up = await sb.from("profiles").update({ [col]: false }).eq(
          "user_id",
          user,
        );
        if (up.error) fail("unhide");
        const del = await sb.from("reports").delete().eq("target", user).eq(
          "what",
          what,
        );
        if (del.error) fail("clear reports");
      },
      async removeAvatar(user) {
        const { error } = await sb.storage.from("avatars").remove([
          `${user}/avatar.jpg`,
        ]);
        if (error) fail("storage remove");
      },
      async deleteUser(user) {
        const { error } = await sb.auth.admin.deleteUser(user);
        if (!error) return true;
        if (error.status === 404 || error.code === "user_not_found") {
          return false;
        }
        fail("delete user");
      },
    },
  })
);
