-- Leaderboards, streaks and my_stats. Callable by any authenticated user, anonymous included
-- (a signed-out player may look at the board but never appears on it).
-- "Today" is always the UTC date, never current_date (the database timezone may differ).
--
-- Photo URLs: superseded by 2026121306_hardening.sql (ruling R9). Hosted projects refuse
-- 'alter database postgres set app.supabase_url', so board_rows now always returns the relative path
-- '/storage/v1/object/public/avatars/<path>?v=<n>' and the app prefixes its SUPABASE_URL.
-- The current_setting('app.supabase_url') read below is replaced there.

create index attempts_today_board_idx on attempts (date) where practice = false;

-- Helper: current and best streak per user. A streak day is a UTC date with 3 finished
-- (solved/failed/gave_up) non-practice attempts. Current streak ends today, or yesterday if today is not complete yet.
-- p_users null means everyone. Gaps-and-islands: date minus row number is constant inside a run of consecutive days.
create function streaks_for(p_users uuid[]) returns table (user_id uuid, current_streak int, best_streak int)
language sql stable security definer set search_path = public as $$
  with days as (
    select a.user_id, a.date from attempts a
    where not a.practice and a.status in ('solved', 'failed', 'gave_up')
      and (p_users is null or a.user_id = any (p_users))
    group by a.user_id, a.date
    having count(distinct a.kind) = 3
  ), grouped as (
    select d.user_id, d.date, d.date - (row_number() over (partition by d.user_id order by d.date))::int as grp from days d
  ), islands as (
    select g.user_id, max(g.date) as last_day, count(*)::int as len from grouped g group by g.user_id, g.grp
  )
  select i.user_id,
    coalesce(max(i.len) filter (where i.last_day >= (now() at time zone 'utc')::date - 1), 0)::int,
    max(i.len)::int
  from islands i group by i.user_id;
$$;

-- Helper: one board. p_today true = today's scores, false = all time. p_limit is not clamped here.
-- Eligible: has a profile, not anonymous, not blocked by the caller, has non-practice attempts in range.
-- The caller's own row is added when it falls outside the first p_limit rows.
create function board_rows(p_today boolean, p_limit int)
returns table (rank int, user_id uuid, username text, avatar_builtin int, photo_url text, score int, streak int, is_me boolean)
language sql stable security definer set search_path = public as $$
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
    case when pk.photo_hidden or pk.photo_path is null then null
      else coalesce(nullif(current_setting('app.supabase_url', true), ''), '') || '/storage/v1/object/public/avatars/' || pk.photo_path
        || '?v=' || coalesce(extract(epoch from pk.photo_set_at)::bigint, 0) end,
    pk.score,
    coalesce(st.current_streak, 0),
    coalesce(pk.user_id = me.uid, false)
  from picked pk
  cross join me
  left join st on st.user_id = pk.user_id
  order by pk.rn;
$$;

create function board_today(p_limit int default 50)
returns table (rank int, user_id uuid, username text, avatar_builtin int, photo_url text, score int, streak int, is_me boolean)
language sql stable security definer set search_path = public as $$
  select * from board_rows(true, least(greatest(coalesce(p_limit, 50), 1), 100));
$$;

create function board_all_time(p_limit int default 50)
returns table (rank int, user_id uuid, username text, avatar_builtin int, photo_url text, score int, streak int, is_me boolean)
language sql stable security definer set search_path = public as $$
  select * from board_rows(false, least(greatest(coalesce(p_limit, 50), 1), 100));
$$;

-- The caller's own numbers. Anonymous players get numbers but null ranks (they are not on any board).
create function my_stats()
returns table (today_score int, total int, current_streak int, best_streak int, today_rank int, all_time_rank int)
language sql stable security definer set search_path = public as $$
  select
    coalesce((select sum(a.score) from attempts a
      where a.user_id = auth.uid() and not a.practice and a.date = (now() at time zone 'utc')::date), 0)::int,
    coalesce((select sum(a.score) from attempts a where a.user_id = auth.uid() and not a.practice), 0)::int,
    coalesce((select s.current_streak from streaks_for(array[auth.uid()]) s), 0),
    coalesce((select s.best_streak from streaks_for(array[auth.uid()]) s), 0),
    (select b.rank from board_rows(true, 2147483647) b where b.is_me),
    (select b.rank from board_rows(false, 2147483647) b where b.is_me);
$$;

-- Carried from Task 10: my_blocks() must mask auto-hidden usernames like the boards do.
create or replace function my_blocks() returns table (user_id uuid, username text)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := require_real_user();
begin
  return query
    select b.blocked,
      case when p.username_hidden then 'player_' || left(b.blocked::text, 6) else p.username end
    from blocks b join profiles p on p.user_id = b.blocked
    where b.blocker = uid order by b.created_at;
end;
$$;

revoke execute on function streaks_for(uuid[]), board_rows(boolean, int), board_today(int), board_all_time(int), my_stats(), my_blocks()
  from public, anon, authenticated;
grant execute on function board_today(int), board_all_time(int), my_stats(), my_blocks() to authenticated;
