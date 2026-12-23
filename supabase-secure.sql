-- Zashi / Hyggshi OS security migration. Run supabase-schema.sql first on a new project.
-- Runs in one transaction and is safe to run again.
begin;
set local search_path = public, extensions;

create extension if not exists pgcrypto with schema extensions;
alter table public.rooms add column if not exists is_public boolean not null default false;
alter table public.rooms add column if not exists created_by uuid default auth.uid();
alter table public.app_store_items add column if not exists created_by uuid default auth.uid();
create extension if not exists unaccent;

-- Older databases may lack columns: add whatever is missing.
alter table public.users
    add column if not exists color text not null default '#0984e3',
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists avatar_url text,
    add column if not exists cover_url text,
    add column if not exists username_key text,
    add column if not exists bio text,
    add column if not exists is_admin boolean not null default false,
    add column if not exists muted_until timestamptz,
    add column if not exists warnings_count integer not null default 0,
    add column if not exists global_chat_banned boolean not null default false;
alter table public.rooms
    add column if not exists type text not null default 'group',
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists avatar_url text,
    add column if not exists name_key text,
    add column if not exists is_hidden boolean not null default false,
    add column if not exists is_admin_only boolean not null default false,
    add column if not exists expires_at timestamptz,
    add column if not exists invite_code text,
    add column if not exists invite_expires_at timestamptz,
    add column if not exists invite_max_joins integer,
    add column if not exists invite_join_count integer not null default 0;
alter table public.messages
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists type text not null default 'text',
    add column if not exists file_url text,
    add column if not exists sender_id uuid,
    add column if not exists sender_avatar_url text,
    add column if not exists reply_to_message_id uuid,
    add column if not exists reply_to_user_id uuid,
    add column if not exists reply_to_sender_name text,
    add column if not exists reply_to_text text;
alter table public.room_members
    add column if not exists role text not null default 'member',
    add column if not exists created_at timestamptz not null default now();
alter table public.reports
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists status text not null default 'open',
    add column if not exists details text,
    add column if not exists message_snapshot text;
alter table public.user_notices
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists type text not null default 'info';
alter table public.app_store_items
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists description text,
    add column if not exists author_name text not null default 'anonymous',
    add column if not exists is_public boolean not null default true;

create or replace function public.gc_normalize_chat_keys() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'users' then
    new.username_key := regexp_replace(lower(unaccent(trim(new.username))), '[^a-z0-9]+', '', 'g');
  else
    new.name_key := regexp_replace(lower(unaccent(trim(new.name))), '[^a-z0-9]+', '', 'g');
  end if;
  return new;
end $$;
drop trigger if exists gc_users_normalize_keys on public.users;
create trigger gc_users_normalize_keys before insert or update on public.users
  for each row execute function public.gc_normalize_chat_keys();
drop trigger if exists gc_rooms_normalize_keys on public.rooms;
create trigger gc_rooms_normalize_keys before insert or update on public.rooms
  for each row execute function public.gc_normalize_chat_keys();
update public.users set username_key = regexp_replace(lower(unaccent(trim(username))), '[^a-z0-9]+', '', 'g')
where username_key is distinct from regexp_replace(lower(unaccent(trim(username))), '[^a-z0-9]+', '', 'g');

-- Stop before the password column is dropped if any account could not be migrated.
do $$
declare bad text;
begin
  select string_agg(username, ', ') into bad from public.users u
  where coalesce(username_key,'') = ''
     or exists (select 1 from public.users o where o.username_key = u.username_key and o.id <> u.id);
  if bad is not null then raise exception 'Rename these duplicate or invalid usernames first: %', bad; end if;
end $$;


-- 1. Move legacy plaintext accounts into Supabase Auth (same ids, bcrypt), then drop the column.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='users' and column_name='password') then
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
    select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
        u.username_key || '@users.zashi.app', crypt(u.password, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', jsonb_build_object('username', u.username),
        u.created_at, now(), '', '', '', ''
    from public.users u
    where coalesce(u.username_key,'') <> '' and not exists (select 1 from auth.users a where a.id = u.id);

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
    select gen_random_uuid(), a.id, a.id::text, 'email',
        jsonb_build_object('sub', a.id::text, 'email', a.email), now(), now()
    from auth.users a join public.users u on u.id = a.id
    where not exists (select 1 from auth.identities i where i.user_id = a.id);

    -- Anyone could have edited these while the table was open.
    update public.users set is_admin = false;
    -- Invite codes were readable by everyone.
    update public.rooms set invite_code = substr(replace(gen_random_uuid()::text,'-',''),1,12),
        invite_join_count = 0 where type = 'group';
    alter table public.users drop column password;
  end if;
end $$;

-- 2. Helpers (security definer so policies do not recurse).
create or replace function public.gc_is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select is_admin from users where id = auth.uid()), false) $$;

