create extension if not exists "pgcrypto";
create extension if not exists unaccent;

create table if not exists public.users (
    id uuid primary key default gen_random_uuid(),
    username text not null unique,
    password text not null,
    color text not null,
    created_at timestamptz not null default now()
);

alter table public.users
    add column if not exists avatar_url text;

alter table public.users
    add column if not exists cover_url text;

alter table public.users
    add column if not exists username_key text;

alter table public.users
    add column if not exists bio text;

alter table public.users
    add column if not exists is_admin boolean not null default false;

alter table public.users
    add column if not exists muted_until timestamptz;

alter table public.users
    add column if not exists warnings_count integer not null default 0;

alter table public.users
    add column if not exists global_chat_banned boolean not null default false;

alter table public.users
    drop constraint if exists users_username_length_check,
    drop constraint if exists users_username_format_check,
    drop constraint if exists users_bio_length_check,
    drop constraint if exists users_warnings_count_check;

alter table public.users
    add constraint users_username_length_check check (char_length(trim(username)) between 3 and 32),
    add constraint users_username_format_check check (username ~ '^[A-Za-z0-9_ ]{3,32}$'),
    add constraint users_bio_length_check check (bio is null or char_length(bio) <= 160),
    add constraint users_warnings_count_check check (warnings_count >= 0);

update public.users
set username_key = regexp_replace(lower(unaccent(trim(username))), '[^a-z0-9]+', '', 'g')
where username_key is distinct from regexp_replace(lower(unaccent(trim(username))), '[^a-z0-9]+', '', 'g');

create unique index if not exists users_username_key_unique
on public.users (username_key);

create table if not exists public.rooms (
    id text primary key,
    name text not null,
    type text not null default 'group',
    created_at timestamptz not null default now()
);

alter table public.rooms
    add column if not exists avatar_url text;

alter table public.rooms
    add column if not exists name_key text;

alter table public.rooms
    add column if not exists is_hidden boolean not null default false;

alter table public.rooms
    add column if not exists is_admin_only boolean not null default false;

alter table public.rooms
    add column if not exists expires_at timestamptz;

alter table public.rooms
    add column if not exists invite_code text;

alter table public.rooms
    add column if not exists invite_expires_at timestamptz;

alter table public.rooms
    add column if not exists invite_max_joins integer;

alter table public.rooms
    add column if not exists invite_join_count integer not null default 0;

alter table public.rooms
    drop constraint if exists rooms_invite_max_joins_check,
    drop constraint if exists rooms_invite_join_count_check;

alter table public.rooms
    add constraint rooms_invite_max_joins_check check (invite_max_joins is null or invite_max_joins > 0),
    add constraint rooms_invite_join_count_check check (invite_join_count >= 0);

alter table public.rooms
    drop constraint if exists rooms_name_length_check,
    drop constraint if exists rooms_name_format_check;

alter table public.rooms
    add constraint rooms_name_length_check check (char_length(trim(name)) between 3 and 32),
    add constraint rooms_name_format_check check (name ~ '^[A-Za-z0-9_ ]{3,32}$');

update public.rooms
set name_key = regexp_replace(lower(unaccent(trim(name))), '[^a-z0-9]+', '', 'g')
where name_key is distinct from regexp_replace(lower(unaccent(trim(name))), '[^a-z0-9]+', '', 'g');

create unique index if not exists rooms_name_key_unique
on public.rooms (name_key);

create unique index if not exists rooms_invite_code_unique
on public.rooms (invite_code)
where invite_code is not null;

create or replace function public.gc_normalize_chat_keys()
returns trigger
language plpgsql
as $$
begin
    if tg_table_name = 'users' then
        new.username_key := regexp_replace(lower(unaccent(trim(new.username))), '[^a-z0-9]+', '', 'g');
    elsif tg_table_name = 'rooms' then
        new.name_key := regexp_replace(lower(unaccent(trim(new.name))), '[^a-z0-9]+', '', 'g');
    end if;
    return new;
end;
$$;

drop trigger if exists gc_users_normalize_keys on public.users;
create trigger gc_users_normalize_keys
before insert or update on public.users
for each row
execute function public.gc_normalize_chat_keys();

drop trigger if exists gc_rooms_normalize_keys on public.rooms;
create trigger gc_rooms_normalize_keys
before insert or update on public.rooms
for each row
execute function public.gc_normalize_chat_keys();

