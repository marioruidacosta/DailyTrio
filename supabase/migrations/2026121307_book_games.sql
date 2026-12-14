-- Brainshelf: five puzzle kinds a day (First Line and Shelf Order join the original three).
-- attempts has no kind check of its own: its (date, kind) foreign key to puzzles follows this one.

alter table puzzles drop constraint puzzles_kind_check;
alter table puzzles add constraint puzzles_kind_check
  check (kind in ('secret_rule', 'glyph', 'bridge', 'first_line', 'shelf_order'));

-- A streak day is a UTC date where the finished (solved/failed/gave_up) non-practice attempts cover every
-- puzzle stored for that date: 3 for days generated before this change, 5 after. Only the having line differs
-- from 2026121304_boards.sql. create or replace keeps the existing privileges (no grants for any role).
create or replace function streaks_for(p_users uuid[]) returns table (user_id uuid, current_streak int, best_streak int)
language sql stable security definer set search_path = public as $$
  with days as (
    select a.user_id, a.date from attempts a
    where not a.practice and a.status in ('solved', 'failed', 'gave_up')
      and (p_users is null or a.user_id = any (p_users))
    group by a.user_id, a.date
    having count(distinct a.kind) = (select count(*) from puzzles p where p.date = a.date)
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

-- Re-apply the hardening from 2026121306 (create or replace reset it to the clause above).
alter function streaks_for(uuid[]) set search_path = public, pg_temp;
