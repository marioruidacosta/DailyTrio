-- pgTAP tests for leaderboards, streaks and my_stats. All dates are relative to today in UTC.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Users: 1 Alice, 2 Bob, 3 Cara, 4 Dan (hidden name), 5 Eve, 6 Fay (photo), 7 Gus (hidden photo),
-- 8 Hank (practice only), 9 Ivy (anonymous, later linked), 10 Jon (anonymous with profile), 11 Kim
insert into auth.users (id, email, aud, role, is_anonymous)
select ('bbbbbbbb-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'u' || n || '@test.local', 'authenticated', 'authenticated', n in (9, 10)
from generate_series(1, 11) n;

insert into puzzles (date, kind, difficulty, public, secret)
select (now() at time zone 'utc')::date - o, k, 1, '{}', '{}'
from generate_series(0, 3) o, unnest(array['secret_rule', 'glyph', 'bridge']) k;

insert into profiles (user_id, username, avatar_builtin, photo_path, photo_hidden, username_hidden, photo_set_at) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Alice', 1, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Bob', 2, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'Cara', 3, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000004', 'Dan', 4, null, false, true, null),
  ('bbbbbbbb-0000-0000-0000-000000000005', 'Eve', 5, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000006', 'Fay', 6, 'bbbbbbbb-0000-0000-0000-000000000006/avatar.jpg', false, false, '2026-01-01 00:00:00+00'),
  ('bbbbbbbb-0000-0000-0000-000000000007', 'Gus', 7, 'bbbbbbbb-0000-0000-0000-000000000007/avatar.jpg', true, false, '2026-01-01 00:00:00+00'),
  ('bbbbbbbb-0000-0000-0000-000000000008', 'Hank', 8, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000010', 'Jon', 10, null, false, false, null),
  ('bbbbbbbb-0000-0000-0000-000000000011', 'Kim', 11, null, false, false, null);

create function pg_temp.day(uid text, off int, s1 int, s2 int, s3 int, st text default 'solved', prac boolean default false)
returns void language sql as $$
  insert into attempts (user_id, date, kind, practice, status, score, finished_at)
  select ('bbbbbbbb-0000-0000-0000-' || lpad(uid, 12, '0'))::uuid, (now() at time zone 'utc')::date - off, v.k, prac, st, v.s, now()
  from (values ('secret_rule', s1), ('glyph', s2), ('bridge', s3)) v (k, s);
$$;

-- Alice: 3 complete days, 250 each. Bob: 250 today (ties Alice), a lone complete day 3 days ago (30).
select pg_temp.day('1', 0, 100, 100, 50); select pg_temp.day('1', 1, 100, 100, 50); select pg_temp.day('1', 2, 100, 100, 50);
select pg_temp.day('2', 0, 100, 100, 50); select pg_temp.day('2', 3, 10, 10, 10);
-- Cara: days 3 and 2 complete, then missed yesterday and today.
select pg_temp.day('3', 3, 10, 10, 10); select pg_temp.day('3', 2, 10, 10, 10);
-- Dan: 180 today.
select pg_temp.day('4', 0, 60, 60, 60);
-- Eve: 100 today but the day is not complete (one attempt still playing).
insert into attempts (user_id, date, kind, practice, status, score) values
  ('bbbbbbbb-0000-0000-0000-000000000005', (now() at time zone 'utc')::date, 'secret_rule', false, 'solved', 100),
  ('bbbbbbbb-0000-0000-0000-000000000005', (now() at time zone 'utc')::date, 'glyph', false, 'gave_up', 0),
  ('bbbbbbbb-0000-0000-0000-000000000005', (now() at time zone 'utc')::date, 'bridge', false, 'playing', 0);
-- Fay 10 and Gus 5 today, one attempt each.
insert into attempts (user_id, date, kind, practice, status, score) values
  ('bbbbbbbb-0000-0000-0000-000000000006', (now() at time zone 'utc')::date, 'glyph', false, 'solved', 10),
  ('bbbbbbbb-0000-0000-0000-000000000007', (now() at time zone 'utc')::date, 'glyph', false, 'solved', 5);
-- Hank: practice only. Jon: anonymous with a profile row. Ivy: anonymous, no profile yet.
select pg_temp.day('8', 0, 100, 100, 100, 'solved', true);
select pg_temp.day('10', 0, 100, 100, 100);
select pg_temp.day('9', 0, 100, 100, 100); select pg_temp.day('9', 1, 40, 40, 40);
-- Kim: yesterday and the day before complete, today not started.
select pg_temp.day('11', 1, 20, 20, 20); select pg_temp.day('11', 2, 20, 20, 20);

create function pg_temp.act_as(uid uuid, anon boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated', 'is_anonymous', anon)::text, true);
$$;

select ok(has_function_privilege('authenticated', 'board_today(int)', 'execute'), 'authenticated may call board_today');
select ok(not has_function_privilege('anon', 'board_today(int)', 'execute'), 'anon may not call board_today');
select ok(not has_function_privilege('anon', 'board_all_time(int)', 'execute'), 'anon may not call board_all_time');
select ok(not has_function_privilege('anon', 'my_stats()', 'execute'), 'anon may not call my_stats');
select ok(not has_function_privilege('authenticated', 'board_rows(boolean, int)', 'execute'), 'helper board_rows is not callable');
select ok(not has_function_privilege('authenticated', 'streaks_for(uuid[])', 'execute'), 'helper streaks_for is not callable');

set local role authenticated;
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000001');

-- today board: practice-only, anonymous and profile-less users are absent; ties share a rank.
-- A player whose only attempt today is still playing would appear with score 0 (Eve has 100 here).
select is((select count(*)::int from board_today()), 6, 'today board has 6 eligible players');
select is((select array_agg(rank order by rank, user_id) from board_today()), array[1, 1, 3, 4, 5, 6], 'ties share rank, next rank skips');
select is((select array_agg(username order by rank, user_id) from board_today()),
  array['Alice', 'Bob', 'player_bbbbbb', 'Eve', 'Fay', 'Gus'], 'hidden username masked');
select is((select score from board_today() where username = 'Eve'), 100, 'today score is sum of non-practice attempts');
select is((select count(*)::int from board_today() where user_id in
  ('bbbbbbbb-0000-0000-0000-000000000008', 'bbbbbbbb-0000-0000-0000-000000000009', 'bbbbbbbb-0000-0000-0000-000000000010')), 0,
  'practice-only and anonymous players are not on the board');
select is((select count(*)::int from board_today() where is_me), 1, 'caller row flagged once');
select is((select photo_url from board_today() where username = 'Alice'), null, 'no photo gives null photo_url');
select is((select photo_url from board_today() where username = 'Fay'),
  '/storage/v1/object/public/avatars/bbbbbbbb-0000-0000-0000-000000000006/avatar.jpg?v='
    || extract(epoch from timestamptz '2026-01-01 00:00:00+00')::bigint, 'photo_url is the relative storage path with cache buster');
select is((select photo_url from board_today() where username = 'Gus'), null, 'hidden photo gives null photo_url');
select set_config('app.supabase_url', 'https://abc.supabase.co', true);
select is((select photo_url from board_today() where username = 'Fay'),
  '/storage/v1/object/public/avatars/bbbbbbbb-0000-0000-0000-000000000006/avatar.jpg?v='
    || extract(epoch from timestamptz '2026-01-01 00:00:00+00')::bigint, 'photo_url ignores app.supabase_url (the app prefixes its URL)');
select set_config('app.supabase_url', '', true);

-- streaks on the board
select is((select streak from board_today() where username = 'Alice'), 3, 'streak 3 over three complete days');
select is((select streak from board_today() where username = 'Bob'), 1, 'gap ends streak');
select is((select streak from board_today() where username = 'Eve'), 0, 'incomplete day is not a streak day');
select is((select streak from board_today() where username = 'Gus'), 0, 'single attempt is not a streak day');

-- all-time board
select is((select array_agg(username order by rank) from board_all_time()),
  array['Alice', 'Bob', 'player_bbbbbb', 'Kim', 'Eve', 'Cara', 'Fay', 'Gus'], 'all-time order');
select is((select array_agg(score order by rank) from board_all_time()), array[750, 280, 180, 120, 100, 60, 10, 5], 'all-time totals');
select is((select streak from board_all_time() where username = 'Alice'), 3, 'all-time streak column is current streak');
select is((select streak from board_all_time() where username = 'Kim'), 2, 'streak ending yesterday still counts');
select is((select streak from board_all_time() where username = 'Cara'), 0, 'missed day zeroes current streak');

-- limits
select is((select count(*)::int from board_today(2)), 2, 'caller inside limit gets no extra row');
select is((select count(*)::int from board_today(0)), 1, 'limit below 1 clamps to 1');
select is((select count(*)::int from board_today(-5)), 1, 'negative limit clamps to 1');
select is((select count(*)::int from board_today(null)), 6, 'null limit uses default');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000005');
select is((select count(*)::int from board_today(2)), 3, 'caller outside limit gets own row appended');
select is((select rank from board_today(2) where is_me), 4, 'appended row keeps real rank');
select is((select count(*)::int from board_today(2) where is_me), 1, 'own row appended once');
select is((select count(*)::int from board_today(100)), 6, 'big limit returns all, own row not duplicated');

-- my_stats
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000002');
select results_eq($$select today_score, total, current_streak, best_streak, today_rank, all_time_rank from my_stats()$$,
  $$values (250, 280, 1, 1, 1, 2)$$, 'my_stats for Bob');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000003');
select results_eq($$select today_score, total, current_streak, best_streak, today_rank, all_time_rank from my_stats()$$,
  $$values (0, 60, 0, 2, null::int, 6)$$, 'my_stats keeps best streak, no today rank without a score');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000011');
select results_eq($$select today_score, total, current_streak, best_streak, today_rank, all_time_rank from my_stats()$$,
  $$values (0, 120, 2, 2, null::int, 4)$$, 'my_stats streak through yesterday');

-- blocks
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000001');
select block_player('bbbbbbbb-0000-0000-0000-000000000004');
select is((select count(*)::int from board_today() where user_id = 'bbbbbbbb-0000-0000-0000-000000000004'), 0, 'blocked player missing for blocker');
select is((select count(*)::int from board_all_time() where user_id = 'bbbbbbbb-0000-0000-0000-000000000004'), 0, 'blocked player missing from all-time for blocker');
select is((select count(*)::int from board_today()), 5, 'only the blocked player is removed');
select is((select username from my_blocks()), 'player_bbbbbb', 'my_blocks masks hidden usernames');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*)::int from board_today() where user_id = 'bbbbbbbb-0000-0000-0000-000000000004'), 1, 'blocked player still visible to others');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000001');
select unblock_player('bbbbbbbb-0000-0000-0000-000000000004');
select is((select count(*)::int from board_today() where user_id = 'bbbbbbbb-0000-0000-0000-000000000004'), 1, 'player back after unblock');

-- anonymous_then_linked: Ivy plays anonymously, then links an email and claims a username
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000009', true);
select is((select count(*)::int from board_today()), 6, 'anonymous caller can read the board');
select is((select count(*)::int from board_today() where is_me), 0, 'anonymous caller has no row');
select results_eq($$select today_score, total, current_streak, best_streak, today_rank, all_time_rank from my_stats()$$,
  $$values (300, 420, 2, 2, null::int, null::int)$$, 'anonymous my_stats has numbers but no ranks');
reset role;
update auth.users set is_anonymous = false where id = 'bbbbbbbb-0000-0000-0000-000000000009';
set local role authenticated;
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000009');
select claim_username('Ivy_One');
select is((select count(*)::int from board_today()), 7, 'linked player appears on today board');
select is((select rank from board_today() where username = 'Ivy_One'), 1, 'earlier anonymous attempts count');
select is((select score from board_today() where username = 'Ivy_One'), 300, 'today score kept after linking');
select is((select score from board_all_time() where username = 'Ivy_One'), 420, 'all-time total kept after linking');
select is((select streak from board_all_time() where username = 'Ivy_One'), 2, 'streak kept after linking');
select results_eq($$select today_rank, all_time_rank from my_stats()$$, $$values (1, 2)$$, 'ranks appear after linking');

-- streak edge cases, straight on the helper (users without profiles, so the boards above are unchanged)
reset role;
insert into auth.users (id, email, aud, role) values
  ('bbbbbbbb-0000-0000-0000-000000000012', 'u12@test.local', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000013', 'u13@test.local', 'authenticated', 'authenticated');
-- 12: complete days 3 and 2, a gap yesterday, complete today: best 2 > current 1
select pg_temp.day('12', 3, 10, 10, 10); select pg_temp.day('12', 2, 10, 10, 10); select pg_temp.day('12', 0, 10, 10, 10);
-- 13: complete today; yesterday complete only in practice, which is not a streak day
select pg_temp.day('13', 0, 10, 10, 10); select pg_temp.day('13', 1, 10, 10, 10, 'solved', true);
select results_eq($$select current_streak, best_streak from streaks_for(array['bbbbbbbb-0000-0000-0000-000000000012'::uuid])$$,
  $$values (1, 2)$$, 'best streak can exceed a non-zero current streak');
select results_eq($$select current_streak, best_streak from streaks_for(array['bbbbbbbb-0000-0000-0000-000000000013'::uuid])$$,
  $$values (1, 1)$$, 'a practice-only complete day does not extend the streak');

select * from finish();
rollback;
