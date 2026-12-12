-- Profiles: unique usernames, built-in or photo avatars, and the public avatars bucket.
-- Clients never read profiles directly; board functions (later migration) and my_profile() expose rows.

create table blocked_words (word text primary key);

create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  username text not null,
  avatar_builtin int not null check (avatar_builtin between 1 and 24),
  photo_path text,
  photo_hidden boolean not null default false,
  username_hidden boolean not null default false,
  photo_set_at timestamptz,
  created_at timestamptz default now()
);
create unique index profiles_username_lower_idx on profiles (lower(username));

alter table profiles enable row level security;
alter table blocked_words enable row level security;
-- No policies: only security definer functions and the service role touch these tables.
-- Supabase grants table privileges to clients by default; take them all back.
revoke all on profiles, blocked_words from anon, authenticated;

-- Shared guard: the caller's id, or 'not_signed_in' for signed-out and anonymous callers.
create function require_real_user() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not_signed_in';
  end if;
  return uid;
end;
$$;

-- Insert (random avatar) or rename. Task 10 replaces this function to also clear the user's username reports.
create function claim_username(p_username text) returns profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  r profiles;
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'invalid_username';
  end if;
  if exists (select 1 from blocked_words where length(word) >= 3 and strpos(lower(p_username), word) > 0) then
    raise exception 'username_blocked';
  end if;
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
  return r;
end;
$$;

create function set_avatar_builtin(p_id int) returns profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  r profiles;
begin
  if p_id is null or p_id not between 1 and 24 then
    raise exception 'invalid_avatar';
  end if;
  update profiles set avatar_builtin = p_id, photo_path = null where user_id = uid returning * into r;
  if not found then raise exception 'no_profile'; end if;
  return r;
end;
$$;

-- The app uploads <uid>/avatar.jpg through Storage first. Task 10 replaces this function to also clear the user's photo reports.
create function set_avatar_photo() returns profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  obj_ts timestamptz;
  r profiles;
begin
  select coalesce(updated_at, created_at) into obj_ts from storage.objects
  where bucket_id = 'avatars' and name = uid::text || '/avatar.jpg';
  if not found then raise exception 'no_photo'; end if;
  -- a hidden photo is un-hidden only by an upload newer than the last time this was called
  update profiles set photo_path = uid::text || '/avatar.jpg',
    photo_hidden = case when photo_set_at is null or obj_ts > photo_set_at then false else photo_hidden end,
    photo_set_at = now()
  where user_id = uid returning * into r;
  if not found then raise exception 'no_profile'; end if;
  return r;
end;
$$;

create function my_profile() returns profiles
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := require_real_user();
  r profiles;
begin
  select * into r from profiles where user_id = uid;
  return r;
end;
$$;

revoke execute on function require_real_user(), claim_username(text), set_avatar_builtin(int), set_avatar_photo(), my_profile()
  from public, anon, authenticated;
grant execute on function claim_username(text), set_avatar_builtin(int), set_avatar_photo(), my_profile() to authenticated;

-- Avatars bucket: public read (by URL), JPEG up to 200 KB, writable only at <uid>/avatar.jpg by signed-in (non-anonymous) users.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, '{image/jpeg}')
on conflict (id) do nothing;

create policy avatars_select_own on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg'
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg'
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg'
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false))
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg'
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg'
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
