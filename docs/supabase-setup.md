# Supabase setup runbook

One-time setup of the live Daily Trio backend. Every step that touches an account or a server needs the owner's OK before it runs.

Who: **Owner** does it in a browser. **Agent** runs it only after the owner says OK.

Keep `SUPABASE_SERVICE_ROLE_KEY` and `PUZZLE_SEED_KEY` only in the git-ignored `.env.local` (or the shell) and in GitHub secrets. Never commit or print them.

## 1. Create the Supabase project (Owner)

- Dashboard, New project, name `dailytrio`, region **EU** (Frankfurt or another EU region), free plan.
- The free tier allows two active projects. Libravio already uses one, so this is the second.
- Save the database password in your password manager.
- Note the project ref (the `<ref>` in `https://<ref>.supabase.co`), the project URL, the **anon key** (needed for the smoke test) and the service-role key (Project settings, API).
- In the repo root create the git-ignored file `.env.local` (`.env*` is in `.gitignore`) with two lines, no quotes: `SUPABASE_URL=https://<ref>.supabase.co` and `SUPABASE_SERVICE_ROLE_KEY=<service-role key>`. Save it with LF line endings (VS Code: bottom-right CRLF, click, choose LF), or the key gets a trailing `\r`. Steps 6 and 7 load it.
- Add the puzzle seed key as a third line, without showing it on screen (Git Bash, repo root):
  ```
  echo "PUZZLE_SEED_KEY=$(openssl rand -hex 32)" >> .env.local
  ```
  (Without openssl: `deno eval "console.log(Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''))"` and paste the output after `PUZZLE_SEED_KEY=`.) The generator refuses to run without a key of at least 32 characters. The key is mixed into every puzzle's random seed; the code and word data are public, so without a secret key anyone could compute every future puzzle and its answer. Never commit it. Save it in your password manager too. Losing it only means past puzzles can no longer be re-derived from code; they are stored in the database, so nothing breaks. Changing it changes only puzzles not yet generated.

## 2. Auth settings (Owner)

Authentication, then:

- Providers, Email: enabled, **Confirm email** on. The sign-in code is 6 digits (`otp_length = 6` in `supabase/config.toml`; check the hosted setting, Authentication, Providers, Email, "Email OTP Length").
- Sign In / Providers, **Allow anonymous sign-ins**: on. The app and `play` rely on it.
- Emails, Templates: edit **Magic Link** and **Confirm signup** so the body shows the 6-digit code, for example `<p>Your Daily Trio code: <strong>{{ .Token }}</strong></p>`. Sign-in is by code, not by link, so remove `{{ .ConfirmationURL }}`.
- URL configuration: leave the site URL for now. Plan 2 sets the app link.

## 3. Sign-in emails through Brevo (Owner)

Use a **new free Brevo account just for this game**, not Libravio's.

- Create the account, then SMTP & API, create an SMTP key.
- Add and verify a sender address.
- Supabase, Authentication, Emails, SMTP settings, enable custom SMTP:
  - Host `smtp-relay.brevo.com`, port `587`
  - Username: the SMTP login shown in Brevo; password: the SMTP key
  - Sender email: the verified address; sender name `Daily Trio`
- Send a test sign-in to your own address and check that an email arrives **with a 6-digit code** in it (not a link).

## 4. Apply the migrations (Agent with owner's OK, or Owner)

Four files, in this order:

1. `supabase/migrations/2026121301_core.sql`
2. `supabase/migrations/2026121302_profiles.sql`
3. `supabase/migrations/2026121303_moderation.sql`
4. `supabase/migrations/2026121304_boards.sql`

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
```

(Use the `name` values the listing shows.)

Option B (SQL editor) writes no history rows, so add them:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('2026121301','core'),('2026121302','profiles'),('2026121303','moderation'),('2026121304','boards')
on conflict do nothing;
```

If the schema or table does not exist, skip the history fix.

Then set the photo base URL used by the board functions (Owner, SQL editor):

```sql
alter database postgres set app.supabase_url = 'https://<ref>.supabase.co';
```

It applies to new sessions only. Verify in a fresh SQL editor tab: `select current_setting('app.supabase_url', true);`

## 5. Deploy the Edge Functions (Agent with owner's OK)

`play` and `delete-account` read `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Supabase injects both into hosted functions; no secrets to set.

Direct database connections fail on the owner's corporate network. `--use-api` works. Run from the repo root. In agent mode the CLI needs `--yes`; add it only after the owner's OK.

```
npx supabase functions deploy play --use-api --project-ref <ref> --yes
npx supabase functions deploy delete-account --use-api --project-ref <ref> --yes
```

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

`load-bridge.ts` prints `loaded N words, M links`. Both loaders are safe to re-run (upserts).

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

## 8. Moderation review (Owner, SQL editor)

Until the admin page exists:

1. See who is flagged:
   ```sql
   select user_id, username, photo_hidden, username_hidden from profiles where photo_hidden or username_hidden;
   ```
2. Report is wrong: clear the flag and delete the reports.
   ```sql
   update profiles set photo_hidden = false where user_id = '<id>';      -- or username_hidden = false
   delete from reports where target = '<id>' and what = 'photo';         -- or 'username'
   ```
3. Report is right: delete the account (Authentication, Users, delete). Profile, reports and blocks cascade.

A user who renames, or uploads a newer photo, clears their own flag and those reports automatically. Three reports from distinct players hide a photo or username.

## 9. Smoke test (Agent, after steps 1 to 7)

From a Deno script in the scratchpad, not in the repo, using the anon key and `@supabase/supabase-js`:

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
- **Photo URLs lack the host:** `app.supabase_url` is not set (step 4).
- **`generate` workflow cannot be run:** the branch is not on `main` yet. Run locally.
