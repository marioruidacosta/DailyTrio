-- pgTAP tests for the core schema: puzzles and bridge tables are closed to clients, attempts are readable by their owner only.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'ana@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@test.local', 'authenticated', 'authenticated');
insert into puzzles (date, kind, difficulty, public, secret) values
  ('2030-01-01', 'secret_rule', 1, '{"p":1}', '{"answer":"hidden"}');
insert into attempts (user_id, date, kind, practice) values
  ('11111111-1111-1111-1111-111111111111', '2030-01-01', 'secret_rule', false),
  ('22222222-2222-2222-2222-222222222222', '2030-01-01', 'secret_rule', false);
insert into bridge_words (word) values ('wave'), ('ocean');

select ok((select relrowsecurity from pg_class where oid = 'public.puzzles'::regclass), 'rls on puzzles');
select ok((select relrowsecurity from pg_class where oid = 'public.attempts'::regclass), 'rls on attempts');
select ok((select relrowsecurity from pg_class where oid = 'public.bridge_words'::regclass), 'rls on bridge_words');
select ok((select relrowsecurity from pg_class where oid = 'public.bridge_links'::regclass), 'rls on bridge_links');

select throws_ok($$insert into bridge_links (a, b) values ('wave', 'ocean')$$, '23514', null, 'check (a < b) rejects wave,ocean');
select lives_ok($$insert into bridge_links (a, b) values ('ocean', 'wave')$$, 'check (a < b) accepts ocean,wave');
select throws_ok($$insert into attempts (user_id, date, kind, practice) values ('11111111-1111-1111-1111-111111111111', '2030-01-01', 'secret_rule', true)$$,
  '23505', null, 'one attempt per user, date and kind');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select throws_ok($$select secret from puzzles$$, '42501', null, 'client cannot read puzzles (rows exist)');
select throws_ok($$select * from bridge_words$$, '42501', null, 'client cannot read bridge_words (rows exist)');
select throws_ok($$select * from bridge_links$$, '42501', null, 'client cannot read bridge_links (rows exist)');
select is((select count(*) from attempts), 1::bigint, 'ana sees one attempt');
select is((select count(*) from attempts where user_id = '22222222-2222-2222-2222-222222222222'), 0::bigint, 'ana cannot see bruno''s attempt');

select throws_ok($$insert into attempts (user_id, date, kind, practice) values ('11111111-1111-1111-1111-111111111111', '2030-01-01', 'glyph', true)$$,
  '42501', null, 'client insert into attempts is refused');
select throws_ok($$update attempts set score = 100$$, '42501', null, 'client update of attempts is refused');
select throws_ok($$delete from attempts$$, '42501', null, 'client delete from attempts is refused');
select throws_ok($$insert into puzzles (date, kind, difficulty, public, secret) values ('2030-01-02', 'glyph', 1, '{}', '{}')$$,
  '42501', null, 'client insert into puzzles is refused');
select throws_ok($$insert into bridge_words (word) values ('x')$$, '42501', null, 'client insert into bridge_words is refused');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from attempts), 1::bigint, 'bruno sees one attempt');
select is((select user_id from attempts), '22222222-2222-2222-2222-222222222222'::uuid, 'and it is his own');

reset role;
set local role anon;
select throws_ok($$select secret from puzzles$$, '42501', null, 'anon cannot read puzzles (rows exist)');
select throws_ok($$select * from attempts$$, '42501', null, 'anon cannot read attempts');
select throws_ok($$select * from bridge_words$$, '42501', null, 'anon cannot read bridge_words');
select throws_ok($$select * from bridge_links$$, '42501', null, 'anon cannot read bridge_links');
select throws_ok($$insert into bridge_words (word) values ('x')$$, '42501', null, 'anon cannot insert into bridge_words');

select * from finish();
rollback;
