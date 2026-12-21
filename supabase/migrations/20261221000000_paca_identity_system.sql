-- PACA Identity System v1.0
-- One permanent PACA identity per existing Supabase Auth user.
-- Pairing secrets are never exposed through the Data API.

create table if not exists public.paca_identities (
  user_id uuid primary key references auth.users(id) on delete cascade,
  public_id text not null unique check (public_id ~ '^PACA-[A-F0-9]{12}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.paca_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  device_label text not null default 'PACA Mobile',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (user_id, device_id)
);

create table if not exists public.paca_pairing_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  device_label text not null default 'PACA Mobile',
  poll_token_hash text not null,
  code_hash text,
  auth_token_hash text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'consumed', 'denied', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  approved_at timestamptz,
  consumed_at timestamptz
);

create index if not exists paca_pairing_requests_user_status_idx
  on public.paca_pairing_requests (user_id, status, created_at desc);
create index if not exists paca_pairing_requests_expiry_idx
  on public.paca_pairing_requests (expires_at)
  where status in ('pending', 'approved');

alter table public.paca_identities enable row level security;
alter table public.paca_devices enable row level security;
alter table public.paca_pairing_requests enable row level security;

drop policy if exists "Users can read their own PACA identity" on public.paca_identities;
create policy "Users can read their own PACA identity"
  on public.paca_identities for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own PACA devices" on public.paca_devices;
create policy "Users can read their own PACA devices"
  on public.paca_devices for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.paca_identities from public, anon, authenticated;
grant select on public.paca_identities to authenticated;
revoke all on public.paca_devices from public, anon, authenticated;
grant select on public.paca_devices to authenticated;
revoke all on public.paca_pairing_requests from public, anon, authenticated;

create or replace function public.paca_create_identity_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  candidate_id text;
begin
  loop
    candidate_id := 'PACA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from public.paca_identities where public_id = candidate_id);
  end loop;
  insert into public.paca_identities (user_id, public_id)
  values (new.id, candidate_id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.paca_create_identity_for_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_paca_identity on auth.users;
create trigger on_auth_user_created_paca_identity
  after insert on auth.users
  for each row execute function public.paca_create_identity_for_auth_user();

insert into public.paca_identities (user_id, public_id)
select u.id, 'PACA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
from auth.users u
left join public.paca_identities i on i.user_id = u.id
where i.user_id is null
on conflict (user_id) do nothing;

create or replace function public.get_my_paca_identity()
returns table (public_id text, created_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  return query
    select i.public_id, i.created_at
    from public.paca_identities i
    where i.user_id = current_user_id;
end;
$$;

revoke all on function public.get_my_paca_identity() from public, anon;
grant execute on function public.get_my_paca_identity() to authenticated;

comment on table public.paca_identities is
  'Permanent PACA identity mapped one-to-one to an existing Supabase Auth user.';
comment on table public.paca_devices is
  'Devices explicitly paired with a permanent PACA identity.';
comment on table public.paca_pairing_requests is
  'Short-lived, one-time Web-to-Mobile pairing and recovery challenges. Secrets are server-only.';
