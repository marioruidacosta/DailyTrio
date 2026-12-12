-- pgTAP tests for profiles: usernames, avatars, closed table access, avatars bucket policies.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'ana@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@test.local', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'cara@test.local', 'authenticated', 'authenticated');
insert into blocked_words (word) values ('badword'), ('ab'), ('two words');

select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'rls on profiles');
select ok((select relrowsecurity from pg_class where oid = 'public.blocked_words'::regclass), 'rls on blocked_words');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 204800::bigint, 'avatars bucket limit 200 KB');
select is((select allowed_mime_types from storage.buckets where id = 'avatars'), array['image/jpeg'], 'avatars bucket takes JPEG only');
select ok((select public from storage.buckets where id = 'avatars'), 'avatars bucket is public');

create function pg_temp.act_as(uid uuid, anon boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated', 'is_anonymous', anon)::text, true);
$$;

set local role authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select is((select username from claim_username('Owl_Brain')), 'Owl_Brain', 'ana claims a valid name');
select ok((select avatar_builtin between 1 and 24 from my_profile()), 'avatar starts in 1..24');
select is((select username from my_profile()), 'Owl_Brain', 'my_profile returns her row');
select is((select username from claim_username('Owl_Brain2')), 'Owl_Brain2', 'ana renames');

select throws_ok($$select claim_username('ab')$$, 'P0001', 'invalid_username', 'too short');
select throws_ok($$select claim_username('has space')$$, 'P0001', 'invalid_username', 'space is invalid');
select throws_ok($$select claim_username('123456789012345678901')$$, 'P0001', 'invalid_username', '21 chars is invalid');
select throws_ok($$select claim_username(null)$$, 'P0001', 'invalid_username', 'null is invalid');
select throws_ok($$select claim_username('xx_BadWord_1')$$, 'P0001', 'username_blocked', 'blocked word as a name token, ignoring case');
select lives_ok($$select claim_username('xxBadWordxx')$$, 'blocked words match whole tokens only (2026121306)');
select lives_ok($$select claim_username('abc_ab')$$, 'short blocked entries (<3) are ignored');
select lives_ok($$select claim_username('Owl_Brain')$$, 'ana can go back to her old name');

select throws_ok($$select set_avatar_photo()$$, 'P0001', 'no_photo', 'photo needs an uploaded object');

-- auto-hidden name: same-name and case-only re-claims keep it hidden, a real rename clears it
reset role;
update profiles set username_hidden = true where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select claim_username('Owl_Brain');
select ok((select username_hidden from my_profile()), 'same-name re-claim keeps the name hidden');
select claim_username('OWL_BRAIN');
select ok((select username_hidden from my_profile()), 'case-only re-claim keeps the name hidden');
select claim_username('Owl_Brain3');
select ok(not (select username_hidden from my_profile()), 'real rename clears hidden');
select claim_username('Owl_Brain');

select is((select photo_path from set_avatar_builtin(7)), null, 'builtin clears photo path');
select is((select avatar_builtin from my_profile()), 7, 'builtin avatar set');
select throws_ok($$select set_avatar_builtin(25)$$, 'P0001', 'invalid_avatar', 'avatar 25 refused');
select throws_ok($$select set_avatar_builtin(0)$$, 'P0001', 'invalid_avatar', 'avatar 0 refused');

-- avatars bucket: own path only
select lives_ok($$insert into storage.objects (bucket_id, name, owner, owner_id)
  values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.jpg', '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111')$$,
  'ana uploads her own avatar path');

select is((select photo_path from set_avatar_photo()), '11111111-1111-1111-1111-111111111111/avatar.jpg', 'photo path set');
reset role;
update profiles set photo_hidden = true where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select set_avatar_photo();
select ok((select photo_hidden from my_profile()), 'hidden photo stays hidden on re-call with the same object');
reset role;
-- storage has an updated_at trigger, so age the last call instead: the object is now newer than photo_set_at
update profiles set photo_set_at = now() - interval '1 hour' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select set_avatar_photo();
select ok(not (select photo_hidden from my_profile()), 'a newer object un-hides the photo');
select throws_ok($$insert into storage.objects (bucket_id, name)
  values ('avatars', '22222222-2222-2222-2222-222222222222/avatar.jpg')$$, '42501', null, 'ana cannot write bruno''s path');
select throws_ok($$insert into storage.objects (bucket_id, name)
  values ('avatars', '11111111-1111-1111-1111-111111111111/other.jpg')$$, '42501', null, 'ana cannot write another file name');
-- another user's object: ana's update and delete leave it unchanged (RLS hides it; any error is fine too)
reset role;
insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
  values ('avatars', '22222222-2222-2222-2222-222222222222/avatar.jpg', '22222222-2222-2222-2222-222222222222',
    '22222222-2222-2222-2222-222222222222', '{"by": "bruno"}');
set local role authenticated;
do $$ begin
  update storage.objects set metadata = '{"by": "ana"}' where name = '22222222-2222-2222-2222-222222222222/avatar.jpg';
exception when others then null;
end $$;
do $$ begin
  delete from storage.objects where name = '22222222-2222-2222-2222-222222222222/avatar.jpg';
exception when others then null;
end $$;
reset role;
select is((select metadata ->> 'by' from storage.objects where name = '22222222-2222-2222-2222-222222222222/avatar.jpg'),
  'bruno', 'ana can neither update nor delete bruno''s object');
set local role authenticated;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$select claim_username('owl_brain')$$, 'P0001', 'username_taken', 'bruno cannot take owl_brain (case-insensitive)');
select throws_ok($$select claim_username('OWL_BRAIN')$$, 'P0001', 'username_taken', 'bruno cannot take OWL_BRAIN');
select lives_ok($$select claim_username('Bruno')$$, 'bruno claims a free name');

-- anonymous user
select pg_temp.act_as('33333333-3333-3333-3333-333333333333', true);
select throws_ok($$select claim_username('Cara')$$, 'P0001', 'not_signed_in', 'anonymous cannot claim');
select throws_ok($$select set_avatar_builtin(3)$$, 'P0001', 'not_signed_in', 'anonymous cannot set avatar');
select throws_ok($$select set_avatar_photo()$$, 'P0001', 'not_signed_in', 'anonymous cannot set photo');
select throws_ok($$select my_profile()$$, 'P0001', 'not_signed_in', 'anonymous my_profile refused');
select throws_ok($$insert into storage.objects (bucket_id, name)
  values ('avatars', '33333333-3333-3333-3333-333333333333/avatar.jpg')$$, '42501', null, 'anonymous cannot upload');

-- signed in but no profile yet
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$select set_avatar_builtin(3)$$, 'P0001', 'no_profile', 'avatar change needs a claimed name');

-- tables closed
select throws_ok($$select * from profiles$$, '42501', null, 'client cannot select profiles directly');
select throws_ok($$select * from blocked_words$$, '42501', null, 'client cannot read blocked_words');
select throws_ok($$update profiles set username = 'x'$$, '42501', null, 'client cannot update profiles');
select throws_ok($$insert into profiles (user_id, username, avatar_builtin) values ('33333333-3333-3333-3333-333333333333', 'Cara', 1)$$, '42501', null, 'client cannot insert profiles');

reset role;
set local role anon;
select throws_ok($$select claim_username('Anon')$$, '42501', null, 'anon role cannot execute claim_username');
select throws_ok($$select * from profiles$$, '42501', null, 'anon cannot read profiles');

select * from finish();
rollback;
