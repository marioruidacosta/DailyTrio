-- pgTAP tests for 2026121305 (service_role grants) and 2026121306 (hardening): table privileges for
-- the service role, the token/substring username blocklist, search_path on security definer
-- functions, profiles.created_at not null.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- service_role reaches what the generator, loaders and Edge Functions use (R10)
select ok(has_table_privilege('service_role', 'public.puzzles', 'select'), 'service_role selects puzzles');
select ok(has_table_privilege('service_role', 'public.puzzles', 'insert'), 'service_role inserts puzzles');
select ok(has_table_privilege('service_role', 'public.attempts', 'insert'), 'service_role inserts attempts');
select ok(has_table_privilege('service_role', 'public.attempts', 'update'), 'service_role updates attempts');
select ok(has_table_privilege('service_role', 'public.bridge_words', 'select'), 'service_role selects bridge_words');
select ok(has_table_privilege('service_role', 'public.bridge_words', 'insert'), 'service_role inserts bridge_words');
select ok(has_table_privilege('service_role', 'public.bridge_links', 'select'), 'service_role selects bridge_links');
select ok(has_table_privilege('service_role', 'public.bridge_links', 'insert'), 'service_role inserts bridge_links');
select ok(has_table_privilege('service_role', 'public.blocked_words', 'insert'), 'service_role inserts blocked_words');
select ok(has_table_privilege('service_role', 'public.blocked_substrings', 'insert'), 'service_role inserts blocked_substrings');
select ok(has_table_privilege('service_role', 'public.profiles', 'select'), 'service_role selects profiles');
select ok(not has_table_privilege('authenticated', 'public.blocked_substrings', 'select'), 'clients cannot read blocked_substrings');
select ok(not has_table_privilege('anon', 'public.blocked_substrings', 'select'), 'anon cannot read blocked_substrings');
select ok((select relrowsecurity from pg_class where oid = 'public.blocked_substrings'::regclass), 'rls on blocked_substrings');
select ok(not has_function_privilege('authenticated', 'username_blocked(text)', 'execute'), 'helper username_blocked is not callable');

-- every security definer function pins search_path = public, pg_temp (M9)
create temp table definer_fns (name text);
insert into definer_fns values ('require_real_user'), ('claim_username'), ('set_avatar_builtin'), ('set_avatar_photo'),
  ('my_profile'), ('reports_auto_hide'), ('report_player'), ('block_player'), ('unblock_player'), ('my_blocks'),
  ('streaks_for'), ('board_rows'), ('board_today'), ('board_all_time'), ('my_stats');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and p.proname in (select name from definer_fns)),
  15, 'the 15 app functions are security definer');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and p.proname in (select name from definer_fns)
     and not ('search_path=public, pg_temp' = any (coalesce(p.proconfig, '{}')))),
  null::text[], 'each of them sets search_path = public, pg_temp');

select is((select attnotnull from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'created_at'),
  true, 'profiles.created_at is not null');

-- username blocklist (M2): whole tokens for blocked_words, anywhere for blocked_substrings
insert into auth.users (id, email, aud, role) values
  ('cccccccc-0000-0000-0000-000000000001', 'tok@test.local', 'authenticated', 'authenticated');
insert into blocked_words (word) values ('tit'), ('ass'), ('sex'), ('anal'), ('coon'), ('xx');
insert into blocked_substrings (word) values ('fuck'), ('nazi');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated', 'is_anonymous', false)::text, true);
$$;

set local role authenticated;
select pg_temp.act_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select claim_username('Titan')$$, 'Titan is accepted');
select lives_ok($$select claim_username('Glass')$$, 'Glass is accepted');
select lives_ok($$select claim_username('Essex')$$, 'Essex is accepted');
select lives_ok($$select claim_username('Raccoon_7')$$, 'Raccoon_7 is accepted');
select lives_ok($$select claim_username('Canal')$$, 'Canal is accepted');
select lives_ok($$select claim_username('Title_Bass_Class')$$, 'Title_Bass_Class is accepted');
select lives_ok($$select claim_username('xx_player')$$, 'blocked entries shorter than 3 are ignored');
select throws_ok($$select claim_username('big_ass')$$, 'P0001', 'username_blocked', 'blocked word as a token');
select throws_ok($$select claim_username('SEX')$$, 'P0001', 'username_blocked', 'blocked word ignoring case');
select throws_ok($$select claim_username('tit99')$$, 'P0001', 'username_blocked', 'digits split tokens');
select throws_ok($$select claim_username('MotherFucker')$$, 'P0001', 'username_blocked', 'strong word inside a name');
select throws_ok($$select claim_username('xNAZIx')$$, 'P0001', 'username_blocked', 'strong word inside, ignoring case');
select is((select username from my_profile()), 'xx_player', 'refused names change nothing');

select * from finish();
rollback;
