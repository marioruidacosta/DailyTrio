// Supabase Edge Function `delete-account`: removes the caller's photo, then the auth user
// (which cascades to every row). POST /functions/v1/delete-account with the user's JWT.
// Full specifier, not the root import map: the deployed function bundles without the repo's deno.json.
// deno-lint-ignore no-import-prefix
import { createClient } from "jsr:@supabase/supabase-js@2";
import { serveHttp } from "./handler.ts";

// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every Edge Function.
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
}
// Service-role client: bypasses RLS, so it must never leave the server.
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve((req) =>
  serveHttp(req, {
    userId: async (token) => {
      const { data, error } = await db.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    admin: {
      async removeAvatar(uid) {
        const { error } = await db.storage.from("avatars").remove([
          `${uid}/avatar.jpg`,
        ]);
        if (error) throw new Error("storage remove failed");
      },
      async deleteUser(uid) {
        const { error } = await db.auth.admin.deleteUser(uid);
        if (error) throw new Error("delete user failed");
      },
    },
  })
);
