-- pgTAP tests for the five puzzle kinds and the streak over every stored puzzle. Dates are relative to UTC today.
begin;
create extension if not exists pgtap with schema extensions;
select * from plan(8);

insert into auth.users (id, email, aud, role) values
  ('cccccccc-0000-0000-0000-000000000001', 'c1@test.local', 'authenticated', 'authenticated'),
  ('cccccccc-0000-0000-0000-000000000002', 'c2@test.local', 'authenticated', 'authenticated'),
  ('cccccccc-0000-0000-0000-000000000003', 'c3@test.local', 'authenticated', 'authenticated');

-- kinds: the two new wire names are accepted, anything else is not
select lives_ok($$insert into puzzles (date, kind, difficulty, public, secret)
  values ((now() at time zone 'utc')::date - 9, 'first_line', 1, '{}', '{}')$$, 'first_line puzzle is accepted');
select lives_ok($$insert into puzzles (date, kind, difficulty, public, secret)
  values ((now() at time zone 'utc')::date - 9, 'shelf_order', 1, '{}', '{}')$$, 'shelf_order puzzle is accepted');
select throws_ok($$insert into puzzles (date, kind, difficulty, public, secret)
  values ((now() at time zone 'utc')::date - 9, 'bogus', 1, '{}', '{}')$$, '23514', null, 'an unknown kind is refused');

-- a day from before the change (three puzzles) and a day with all five
insert into puzzles (date, kind, difficulty, public, secret)
select (now() at time zone 'utc')::date - d, k, 1, '{}', '{}'
from (values (5, 'secret_rule'), (5, 'glyph'), (5, 'bridge'),
  (0, 'secret_rule'), (0, 'glyph'), (0, 'bridge'), (0, 'first_line'), (0, 'shelf_order')) v (d, k);

-- user 1: three finished attempts on the three-puzzle day
insert into attempts (user_id, date, kind, practice, status, score, finished_at)
select 'cccccccc-0000-0000-0000-000000000001', (now() at time zone 'utc')::date - 5, k, false, 'solved', 10, now()
from unnest(array['secret_rule', 'glyph', 'bridge']) k;
select results_eq($$select best_streak from streaks_for(array['cccccccc-0000-0000-0000-000000000001'::uuid])$$,
  $$values (1)$$, 'three-puzzle day before the change counts');

-- user 2: four finished and one still playing on the five-puzzle day
insert into attempts (user_id, date, kind, practice, status, score, finished_at)
select 'cccccccc-0000-0000-0000-000000000002', (now() at time zone 'utc')::date, k, false, 'solved', 10, now()
from unnest(array['secret_rule', 'glyph', 'bridge', 'first_line']) k;
insert into attempts (user_id, date, kind, practice, status)
values ('cccccccc-0000-0000-0000-000000000002', (now() at time zone 'utc')::date, 'shelf_order', false, 'playing');
select is((select count(*)::int from streaks_for(array['cccccccc-0000-0000-0000-000000000002'::uuid])), 0,
  'five-puzzle day needs all five: four finished is not a streak day');

update attempts set status = 'gave_up', finished_at = now()
where user_id = 'cccccccc-0000-0000-0000-000000000002' and kind = 'shelf_order';
select results_eq($$select current_streak, best_streak from streaks_for(array['cccccccc-0000-0000-0000-000000000002'::uuid])$$,
  $$values (1, 1)$$, 'five-puzzle day with all five finished counts');

-- user 3: only the three original kinds finished on the five-puzzle day (the turn-on day)
insert into attempts (user_id, date, kind, practice, status, score, finished_at)
select 'cccccccc-0000-0000-0000-000000000003', (now() at time zone 'utc')::date, k, false, 'solved', 10, now()
from unnest(array['secret_rule', 'glyph', 'bridge']) k;
select is((select count(*)::int from streaks_for(array['cccccccc-0000-0000-0000-000000000003'::uuid])), 0,
  'five-puzzle day with only the three original kinds finished is not a streak day');

select ok(not has_function_privilege('authenticated', 'streaks_for(uuid[])', 'execute'), 'streaks_for is still not callable');

select * from finish();
rollback;