create or replace function public.gc_room_role(p_room text) returns text
language sql stable security definer set search_path = public as
$$ select role from room_members where room_id = p_room and user_id = auth.uid() $$;

create or replace function public.gc_is_muted() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select muted_until > now() from users where id = auth.uid()), false) $$;

create or replace function public.gc_can_read_room(p_room text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from rooms r where r.id = p_room and (
     public.gc_is_admin() or (not r.is_admin_only and (
       r.type = 'global' or (r.type = 'group' and (r.is_public or public.gc_room_role(r.id) is not null)))))) $$;

create or replace function public.gc_can_post(p_room text) returns boolean
language sql stable security definer set search_path = public as
$$ select public.gc_can_read_room(p_room) and not public.gc_is_muted()
     and not (p_room = 'global' and coalesce((select global_chat_banned from users where id = auth.uid()), true)) $$;

-- 3. Triggers: the server decides identity, roles and moderation.
create or replace function public.gc_new_auth_user() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_name text := trim(new.raw_user_meta_data->>'username');
  v_key text;
begin
  if v_name is null then return new; end if;
  v_key := regexp_replace(lower(unaccent(v_name)), '[^a-z0-9]+', '', 'g');
  if v_key = '' then raise exception 'invalid username'; end if;
  -- free names held by sign-ups that never entered their code
  delete from users u using auth.users a
    where a.id = u.id and u.username_key = v_key and a.email_confirmed_at is null
      and a.created_at < now() - interval '1 hour';
  insert into users (id, username, color) values (new.id, v_name, '#0984e3') on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists gc_on_auth_user on auth.users;
create trigger gc_on_auth_user after insert on auth.users for each row execute function public.gc_new_auth_user();

create or replace function public.gc_guard_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then return new; end if;  -- SQL editor or server trigger
  if (new.id, new.username, new.is_admin, new.created_at) is distinct from (old.id, old.username, old.is_admin, old.created_at) then
    raise exception 'protected user field';
  end if;
  if not public.gc_is_admin() and (new.muted_until, new.warnings_count, new.global_chat_banned)
       is distinct from (old.muted_until, old.warnings_count, old.global_chat_banned) then
    raise exception 'moderation fields are admin only';
  end if;
  return new;
end $$;
drop trigger if exists gc_users_guard on public.users;
create trigger gc_users_guard before update on public.users for each row execute function public.gc_guard_user();

create or replace function public.gc_guard_room() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.gc_is_admin() or pg_trigger_depth() > 1
     or current_setting('gc.joining', true) = 'on' then return new; end if;
  if (new.id, new.type, new.is_admin_only, new.is_hidden, new.expires_at, new.created_by)
       is distinct from (old.id, old.type, old.is_admin_only, old.is_hidden, old.expires_at, old.created_by) then
    raise exception 'protected room field';
  end if;
  if new.is_public is distinct from old.is_public and public.gc_room_role(old.id) is distinct from 'owner' then
    raise exception 'only the owner can change visibility';
  end if;
  if new.invite_join_count not in (0, old.invite_join_count) then raise exception 'protected room field'; end if;
  return new;
end $$;
drop trigger if exists gc_rooms_guard on public.rooms;
create trigger gc_rooms_guard before update on public.rooms for each row execute function public.gc_guard_room();

create or replace function public.gc_room_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'group' and auth.uid() is not null then
    insert into room_members (room_id, user_id, role) values (new.id, auth.uid(), 'owner') on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists gc_rooms_owner on public.rooms;
create trigger gc_rooms_owner after insert on public.rooms for each row execute function public.gc_room_owner();

create or replace function public.gc_stamp_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  select id, username, color, avatar_url
    into new.sender_id, new.sender_name, new.sender_color, new.sender_avatar_url
    from users where id = auth.uid();
  new.created_at := now();
  return new;
