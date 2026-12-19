# Supabase setup runbook

One-time setup of the live Brainshelf backend. Every step that touches an account or a server needs the owner's OK before it runs.

Who: **Owner** does it in a browser. **Agent** runs it only after the owner says OK.

Keep `SUPABASE_SERVICE_ROLE_KEY` and `PUZZLE_SEED_KEY` only in the git-ignored `.env.local` (or the shell) and in GitHub secrets. Never commit or print them.

## 1. Create the Supabase project (Owner)

- Dashboard, New project, name `dailytrio`, region **EU** (Frankfurt or another EU region), free plan.
- The free tier allows two active projects. Libravio already uses one, so this is the second.
- Save the database password in your password manager.
- Note the project ref (the `<ref>` in `https://<ref>.supabase.co`), the project URL, the **publishable key** (`sb_publishable_…`, the client key the app and the smoke test use; older projects call it the anon key) and the **secret key** (`sb_secret_…`, used as `SUPABASE_SERVICE_ROLE_KEY`) (Project settings, API keys).
- In the repo root create the git-ignored file `.env.local` (`.env*` is in `.gitignore`) with two lines, no quotes: `SUPABASE_URL=https://<ref>.supabase.co` and `SUPABASE_SERVICE_ROLE_KEY=<secret key, sb_secret_…>`. Save it with LF line endings (VS Code: bottom-right CRLF, click, choose LF), or the key gets a trailing `\r`. Steps 6 and 7 load it.
- Add the puzzle seed key as a third line, without showing it on screen (Git Bash, repo root):
  ```
  echo "PUZZLE_SEED_KEY=$(openssl rand -hex 32)" >> .env.local
  ```
  (Without openssl: `deno eval "console.log(Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''))"` and paste the output after `PUZZLE_SEED_KEY=`.) The generator refuses to run without a key of at least 32 characters. The key is mixed into every puzzle's random seed; the code and word data are public, so without a secret key anyone could compute every future puzzle and its answer. Never commit it. Save it in your password manager too. Losing it only means past puzzles can no longer be re-derived from code; they are stored in the database, so nothing breaks. Changing it changes only puzzles not yet generated.

## 2. Auth settings (Owner)

Authentication, then:

- Providers, Email: enabled, **Confirm email** on. The hosted project sends 8-digit sign-in codes (Authentication, Providers, Email, "Email OTP Length"); the app accepts 6 to 10 digits, so either setting works. `otp_length` in `supabase/config.toml` is still 6.
- Sign In / Providers, **Allow anonymous sign-ins**: turn it **on**. It is off by default in new projects; the app and `play` rely on it.
- Emails, Templates: edit **Magic Link**, **Confirm signup** and **Change email address** so the body shows the code, for example `<p>Your Brainshelf code: <strong>{{ .Token }}</strong></p>`. Sign-in is by code, not by link, so remove `{{ .ConfirmationURL }}`. The app turns an anonymous player into an email user with `updateUser({ email })`, which sends the **Change email address** template. A first sign-in with a new email address uses **Confirm signup**. Saved template changes can take a few minutes to reach outgoing emails.
- URL configuration: leave the site URL for now. Plan 2 sets the app link.

## 3. Sign-in emails through Brevo (Owner)

Use a **new free Brevo account just for this game**, not Libravio's.

- Create the account, then SMTP & API, create an SMTP key.
- Add and verify a sender address.
- Supabase, Authentication, Emails, SMTP settings, enable custom SMTP:
  - Host `smtp-relay.brevo.com`, port `587`
  - Username: the SMTP login shown in Brevo; password: the SMTP key
  - Sender email: the verified address; sender name `Brainshelf`
- Send a test sign-in to your own address and check that an email arrives **with a code** in it (not a link).

## 4. Apply the migrations (Agent with owner's OK, or Owner)

Seven files, in this order:

1. `supabase/migrations/2026121301_core.sql`
2. `supabase/migrations/2026121302_profiles.sql`
3. `supabase/migrations/2026121303_moderation.sql`
4. `supabase/migrations/2026121304_boards.sql`
5. `supabase/migrations/2026121305_service_role_grants.sql`
6. `supabase/migrations/2026121306_hardening.sql`
7. `supabase/migrations/2026121307_book_games.sql`

File 5 matters on hosted projects: new projects did not grant the public schema to `service_role`, so the generator, loaders and functions (which use the secret key) failed with `42501 permission denied`. The local Supabase used in CI grants it by default. File 6 adds `blocked_substrings`, the username token rule, the report lock, the relative photo URL and `search_path` hardening. File 7 widens the puzzle kinds to five (First Line, Shelf Order) and makes the streak count a day when every puzzle stored for it is finished.