create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    room_id text not null references public.rooms(id) on delete cascade,
    text text,
    file_url text,
    sender_id uuid,
    sender_name text not null,
    sender_color text not null,
    sender_avatar_url text,
    reply_to_message_id uuid,
    reply_to_user_id uuid,
    reply_to_sender_name text,
    reply_to_text text,
    type text not null default 'text',
    created_at timestamptz not null default now(),
    constraint messages_payload_check check (
        (type = 'text' and text is not null) or
        (type in ('image', 'video') and file_url is not null)
    )
);

alter table public.messages
    add column if not exists sender_avatar_url text,
    add column if not exists reply_to_message_id uuid,
    add column if not exists reply_to_user_id uuid,
    add column if not exists reply_to_sender_name text,
    add column if not exists reply_to_text text;

alter table public.messages
    drop constraint if exists messages_text_length_check,
    drop constraint if exists messages_reply_text_length_check;

alter table public.messages
    add constraint messages_text_length_check check (text is null or char_length(text) <= 500),
    add constraint messages_reply_text_length_check check (reply_to_text is null or char_length(reply_to_text) <= 120);

create table if not exists public.room_members (
    room_id text not null references public.rooms(id) on delete cascade,
    user_id uuid not null references public.users(id) on delete cascade,
    role text not null default 'member',
    created_at timestamptz not null default now(),
    primary key (room_id, user_id),
    constraint room_members_role_check check (role in ('owner', 'deputy', 'member'))
);

create table if not exists public.reports (
    id uuid primary key default gen_random_uuid(),
    room_id text references public.rooms(id) on delete set null,
    message_id uuid references public.messages(id) on delete set null,
    reporter_user_id uuid references public.users(id) on delete set null,
    reported_user_id uuid references public.users(id) on delete set null,
    reason text not null,
    details text,
    message_snapshot text,
    status text not null default 'open',
    created_at timestamptz not null default now(),
    constraint reports_status_check check (status in ('open', 'reviewed', 'closed'))
);

create table if not exists public.user_notices (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    title text not null,
    body text not null,
    type text not null default 'info',
    created_at timestamptz not null default now()
);

alter table public.user_notices
    add column if not exists type text not null default 'info';

alter table public.user_notices
    drop constraint if exists user_notices_type_check;

alter table public.user_notices
    add constraint user_notices_type_check check (type in ('info', 'warning', 'mute', 'ban', 'update'));

create table if not exists public.app_store_items (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    category text not null default 'app',
    description text,
    launch_url text not null,
    author_name text not null default 'anonymous',
    is_public boolean not null default true,
    created_at timestamptz not null default now(),
    constraint app_store_items_category_check check (category in ('app', 'game')),
    constraint app_store_items_title_length_check check (char_length(trim(title)) between 2 and 60),
    constraint app_store_items_url_check check (launch_url ~* '^https?://')
);

create unique index if not exists reports_reporter_message_unique
on public.reports (reporter_user_id, message_id)
where message_id is not null;

insert into public.rooms (id, name, type)
values ('global', 'Zashi Messaging', 'global')
on conflict (id) do nothing;

insert into public.rooms (id, name, name_key, type)
values (
    'system-inbox',
    'System Inbox',
    regexp_replace(lower(unaccent(trim('System Inbox'))), '[^a-z0-9]+', '', 'g'),
    'system'
)
on conflict (id) do update
set
    name = excluded.name,
    name_key = excluded.name_key,
    type = excluded.type;

insert into public.rooms (id, name, name_key, type, is_hidden, is_admin_only, expires_at)
values (
    'admin-test-room',
    'Admin Test Room',
    regexp_replace(lower(unaccent(trim('Admin Test Room'))), '[^a-z0-9]+', '', 'g'),
    'group',
    true,
    true,
    now() + interval '1 day'
)
on conflict (id) do update
set
    name = excluded.name,
    name_key = excluded.name_key,
    type = excluded.type,
    is_hidden = excluded.is_hidden,
    is_admin_only = excluded.is_admin_only,
    expires_at = excluded.expires_at;

-- Policies live in supabase-secure.sql (run it after this file).

insert into storage.buckets (id, name, public)
values ('chat-files', 'chat-files', true)
on conflict (id) do update
set public = excluded.public;

do $$
begin
    begin
        alter publication supabase_realtime add table public.rooms;
    exception
        when duplicate_object then null;
    end;

    begin
        alter publication supabase_realtime add table public.messages;
    exception
        when duplicate_object then null;
    end;
end $$;

-- Public / private groups. Existing groups start as private.
alter table public.rooms
    add column if not exists is_public boolean not null default false;