end $$;
drop trigger if exists gc_messages_stamp on public.messages;
create trigger gc_messages_stamp before insert on public.messages for each row execute function public.gc_stamp_message();

create or replace function public.gc_prune_global() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.room_id = 'global' then
    delete from messages where id in (select id from messages where room_id = 'global'
      order by created_at desc offset 100);
  end if;
  return null;
end $$;
drop trigger if exists gc_messages_prune on public.messages;
create trigger gc_messages_prune after insert on public.messages for each row execute function public.gc_prune_global();

create or replace function public.gc_stamp_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  new.reporter_user_id := auth.uid();
  new.status := 'open';
  new.reported_user_id := null;
  if new.message_id is not null then
    select case when sender_id::text ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then sender_id::text::uuid end, room_id
      into new.reported_user_id, new.room_id from messages where id = new.message_id;
    if not exists (select 1 from users where id = new.reported_user_id) then new.reported_user_id := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists gc_reports_stamp on public.reports;
create trigger gc_reports_stamp before insert on public.reports for each row execute function public.gc_stamp_report();

-- Auto moderation counts different reporters, not rows.
create or replace function public.gc_escalate_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.reported_user_id is null or exists (select 1 from reports where reported_user_id = new.reported_user_id
       and reporter_user_id = new.reporter_user_id and id <> new.id) then return null; end if;
  select count(distinct reporter_user_id) into n from reports where reported_user_id = new.reported_user_id;
  if n = 3 then
    update users set warnings_count = warnings_count + 1 where id = new.reported_user_id;
    insert into user_notices (user_id, title, body, type)
      values (new.reported_user_id, 'Warning', 'Three people have reported your messages.', 'warning');
  elsif n = 5 then
    update users set muted_until = now() + interval '24 hours' where id = new.reported_user_id;
    insert into user_notices (user_id, title, body, type)
      values (new.reported_user_id, 'Muted for 24 hours', 'Five people have reported your messages.', 'mute');
  end if;
  return null;
end $$;
drop trigger if exists gc_reports_escalate on public.reports;
create trigger gc_reports_escalate after insert on public.reports for each row execute function public.gc_escalate_report();

-- 4. Invite links are checked on the server.
create or replace function public.gc_join_by_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r rooms; existed boolean;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into r from rooms where type = 'group' and not is_admin_only
     and (lower(invite_code) = lower(p_token) or (is_public and id = p_token)) limit 1 for update;
  if not found then raise exception 'invalid invite'; end if;
  existed := public.gc_room_role(r.id) is not null;
  if not existed then
    if r.invite_expires_at <= now() then raise exception 'invite expired'; end if;
    if r.invite_join_count >= r.invite_max_joins then raise exception 'invite full'; end if;
    insert into room_members (room_id, user_id, role) values (r.id, auth.uid(), 'member');
    perform set_config('gc.joining', 'on', true);
    update rooms set invite_join_count = invite_join_count + 1 where id = r.id returning * into r;
    perform set_config('gc.joining', 'off', true);
  end if;
  return jsonb_build_object('room', to_jsonb(r), 'existed', existed);
end $$;
revoke execute on function public.gc_join_by_invite(text) from public, anon;
grant execute on function public.gc_join_by_invite(text) to authenticated;

-- 5. Input limits (not valid = old rows are left alone).
alter table public.rooms drop constraint if exists rooms_id_format;
alter table public.rooms add constraint rooms_id_format check (id ~ '^[A-Za-z0-9_-]{1,80}$') not valid;
alter table public.users drop constraint if exists users_media_url;
alter table public.users add constraint users_media_url check (
  (avatar_url is null or avatar_url ~ '^https://[^"''<> ]+$') and
  (cover_url is null or cover_url ~ '^https://[^"''<> ]+$')) not valid;
alter table public.users drop constraint if exists users_color_format;
alter table public.users add constraint users_color_format check (color ~ '^#[0-9A-Fa-f]{6}$') not valid;

-- 6. Replace every old policy.
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('users','rooms','messages','room_members','reports','user_notices','app_store_items')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;
alter table public.users enable row level security;
alter table public.rooms enable row level security;
alter table public.messages enable row level security;
alter table public.room_members enable row level security;
alter table public.reports enable row level security;
alter table public.user_notices enable row level security;
alter table public.app_store_items enable row level security;

create policy users_read on public.users for select to authenticated using (true);
create policy users_update on public.users for update to authenticated
  using (id = auth.uid() or public.gc_is_admin()) with check (id = auth.uid() or public.gc_is_admin());