Option A (Agent): Supabase MCP `apply_migration`, once per file, when signed in.

Option B (Owner): paste each file into Dashboard, SQL editor, and run it. In order, one at a time.

The history fix below matters only if you will later use `supabase db push`. CI tests against a local database, so skipping it is valid.

Option A (MCP) wrote history rows with 14-digit timestamp versions. Look first:

```sql
select version, name from supabase_migrations.schema_migrations order by version;
```

Then rename to the file versions:

```sql
update supabase_migrations.schema_migrations set version = '2026121301' where name = 'core';
update supabase_migrations.schema_migrations set version = '2026121302' where name = 'profiles';
update supabase_migrations.schema_migrations set version = '2026121303' where name = 'moderation';
update supabase_migrations.schema_migrations set version = '2026121304' where name = 'boards';
update supabase_migrations.schema_migrations set version = '2026121305' where name = 'service_role_grants';
update supabase_migrations.schema_migrations set version = '2026121306' where name = 'hardening';
update supabase_migrations.schema_migrations set version = '2026121307' where name = 'book_games';
```

(Use the `name` values the listing shows.)

Option B (SQL editor) writes no history rows, so add them:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('2026121301','core'),('2026121302','profiles'),('2026121303','moderation'),('2026121304','boards'),
  ('2026121305','service_role_grants'),('2026121306','hardening'),('2026121307','book_games')
on conflict do nothing;
```

If the schema or table does not exist, skip the history fix.

Board photo URLs are relative (`/storage/v1/object/public/avatars/<path>?v=<n>`); the app prefixes its `SUPABASE_URL`. Nothing to set in the database.

## 5. Deploy the Edge Functions (Agent with owner's OK)

`play`, `delete-account` and `admin` read `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Supabase injects both into hosted functions; no secrets to set.

Direct database connections fail on the owner's corporate network. `--use-api` works. Run from the repo root. In agent mode the CLI needs `--yes`; add it only after the owner's OK.

```
npx supabase functions deploy play --use-api --project-ref <ref> --yes
npx supabase functions deploy delete-account --use-api --project-ref <ref> --yes
npx supabase functions deploy admin --use-api --project-ref <ref> --yes
```

`admin` (the owner-only page for reported players) also needs one secret, the comma-separated auth user ids allowed to use it. The owner sets it from the shell (Authentication > Users shows the ids; never write a real id in a file):

```
npx supabase secrets set ADMIN_USER_IDS=<owner-user-id>[,<other-id>] --project-ref <ref>
```

Without the secret nobody is an admin and every action but `whoami` answers 403.

If the CLI asks to log in, the owner runs `npx supabase login` (or provides `SUPABASE_ACCESS_TOKEN` in the shell only).

## 6. Load Bridge data and blocked words (Agent with owner's OK)

Run locally from the repo root. Deno is `C:/Users/mcosta/devtools/deno/deno.exe` (below it is written `deno`; add its folder to `PATH` or use the full path). On the corporate TLS proxy set `DENO_TLS_CA_STORE=system` if downloads or requests fail.

Only `play`'s Bridge judging needs the loaded data. The generator reads `data/` from disk.

Load the variables from `.env.local` (step 1); this keeps the key out of shell history (Git Bash):

```
set -a; . ./.env.local; set +a
```

Then:

```
deno run --allow-read --allow-env --allow-net tools/load-bridge.ts
deno run --allow-read --allow-env --allow-net tools/load-blocked-words.ts
```

`load-bridge.ts` prints `loaded N words, M links`. `load-blocked-words.ts` fills `blocked_words` and `blocked_substrings` (needs migration 6). Both loaders are safe to re-run (upserts). They never delete: when a word leaves `data/`, remove it from the database by hand (SQL editor), links first:

```sql
delete from bridge_links where a in ('<word>') or b in ('<word>');
delete from bridge_words where word in ('<word>');
```

## 7. First puzzle generation (Agent with owner's OK)

The generator creates the missing puzzles for today through today + 21: 22 days x 3 kinds = **66 rows**.

**Before the `backend` branch is merged**, `generate.yml` cannot be dispatched (`workflow_dispatch` needs the workflow on `main`). Run it locally with the variables loaded as in step 6:

```
deno task generate
```

**After the merge**:

1. Owner: GitHub repo, Settings, Secrets and variables, Actions, add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `PUZZLE_SEED_KEY` (the same value as in `.env.local`).
2. Run the `generate` workflow once by hand (Actions, generate, Run workflow). It then runs daily at 03:00 UTC and makes a keepalive commit on the 1st of each month.

