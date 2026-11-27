-- Nexa Home · Paso 2: identidad, RBAC, consentimientos y auditoría
create type public.app_role as enum ('client', 'assistant', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'client',
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
alter table public.profiles enable row level security;

-- Admin solo con rol admin  Y sesión verificada con MFA (aal2)
create function public.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
    (select auth.jwt() ->> 'user_role') = 'admin'
    and (select auth.jwt() ->> 'aal') = 'aal2', false)
$$;

create policy profiles_select_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- El usuario solo puede editar su nombre: nunca su rol
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Todo usuario nuevo es 'client'; asistentes y admins se promueven desde el servidor
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, phone) values (new.id, new.phone);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Inyecta el rol en el JWT (claim 'user_role')
create function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  claims jsonb;
  r public.app_role;
begin
  select role into r from public.profiles
   where id = (event ->> 'user_id')::uuid and deleted_at is null;
  claims := event -> 'claims';
  claims := jsonb_set(claims, '{user_role}', to_jsonb(coalesce(r, 'client'::public.app_role)));
  return jsonb_set(event, '{claims}', claims);
end $$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select (id, role, deleted_at) on public.profiles to supabase_auth_admin;
create policy profiles_auth_hook on public.profiles for select to supabase_auth_admin using (true);

-- Consentimientos (Ley 29733): explícitos, versionados y revocables
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in
    ('terminos','tratamiento_datos','verificacion_antecedentes','geolocalizacion','marketing')),
  policy_version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  ip_hash text
);
create index on public.consents (user_id, purpose);
alter table public.consents enable row level security;
create policy consents_select on public.consents for select to authenticated
  using ((select auth.uid()) = user_id or public.is_admin());
create policy consents_insert on public.consents for insert to authenticated
  with check ((select auth.uid()) = user_id and revoked_at is null);
create policy consents_revoke on public.consents for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.consents from anon, authenticated;
grant select, insert on public.consents to authenticated;
grant update (revoked_at) on public.consents to authenticated;

-- Distritos de cobertura (lectura pública solo de los activos)
create table public.districts (
  id smallint generated always as identity primary key,
  name text not null unique,
  is_active boolean not null default false
);
alter table public.districts enable row level security;
create policy districts_read on public.districts for select to anon, authenticated using (is_active);
revoke all on public.districts from anon, authenticated;
grant select on public.districts to anon, authenticated;

-- Auditoría: solo la escribe el servidor (service_role) y es inmutable
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text,
  entity_id text,
  ip_hash text,
  at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;
create function public.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'audit_logs es de solo inserción'; end $$;
create trigger audit_no_mutation before update or delete on public.audit_logs
  for each row execute function public.audit_immutable();
