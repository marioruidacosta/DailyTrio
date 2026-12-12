-- Moderation: reports, blocks, auto-hide after 3 distinct reporters.
--
-- Owner review (until the admin page exists), in the Supabase dashboard SQL editor:
--   1. See who is flagged:  select user_id, username, photo_hidden, username_hidden from profiles
--                           where photo_hidden or username_hidden;
--   2. Report is wrong:     update profiles set photo_hidden = false (or username_hidden = false) where user_id = '<id>';
--                           delete from reports where target = '<id>' and what = 'photo' (or 'username');
--   3. Report is right:     first delete the photo (Storage > avatars > folder <id>; the bucket is public, so the file
--                           would stay reachable by its URL), then the account (Authentication > Users > delete);
--                           profile, reports and blocks cascade.
-- A user who renames (or uploads a newer photo) clears their own flag and those reports automatically.

create table reports (
  reporter uuid references auth.users on delete cascade,
  target uuid references auth.users on delete cascade,
  what text check (what in ('photo', 'username')),
  created_at timestamptz default now(),
  primary key (reporter, target, what)
);
create index reports_target_idx on reports (target, what);

create table blocks (
  blocker uuid references auth.users on delete cascade,
  blocked uuid references auth.users on delete cascade,
  created_at timestamptz default now(),
  primary key (blocker, blocked)
);
create index blocks_blocked_idx on blocks (blocked);

alter table reports enable row level security;
alter table blocks enable row level security;
-- No policies: clients use the RPCs only and can never read who reported whom.
revoke all on reports, blocks from anon, authenticated;

-- Auto-hide: 3 distinct reporters for (target, what). Primary key already makes reporters distinct per kind.
create function reports_auto_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(distinct reporter) from reports where target = new.target and what = new.what) >= 3 then
    if new.what = 'photo' then
      update profiles set photo_hidden = true where user_id = new.target and not photo_hidden;
    else
      update profiles set username_hidden = true where user_id = new.target and not username_hidden;
    end if;
  end if;
  return null;
end;
$$;
create trigger reports_auto_hide_trg after insert on reports
  for each row execute function reports_auto_hide();

create function report_player(p_target uuid, p_what text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := require_real_user();
begin
  if p_target is null or p_target = uid or p_what is null or p_what not in ('photo', 'username')
     or not exists (select 1 from profiles where user_id = p_target) then
    raise exception 'bad_request';
  end if;
  insert into reports (reporter, target, what) values (uid, p_target, p_what)
  on conflict do nothing;
end;
$$;

create function block_player(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := require_real_user();
begin
  if p_target is null or p_target = uid or not exists (select 1 from profiles where user_id = p_target) then
    raise exception 'bad_request';
  end if;
  insert into blocks (blocker, blocked) values (uid, p_target) on conflict do nothing;
end;
$$;

create function unblock_player(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := require_real_user();
begin
  delete from blocks where blocker = uid and blocked = p_target;
end;
$$;

create function my_blocks() returns table (user_id uuid, username text)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := require_real_user();
begin
  return query
    select b.blocked, p.username from blocks b join profiles p on p.user_id = b.blocked
    where b.blocker = uid order by b.created_at;
end;
$$;

-- Replace the profile RPCs so a fix also clears the matching reports (bodies copied from 2026121302, deletes added).
create or replace function claim_username(p_username text) returns profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  old_name text;
  r profiles;
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'invalid_username';
  end if;
  if exists (select 1 from blocked_words where length(word) >= 3 and strpos(lower(p_username), word) > 0) then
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

create or replace function set_avatar_photo() returns profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  obj_ts timestamptz;
  old_set timestamptz;
  r profiles;
begin
  select coalesce(updated_at, created_at) into obj_ts from storage.objects
  where bucket_id = 'avatars' and name = uid::text || '/avatar.jpg';
  if not found then raise exception 'no_photo'; end if;
  select photo_set_at into old_set from profiles where user_id = uid;
  -- a hidden photo is un-hidden only by an upload newer than the last time this was called
  update profiles set photo_path = uid::text || '/avatar.jpg',
    photo_hidden = case when photo_set_at is null or obj_ts > photo_set_at then false else photo_hidden end,
    photo_set_at = now()
  where user_id = uid returning * into r;
  if not found then raise exception 'no_profile'; end if;
  if old_set is null or obj_ts > old_set then
    delete from reports where target = uid and what = 'photo';
  end if;
  return r;
end;
$$;

revoke execute on function reports_auto_hide(), report_player(uuid, text), block_player(uuid), unblock_player(uuid), my_blocks()
  from public, anon, authenticated;
grant execute on function report_player(uuid, text), block_player(uuid), unblock_player(uuid), my_blocks() to authenticated;
revoke execute on function claim_username(text), set_avatar_photo() from public, anon;
grant execute on function claim_username(text), set_avatar_photo() to authenticated;
