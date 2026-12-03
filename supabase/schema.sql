create extension if not exists pgcrypto with schema extensions;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  data jsonb not null,
  share_token_hash text unique,
  updated_at timestamptz not null default now(),
  constraint households_share_token_hash_format
    check (share_token_hash is null or share_token_hash ~ '^[0-9a-f]{64}$')
);

alter table public.households enable row level security;

revoke all on table public.households from anon, authenticated;
grant select, insert, update on table public.households to authenticated;

drop policy if exists "Owners can read their household" on public.households;
create policy "Owners can read their household"
  on public.households for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can create their household" on public.households;
create policy "Owners can create their household"
  on public.households for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Owners can update their household" on public.households;
create policy "Owners can update their household"
  on public.households for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create or replace function public.read_shared_household(p_token text)
returns jsonb
language sql
security definer
set search_path = pg_catalog, public, extensions
as $$
  select h.data
  from public.households as h
  where h.share_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  limit 1;
$$;

revoke all on function public.read_shared_household(text) from public;
grant execute on function public.read_shared_household(text) to anon, authenticated;
