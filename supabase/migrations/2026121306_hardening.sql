-- Hardening after the final review. Migrations 01-04 are applied on the live project and stay
-- unchanged; every behaviour change lands here.
--
-- 1. Username blocklist (M2): blocked_words (LDNOOBW) now matches whole name tokens only, so
--    Titan, Glass, Bass, Class, Raccoon, Canal, Essex and Title are accepted. A new table
--    blocked_substrings (data/strong-substrings.txt: strong slurs and profanity that are never
--    innocent inside a word) is matched anywhere in the name.
-- 2. report_player (M1) locks the target's profile first, so two concurrent reports cannot each
--    count 2 and both miss the auto-hide at 3.
-- 3. board_rows (I3, ruling R9) returns the photo as the relative path
--    '/storage/v1/object/public/avatars/<path>?v=<n>' and no longer reads app.supabase_url (hosted
--    projects refuse 'alter database ... set'). Plan 2 clients prefix their SUPABASE_URL.
-- 4. profiles.created_at is not null (it always had a default).
-- 5. Every security definer function gets search_path = public, pg_temp (M9).

-- 1. Username blocklist ---------------------------------------------------------------------------

create table blocked_substrings (word text primary key);
alter table blocked_substrings enable row level security;
-- No policies: only security definer functions and the service role (the loader) touch it.
revoke all on blocked_substrings from anon, authenticated;
grant all on blocked_substrings to service_role;

-- True when the name contains a strong substring anywhere, or one of its tokens (runs of letters;
-- '_', digits and anything else split them) is exactly a blocked word. Entries shorter than 3
-- characters are ignored, as before.
create function username_blocked(p_username text) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select exists (
      select 1 from blocked_substrings s
      where length(s.word) >= 3 and strpos(lower(p_username), s.word) > 0
    ) or exists (
      select 1 from regexp_split_to_table(lower(p_username), '[^a-z]+') as t (token)
      join blocked_words b on b.word = t.token
      where length(b.word) >= 3
    );
$$;
revoke execute on function username_blocked(text) from public, anon, authenticated;

-- Body copied from 2026121303 (which replaced 2026121302); only the blocklist check changed.
create or replace function claim_username(p_username text) returns profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := require_real_user();
  old_name text;
  r profiles;
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'invalid_username';
  end if;
  if username_blocked(p_username) then
    raise exception 'username_blocked';
  end if;
  select username into old_name from profiles where user_id = uid;
  begin
    insert into profiles (user_id, username, avatar_builtin)
    values (uid, p_username, 1 + floor(random() * 24)::int)
    on conflict (user_id) do update set username = excluded.username,
      -- only a real rename (not a case-only change) un-hides an auto-hidden name
      username_hidden = case when lower(profiles.username) <> lower(excluded.username) then false else profiles.username_hidden end
    returning * into r;
  exception when unique_violation then
    raise exception 'username_taken';
  end;
  if old_name is not null and lower(old_name) <> lower(p_username) then
    delete from reports where target = uid and what = 'username';
  end if;
  return r;
end;
$$;

-- 2. Report race ----------------------------------------------------------------------------------

create or replace function report_player(p_target uuid, p_what text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := require_real_user();
begin
  if p_target is null or p_target = uid or p_what is null or p_what not in ('photo', 'username') then
    raise exception 'bad_request';
  end if;
  -- Lock the target's profile: concurrent reports on one player run one after another, and the
  -- auto-hide trigger (a new statement, so a new snapshot) counts every report committed before.
  perform 1 from profiles where user_id = p_target for update;
  if not found then
    raise exception 'bad_request';
  end if;
  insert into reports (reporter, target, what) values (uid, p_target, p_what)
  on conflict do nothing;
end;
$$;

-- 3. Board photo URL (relative path) --------------------------------------------------------------

-- Body copied from 2026121304; only the photo_url expression changed.
create or replace function board_rows(p_today boolean, p_limit int)
returns table (rank int, user_id uuid, username text, avatar_builtin int, photo_url text, score int, streak int, is_me boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as uid),
  totals as (
    select a.user_id, sum(a.score)::int as score from attempts a
    where not a.practice and (not p_today or a.date = (now() at time zone 'utc')::date)
    group by a.user_id
  ), eligible as (
    select t.user_id, t.score, p.username, p.username_hidden, p.avatar_builtin, p.photo_path, p.photo_hidden, p.photo_set_at
    from totals t
    join profiles p on p.user_id = t.user_id
    join auth.users u on u.id = t.user_id
    where not coalesce(u.is_anonymous, false)
      and not exists (select 1 from blocks b, me where b.blocker = me.uid and b.blocked = t.user_id)
  ), ranked as (
    select e.*, rank() over (order by e.score desc)::int as rk,
      row_number() over (order by e.score desc, e.user_id) as rn
    from eligible e
  ), picked as (
    select r.* from ranked r, me where r.rn <= p_limit or r.user_id = me.uid
  ), st as (
    select s.* from streaks_for(coalesce((select array_agg(pk.user_id) from picked pk), '{}')) s
  )
  select pk.rk,
    pk.user_id,
    case when pk.username_hidden then 'player_' || left(pk.user_id::text, 6) else pk.username end,
    pk.avatar_builtin,
    -- relative to the project URL; the app prefixes its SUPABASE_URL
    case when pk.photo_hidden or pk.photo_path is null then null
      else '/storage/v1/object/public/avatars/' || pk.photo_path
        || '?v=' || coalesce(extract(epoch from pk.photo_set_at)::bigint, 0) end,
    pk.score,
    coalesce(st.current_streak, 0),
    coalesce(pk.user_id = me.uid, false)
  from picked pk
  cross join me
  left join st on st.user_id = pk.user_id
  order by pk.rn;
$$;

-- 4. Profiles ------------------------------------------------------------------------------------

alter table profiles alter column created_at set not null;

-- 5. search_path on every security definer function (pg_temp last, so a temporary object can
--    never shadow a public one) -------------------------------------------------------------------

alter function require_real_user() set search_path = public, pg_temp;
alter function claim_username(text) set search_path = public, pg_temp;
alter function set_avatar_builtin(int) set search_path = public, pg_temp;
alter function set_avatar_photo() set search_path = public, pg_temp;
alter function my_profile() set search_path = public, pg_temp;
alter function reports_auto_hide() set search_path = public, pg_temp;
alter function report_player(uuid, text) set search_path = public, pg_temp;
alter function block_player(uuid) set search_path = public, pg_temp;
alter function unblock_player(uuid) set search_path = public, pg_temp;
alter function my_blocks() set search_path = public, pg_temp;
alter function streaks_for(uuid[]) set search_path = public, pg_temp;
alter function board_rows(boolean, int) set search_path = public, pg_temp;
alter function board_today(int) set search_path = public, pg_temp;
alter function board_all_time(int) set search_path = public, pg_temp;
alter function my_stats() set search_path = public, pg_temp;

-- create or replace keeps existing grants; restate them so this file reads on its own.
revoke execute on function claim_username(text), report_player(uuid, text) from public, anon;
grant execute on function claim_username(text), report_player(uuid, text) to authenticated;
grant execute on function username_blocked(text) to service_role;
