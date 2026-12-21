-- Increase public identity entropy before the ID is surfaced in the product.
alter table public.paca_identities
  drop constraint if exists paca_identities_public_id_check;
update public.paca_identities
set public_id = 'PACA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
alter table public.paca_identities
  add constraint paca_identities_public_id_check
  check (public_id ~ '^PACA-[A-F0-9]{16}$');
create or replace function public.paca_create_identity_for_auth_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare candidate_id text;
begin
  loop
    candidate_id := 'PACA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
    exit when not exists (select 1 from public.paca_identities where public_id = candidate_id);
  end loop;
  insert into public.paca_identities (user_id, public_id) values (new.id, candidate_id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.paca_create_identity_for_auth_user() from public, anon, authenticated;
