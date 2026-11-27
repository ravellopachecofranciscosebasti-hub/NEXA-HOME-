-- Nexa Home · Paso 2B: solicitudes de asistentes y distritos con slug

-- 1) Solicitudes de asistentes: quien elige "Asistente" sigue siendo 'client'
--    hasta que un administrador apruebe la solicitud.
create table public.assistant_applications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
alter table public.assistant_applications enable row level security;
create policy aa_select on public.assistant_applications for select to authenticated
  using ((select auth.uid()) = user_id or public.is_admin());
create policy aa_insert on public.assistant_applications for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'pending');
revoke all on public.assistant_applications from anon, authenticated;
grant select on public.assistant_applications to authenticated;
grant insert (user_id) on public.assistant_applications to authenticated;

-- 2) Distritos: columna slug (se usa en la URL de búsqueda) y datos iniciales
alter table public.districts add column slug text;
update public.districts
   set slug = lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))
 where slug is null;

insert into public.districts (name, slug, is_active) values
  ('Miraflores', 'miraflores', true),
  ('San Isidro', 'san-isidro', true),
  ('Santiago de Surco', 'surco', true),
  ('San Borja', 'san-borja', true),
  ('La Molina', 'la-molina', true),
  ('Magdalena del Mar', 'magdalena-del-mar', true),
  ('Jesús María', 'jesus-maria', true)
on conflict (name) do update set slug = excluded.slug, is_active = true;

alter table public.districts alter column slug set not null;
create unique index districts_slug_key on public.districts (slug);
