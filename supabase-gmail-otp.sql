-- Gmail sign-up with email code. Run after supabase-secure.sql. Safe to run again.
begin;

create unique index if not exists users_username_key_unique on public.users (username_key);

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

-- Username login: the email is returned only when the password is right.
create table if not exists public.login_attempts (username_key text primary key, fails int not null, since timestamptz not null);
alter table public.login_attempts enable row level security;

create or replace function public.gc_login_email(p_username text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_key text := regexp_replace(lower(unaccent(trim(p_username))), '[^a-z0-9]+', '', 'g');
  v_email text;
begin
  delete from login_attempts where since < now() - interval '15 minutes';
  if coalesce((select fails from login_attempts where username_key = v_key), 0) >= 10 then return null; end if;
  declare v_hash text;
  begin
    select a.email, a.encrypted_password into v_email, v_hash
      from users u join auth.users a on a.id = u.id where u.username_key = v_key;
    if v_hash is null or v_hash not like '$2%' or crypt(p_password, v_hash) <> v_hash then v_email := null; end if;
  end;
  if v_email is null then
    insert into login_attempts values (v_key, 1, now())
      on conflict (username_key) do update set fails = login_attempts.fails + 1;
  else
    delete from login_attempts where username_key = v_key;
  end if;
  return v_email;
end $$;
grant execute on function public.gc_login_email(text, text) to anon, authenticated;

commit;
