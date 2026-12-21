-- Harden PACA pairing attempts and avoid a SECURITY DEFINER identity-read RPC.
alter table public.paca_pairing_requests
  add column if not exists attempt_count integer not null default 0
  check (attempt_count between 0 and 5);

create or replace function public.get_my_paca_identity()
returns table (public_id text, created_at timestamptz)
language plpgsql
security invoker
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