create policy rooms_read on public.rooms for select to authenticated using (
  public.gc_is_admin() or (not is_admin_only and (type in ('global','system') or is_public
  or created_by = auth.uid() or public.gc_room_role(id) is not null)));
create policy rooms_insert on public.rooms for insert to authenticated with check (
  public.gc_is_admin() or (type = 'group' and created_by = auth.uid() and not is_admin_only and not public.gc_is_muted()));
create policy rooms_update on public.rooms for update to authenticated
  using (public.gc_is_admin() or (type = 'group' and public.gc_room_role(id) in ('owner','deputy')))
  with check (public.gc_is_admin() or (type = 'group' and public.gc_room_role(id) in ('owner','deputy')));
create policy rooms_delete on public.rooms for delete to authenticated
  using (public.gc_is_admin() or (type = 'group' and public.gc_room_role(id) = 'owner'));

create policy members_read on public.room_members for select to authenticated
  using (user_id = auth.uid() or public.gc_can_read_room(room_id));
create policy members_insert on public.room_members for insert to authenticated with check (
  public.gc_is_admin() or (user_id = auth.uid() and role = 'member' and exists (
    select 1 from public.rooms r where r.id = room_id and r.type = 'group' and r.is_public and not r.is_admin_only)));
create policy members_update on public.room_members for update to authenticated
  using (public.gc_is_admin() or (public.gc_room_role(room_id) = 'owner' and user_id <> auth.uid()))
  with check (public.gc_is_admin() or (public.gc_room_role(room_id) = 'owner' and role in ('member','deputy')));
create policy members_delete on public.room_members for delete to authenticated using (
  public.gc_is_admin() or user_id = auth.uid()
  or (public.gc_room_role(room_id) = 'owner')
  or (public.gc_room_role(room_id) = 'deputy' and role = 'member'));

create policy messages_read on public.messages for select to authenticated using (public.gc_can_read_room(room_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id::text = auth.uid()::text and public.gc_can_post(room_id));
create policy messages_delete on public.messages for delete to authenticated using (
  sender_id::text = auth.uid()::text or public.gc_is_admin() or public.gc_room_role(room_id) in ('owner','deputy'));

create policy reports_read on public.reports for select to authenticated
  using (reporter_user_id = auth.uid() or public.gc_is_admin());
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_user_id = auth.uid() and public.gc_can_read_room(room_id));
create policy reports_update on public.reports for update to authenticated
  using (public.gc_is_admin()) with check (public.gc_is_admin());

create policy notices_read on public.user_notices for select to authenticated
  using (user_id = auth.uid() or public.gc_is_admin());
create policy notices_insert on public.user_notices for insert to authenticated
  with check (public.gc_is_admin() or (user_id = auth.uid() and type = 'info'));

create policy apps_read on public.app_store_items for select to anon, authenticated using (is_public);
create policy apps_insert on public.app_store_items for insert to authenticated
  with check (created_by = auth.uid() and not public.gc_is_muted());
create policy apps_delete on public.app_store_items for delete to authenticated
  using (created_by = auth.uid() or public.gc_is_admin());

-- 7. Storage. Public URLs keep working; listing, overwriting and deleting others' files does not.
drop policy if exists chat_files_public_read on storage.objects;
drop policy if exists chat_files_public_insert on storage.objects;
drop policy if exists chat_files_public_update on storage.objects;
drop policy if exists chat_files_public_delete on storage.objects;
drop policy if exists chat_files_read on storage.objects;
drop policy if exists chat_files_insert on storage.objects;
drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_read on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and (owner = auth.uid() or public.gc_is_admin()));
create policy chat_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'chat-files' and (
    name like auth.uid()::text || '/%'
    or name like 'avatars/users/' || auth.uid()::text || '-%'
    or name like 'covers/users/' || auth.uid()::text || '-%'
    or name like 'app-store/%'
    or exists (select 1 from public.rooms r where objects.name like 'avatars/rooms/' || r.id || '-%'
               and (public.gc_room_role(r.id) in ('owner','deputy') or public.gc_is_admin()))));
create policy chat_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and (owner = auth.uid() or public.gc_is_admin()));

commit;

-- Make yourself admin (run separately, after checking the account is really yours):
-- update public.users set is_admin = true where username_key = 'yourname';