Check (SQL editor):

```sql
select count(*) from puzzles;   -- 66 after the first run
```

## 8. Moderation review (Owner)

Use the admin page first: open `https://marioruidacosta.github.io/DailyTrio/app/#/admin` (Profile shows an Admin link for the owner). It lists the players the server has hidden, with their report counts, and has Restore photo, Restore username and Remove account. Remove deletes the photo first, then the account. The page works only for the ids in the `admin` function's `ADMIN_USER_IDS` secret; everyone else sees "Not allowed".

If the admin page is unavailable, the same steps work in the SQL editor:

1. See who is flagged:
   ```sql
   select user_id, username, photo_hidden, username_hidden from profiles where photo_hidden or username_hidden;
   ```
2. Report is wrong: clear the flag and delete the reports.
   ```sql
   update profiles set photo_hidden = false where user_id = '<id>';      -- or username_hidden = false
   delete from reports where target = '<id>' and what = 'photo';         -- or 'username'
   ```
3. Report is right: delete the photo first, then the account. The avatars bucket is public, so deleting only the account would leave the photo reachable by its URL.
   1. Storage, `avatars`, open folder `<id>`, delete `avatar.jpg` (and the folder if it stays).
   2. Authentication, Users, delete the user. Profile, reports and blocks cascade.

A user who renames, or uploads a newer photo, clears their own flag and those reports automatically. Three reports from distinct players hide a photo or username.

Accepted risk: a hidden photo is no longer listed on the boards, but the file stays reachable by its URL (public bucket; the user id is visible to other players) until the owner deletes it or the user replaces it. Review hidden photos promptly; delete the file when the report is right.

Monthly, look for photos whose account is gone (the in-app deletion keeps going when the photo removal fails) and delete them in Storage:

```sql
select name from storage.objects o where bucket_id = 'avatars'
  and not exists (select 1 from auth.users u where u.id::text = split_part(o.name, '/', 1));
```

## 9. Account deletion requests by email (Owner)

`delete-account.html` promises deletion within **30 days** of an email request.

1. Check the request comes from the account's email address. Find the user: Authentication, Users, search the email; copy the user id.
2. Delete the photo first: Storage, `avatars`, folder `<id>`, delete `avatar.jpg`.
3. Delete the user: Authentication, Users, delete. Profile, attempts, reports and blocks cascade.
4. Reply to confirm.

A player who only played signed out has no email on file; their anonymous account cannot be matched to an email request. They delete it in the app.

## 10. Smoke test (Agent, after steps 1 to 7)

From a Deno script in the scratchpad, not in the repo, using the publishable key and `@supabase/supabase-js`:

1. `signInAnonymously()`.
2. Call function `play` with `{ "action": "today" }`: three puzzles come back and the JSON holds no secret keys (no answers, solutions or future dates).
3. `{ "action": "rule_test", "date": "<today UTC>", "item": "<any word>" }` returns a verdict.
4. RPC `board_today` returns a list (empty before any scores) with no error.

## If something fails

- **`functions deploy` hangs or reports a database connection error:** the network blocks direct connections. Use `--use-api`.
- **CLI asks a question and stops:** agent mode needs `--yes`.
- **TLS or certificate errors (Deno, curl, Node):** corporate proxy. Deno: `DENO_TLS_CA_STORE=system`. curl: `--ssl-no-revoke`.
- **`supabase db push` wants to re-apply migrations:** the history rows still carry timestamps. Redo the rename in step 4.
- **Loader says `SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set`:** the variables are not exported in this shell.
- **Generator says `PUZZLE_SEED_KEY must be set`:** the key is missing from `.env.local` (step 1) or the GitHub secrets (step 7), or is shorter than 32 characters.
- **Generator makes fewer than 66 puzzles:** run `deno task generate` again; it only fills what is missing. The generator reads `data/` from disk, so the loaders are not the cause; read its error output.
- **Sign-in code never arrives:** check the Brevo sender is verified and the SMTP key is right; check Brevo's logs and the spam folder.
- **Requesting a code returns `504 upstream request timeout`:** Supabase cannot reach the SMTP server. Check the host and port (`smtp-relay.brevo.com`, `587`); a wrong key fails fast instead.
- **The email still shows a link after editing the templates:** wait a few minutes and request a new code; check that the template is the one for this case (Confirm signup for a new address).
- **`generate` workflow cannot be run:** the branch is not on `main` yet. Run locally.
