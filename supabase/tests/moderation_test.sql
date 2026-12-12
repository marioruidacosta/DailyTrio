-- pgTAP tests for moderation: reports, auto-hide at 3 distinct reporters, blocks, replaced profile RPCs.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'target@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'r1@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'r2@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'r3@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'r4@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000006', 'noprofile@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-0000-0000-000000000007', 'anon@test.local', 'authenticated', 'authenticated');

select ok((select relrowsecurity from pg_class where oid = 'public.reports'::regclass), 'rls on reports');
select ok((select relrowsecurity from pg_class where oid = 'public.blocks'::regclass), 'rls on blocks');

create function pg_temp.act_as(uid uuid, anon boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated', 'is_anonymous', anon)::text, true);
$$;

set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001');
select claim_username('Target_One');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002');
select claim_username('Reporter_One');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003');
select claim_username('Reporter_Two');

-- clients cannot read who reported whom
select throws_ok($$select * from reports$$, '42501', null, 'clients cannot read reports');
select throws_ok($$select * from blocks$$, '42501', null, 'clients cannot read blocks table');

-- guards
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000007', true);
select throws_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo')$$, 'P0001', 'not_signed_in', 'anonymous cannot report');
select throws_ok($$select block_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'P0001', 'not_signed_in', 'anonymous cannot block');
select throws_ok($$select unblock_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'P0001', 'not_signed_in', 'anonymous cannot unblock');
select throws_ok($$select * from my_blocks()$$, 'P0001', 'not_signed_in', 'anonymous cannot list blocks');

select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002');
select throws_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000002', 'photo')$$, 'P0001', 'bad_request', 'self-report refused');
select throws_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'bio')$$, 'P0001', 'bad_request', 'unknown kind refused');
select throws_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', null)$$, 'P0001', 'bad_request', 'null kind refused');
select throws_ok($$select report_player(null, 'photo')$$, 'P0001', 'bad_request', 'null target refused');
select throws_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000006', 'photo')$$, 'P0001', 'bad_request', 'target without profile refused');
select throws_ok($$select block_player('aaaaaaaa-0000-0000-0000-000000000002')$$, 'P0001', 'bad_request', 'self-block refused');

-- report counting: same reporter twice counts once
select lives_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo')$$, 'r1 reports photo');
select lives_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo')$$, 'repeat report is idempotent');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003');
select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo');
reset role;
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'photo'), 2, 'two distinct photo reports stored');
select ok(not (select photo_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), '2 reports: photo still visible');

set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004');
select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo');
reset role;
select ok((select photo_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), '3rd distinct reporter hides the photo');
select ok(not (select username_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'photo reports do not hide the username');

set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000005');
select lives_ok($$select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'photo')$$, '4th report is fine (trigger idempotent)');
reset role;
select ok((select photo_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'still hidden after 4th');

-- username reports are counted separately
set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002');
select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'username');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003');
select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'username');
reset role;
select ok(not (select username_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), '2 username reports: name visible');
set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004');
select report_player('aaaaaaaa-0000-0000-0000-000000000001', 'username');
reset role;
select ok((select username_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), '3 distinct username reports hide the name');

-- a real rename clears hidden flag and username reports, keeps photo reports
set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001');
select claim_username('TARGET_ONE');
reset role;
select ok((select username_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'case-only change keeps hidden');
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'username'), 3, 'case-only change keeps username reports');
set local role authenticated;
select claim_username('Target_Two');
reset role;
select ok(not (select username_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'real rename clears hidden');
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'username'), 0, 'real rename deletes username reports');
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'photo'), 4, 'real rename keeps photo reports');

-- a newer photo upload clears hidden flag and photo reports; an older one does not
insert into storage.objects (bucket_id, name, owner, owner_id, created_at, updated_at)
  values ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/avatar.jpg', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', now() - interval '1 hour', now() - interval '1 hour');
update profiles set photo_set_at = now() where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001');
select set_avatar_photo();
reset role;
select ok((select photo_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'old object keeps photo hidden');
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'photo'), 4, 'old object keeps photo reports');
-- age the last call so the object (1 hour old) is newer than photo_set_at
update profiles set photo_set_at = now() - interval '2 hours' where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
select set_avatar_photo();
reset role;
select ok(not (select photo_hidden from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'newer object un-hides photo');
select is((select count(*)::int from reports where target = 'aaaaaaaa-0000-0000-0000-000000000001' and what = 'photo'), 0, 'newer object deletes photo reports');

-- blocks
set local role authenticated;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002');
select throws_ok($$select block_player('aaaaaaaa-0000-0000-0000-000000000006')$$, 'P0001', 'bad_request', 'cannot block a user without a profile');
select lives_ok($$select block_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'r1 blocks target');
select lives_ok($$select block_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'block is idempotent');
select is((select count(*)::int from my_blocks()), 1, 'my_blocks lists one');
select is((select username from my_blocks() where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Target_Two', 'my_blocks shows username');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003');
select is((select count(*)::int from my_blocks()), 0, 'blocks are per blocker');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002');
select lives_ok($$select unblock_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'unblock');
select is((select count(*)::int from my_blocks()), 0, 'unblock removes it');
select lives_ok($$select unblock_player('aaaaaaaa-0000-0000-0000-000000000001')$$, 'unblock again is fine');

-- grants
reset role;
select ok(not has_function_privilege('anon', 'report_player(uuid,text)', 'execute'), 'anon cannot execute report_player');
select ok(has_function_privilege('authenticated', 'report_player(uuid,text)', 'execute'), 'authenticated can execute report_player');
select ok(not has_function_privilege('authenticated', 'reports_auto_hide()', 'execute'), 'trigger function not callable by clients');
select ok(has_function_privilege('authenticated', 'claim_username(text)', 'execute'), 'claim_username still granted');
select ok(not has_function_privilege('anon', 'set_avatar_photo()', 'execute'), 'set_avatar_photo still closed to anon');

-- deleting an account cascades to its profile, reports (both sides) and blocks (both sides)
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000008', 'gone@test.local', 'authenticated', 'authenticated');
insert into profiles (user_id, username, avatar_builtin) values ('aaaaaaaa-0000-0000-0000-000000000008', 'Gone_Soon', 1);
insert into reports (reporter, target, what) values
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000008', 'photo'),
  ('aaaaaaaa-0000-0000-0000-000000000008', 'aaaaaaaa-0000-0000-0000-000000000002', 'username');
insert into blocks (blocker, blocked) values
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000008'),
  ('aaaaaaaa-0000-0000-0000-000000000008', 'aaaaaaaa-0000-0000-0000-000000000003');
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000008';
select is((select count(*)::int from profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000008'), 0, 'profile cascades');
select is((select count(*)::int from reports where 'aaaaaaaa-0000-0000-0000-000000000008' in (reporter, target)), 0, 'reports cascade');
select is((select count(*)::int from blocks where 'aaaaaaaa-0000-0000-0000-000000000008' in (blocker, blocked)), 0, 'blocks cascade');

select * from finish();
rollback;
