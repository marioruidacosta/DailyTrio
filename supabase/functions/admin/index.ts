// Supabase Edge Function `admin`: owner-only review of reported players (restore a hidden photo or
// username, or remove the account). POST /functions/v1/admin with the owner's JWT. Needs the
// secret ADMIN_USER_IDS (comma-separated auth user ids); without it nobody is an admin.
// Full specifier, not the root import map: the deployed function bundles without the repo's deno.json.
// deno-lint-ignore no-import-prefix
import { createClient } from "jsr:@supabase/supabase-js@2";
import { userIdOf } from "../_shared/auth.ts";
import {
  aggregateReports,
  chunk,
  fetchAllPages,
  type FlaggedPlayer,
  parseAdminIds,
  photoPath,
  type ReportRow,
  serveHttp,
} from "./handler.ts";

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
  // The hidden set first (the spec's definition), then reports for those targets only.
  const profiles = await fetchAllPages<ProfileRow>(async (from, to) => {
    const r = await sb.from("profiles").select(PROFILE_COLS).or(
      "photo_hidden.eq.true,username_hidden.eq.true",
    ).order("user_id").range(from, to);
    if (r.error) fail("profiles query");
    return r.data as ProfileRow[];
  });
  const reports: ReportRow[] = [];
  // Small id groups keep the GET query string short.
  for (const ids of chunk(profiles.map((p) => p.user_id), 50)) {
    reports.push(
      ...await fetchAllPages<ReportRow>(async (from, to) => {
        const r = await sb.from("reports").select("target, what, created_at")
          // created_at alone ties; reporter, target, what (the primary key) make the paging order total.
          .in("target", ids).order("created_at").order("reporter").order(
            "target",
          ).order("what").range(from, to);
        if (r.error) fail("reports query");
        return r.data as ReportRow[];
      }),
    );
  }
  const stats = aggregateReports(reports);
  return profiles.map((p) => {
    const s = stats.get(p.user_id);
    return {
      user: p.user_id,
      username: p.username,
      // Relative, like the board; the avatars bucket is public so it works for a hidden photo too.
      photoUrl: photoPath(p.photo_path, p.photo_set_at),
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
        // Two statements, not one transaction: a retry after a failure in between finishes the job.
        const col = what === "photo" ? "photo_hidden" : "username_hidden";
        const up = await sb.from("profiles").update({ [col]: false }).eq(
          "user_id",
          user,
        ).select("user_id");
        if (up.error) fail("unhide");
        if (up.data.length === 0) return false;
        const del = await sb.from("reports").delete().eq("target", user).eq(
          "what",
          what,
        );
        if (del.error) fail("clear reports");
        return true;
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
