-- Public / private groups. Existing groups start as private.
alter table public.rooms
    add column if not exists is_public boolean not null default false;
