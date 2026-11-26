begin;
create or replace function public.claim_first_super_admin(p_user_id uuid, p_allowed_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_confirmed_at timestamptz;
  v_super_admin_role uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(716240119);

  select lower(btrim(u.email)), u.email_confirmed_at
    into v_email, v_confirmed_at
    from auth.users u
   where u.id = p_user_id;

  if v_email is null or v_confirmed_at is null
     or v_email <> lower(btrim(p_allowed_email)) then
    return false;
  end if;

  if exists (
    select 1 from public.profiles p
    join public.roles r on r.id = p.role_id
    where r.name = 'super_admin'
  ) then
    return false;
  end if;

  select r.id into v_super_admin_role from public.roles r where r.name = 'super_admin';
  if v_super_admin_role is null then
    return false;
  end if;

  update public.profiles
     set role_id = v_super_admin_role, updated_at = pg_catalog.now()
   where id = p_user_id;

  if not found then
    return false;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (p_user_id, 'bootstrap_super_admin', 'profile', p_user_id, '{}'::jsonb);

  return true;
end;
$$;
revoke all on function public.claim_first_super_admin(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_first_super_admin(uuid, text) to service_role;
commit;
