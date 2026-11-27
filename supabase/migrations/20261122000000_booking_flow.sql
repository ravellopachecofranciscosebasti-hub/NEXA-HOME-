-- Nexa Home · Paso 3: acceso por correo, catálogo, asistentes de prueba, reservas,
-- OTP, incidentes y favoritos. (Requiere las migraciones 20261120... y 20261121...)

-- 0) Alta con correo: nombre, solicitud de asistente y consentimiento quedan registrados
--    en el mismo momento en que se crea el usuario.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 60);
  v_policy text := left(btrim(coalesce(new.raw_user_meta_data ->> 'policy_version', '')), 20);
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, nullif(v_name, ''), new.phone);

  if v_policy <> '' then
    insert into public.consents (user_id, purpose, policy_version)
    values (new.id, 'terminos', v_policy), (new.id, 'tratamiento_datos', v_policy);
  end if;

  -- Quien pide ser asistente sigue siendo 'client' hasta que un admin apruebe
  if new.raw_user_meta_data ->> 'requested_role' = 'assistant' then
    insert into public.assistant_applications (user_id) values (new.id);
  end if;
  return new;
end $$;

-- 1) Servicios
create table public.services (
  id smallint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  duration_min int not null check (duration_min between 60 and 480),
  tasks text[] not null,
  supplies_note text,
  protection_fee_pct numeric(4,1) not null default 8.0 check (protection_fee_pct between 0 and 30),
  is_active boolean not null default true
);
alter table public.services enable row level security;
create policy services_read on public.services for select to anon, authenticated using (is_active);
revoke all on public.services from anon, authenticated;
grant select on public.services to anon, authenticated;

-- 2) Asistentes (tablas cerradas: solo se leen mediante funciones controladas)
create table public.assistants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  display_name text not null,
  bio text,
  years_experience smallint not null default 0,
  rating_avg numeric(2,1) not null default 0,
  rating_count int not null default 0,
  status text not null default 'pending' check (status in ('pending','active','suspended'))
);
create table public.assistant_districts (
  assistant_id uuid not null references public.assistants(id) on delete cascade,
  district_id smallint not null references public.districts(id),
  primary key (assistant_id, district_id)
);
create table public.assistant_services (
  assistant_id uuid not null references public.assistants(id) on delete cascade,
  service_id smallint not null references public.services(id),
  hourly_rate numeric(8,2) not null check (hourly_rate between 5 and 200),
  primary key (assistant_id, service_id)
);
create table public.assistant_verifications (
  id bigint generated always as identity primary key,
  assistant_id uuid not null references public.assistants(id) on delete cascade,
  type text not null check (type in ('dni','antecedentes_policiales','antecedentes_penales','referencias')),
  status text not null default 'verified' check (status in ('pending','verified','rejected')),
  verified_at timestamptz,
  expires_at timestamptz,
  unique (assistant_id, type)
);
alter table public.assistants enable row level security;
alter table public.assistant_districts enable row level security;
alter table public.assistant_services enable row level security;
alter table public.assistant_verifications enable row level security;
revoke all on public.assistants, public.assistant_districts, public.assistant_services,
  public.assistant_verifications from anon, authenticated;

-- 3) Reservas
create type public.booking_status as enum ('confirmed','in_progress','completed','cancelled');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  assistant_id uuid not null references public.assistants(id),
  service_id smallint not null references public.services(id),
  district_id smallint not null references public.districts(id),
  scheduled_date date not null,
  slot text not null check (slot in ('manana','tarde')),
  duration_min int not null,
  status public.booking_status not null default 'confirmed',
  price_breakdown jsonb not null,
  terms_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  checked_in_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz
);
-- Una asistente no puede tener dos reservas en el mismo día y bloque
create unique index bookings_no_double_booking
  on public.bookings (assistant_id, scheduled_date, slot) where status <> 'cancelled';
create index bookings_client_idx on public.bookings (client_id, created_at desc);

-- Dirección exacta (cifrada por la aplicación). La asistente nunca la lee directamente.
create table public.booking_addresses (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  client_id uuid not null,
  address_enc text not null,
  reference_enc text
);
create table public.booking_otps (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  purpose text not null default 'checkin' check (purpose in ('checkin','checkout')),
  code_enc text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  unique (booking_id, purpose)
);
create table public.payments (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  provider text not null default 'simulado',
  amount_pen numeric(10,2) not null,
  status text not null default 'simulated_paid',
  created_at timestamptz not null default now()
);

-- 4) Calificaciones, favoritos y soporte
create table public.assistant_reviews (
  id uuid primary key default gen_random_uuid(),
  assistant_id uuid not null references public.assistants(id) on delete cascade,
  booking_id uuid unique references public.bookings(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 300),
  author_name text not null,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.favorites (
  client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  assistant_id uuid not null references public.assistants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, assistant_id)
);
create table public.support_tickets (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  raised_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('no_llego','conducta','seguridad','dano_perdida','otro')),
  description text not null check (char_length(description) between 10 and 500),
  urgent boolean not null default false,
  status text not null default 'open' check (status in ('open','in_review','closed')),
  created_at timestamptz not null default now()
);

alter table public.bookings enable row level security;
alter table public.booking_addresses enable row level security;
alter table public.booking_otps enable row level security;
alter table public.payments enable row level security;
alter table public.assistant_reviews enable row level security;
alter table public.favorites enable row level security;
alter table public.support_tickets enable row level security;
revoke all on public.bookings, public.booking_addresses, public.booking_otps, public.payments,
  public.assistant_reviews, public.favorites, public.support_tickets from anon, authenticated;

-- Lecturas: cada cliente ve solo lo suyo. Las escrituras sensibles las hace el servidor (service_role).
create policy bookings_select_own on public.bookings for select to authenticated
  using ((select auth.uid()) = client_id);
create policy addr_select_own on public.booking_addresses for select to authenticated
  using ((select auth.uid()) = client_id);
create policy otp_select_own on public.booking_otps for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.client_id = (select auth.uid())));
create policy pay_select_own on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.client_id = (select auth.uid())));
create policy reviews_select_own on public.assistant_reviews for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.client_id = (select auth.uid())));
create policy fav_select on public.favorites for select to authenticated using ((select auth.uid()) = client_id);
create policy fav_insert on public.favorites for insert to authenticated with check ((select auth.uid()) = client_id);
create policy fav_delete on public.favorites for delete to authenticated using ((select auth.uid()) = client_id);
create policy tickets_select on public.support_tickets for select to authenticated using ((select auth.uid()) = raised_by);
create policy tickets_insert on public.support_tickets for insert to authenticated
  with check ((select auth.uid()) = raised_by
    and exists (select 1 from public.bookings b where b.id = booking_id and b.client_id = (select auth.uid())));

grant select on public.bookings, public.booking_addresses, public.booking_otps, public.payments,
  public.assistant_reviews, public.favorites, public.support_tickets to authenticated;
grant insert (assistant_id) on public.favorites to authenticated;
grant delete on public.favorites to authenticated;
grant insert (booking_id, category, description, urgent) on public.support_tickets to authenticated;

-- 5) Datos de demostración (personas ficticias)
insert into public.services (slug, name, duration_min, tasks, supplies_note, protection_fee_pct) values
 ('limpieza', 'Limpieza', 180,
  array['Pisos: barrido y trapeado','Cocina: superficies, cocina y fregadero','Baños: lavatorio, inodoro y ducha','Dormitorios: tendido de camas y superficies','Sacado de basura'],
  'Insumos básicos de limpieza incluidos', 8.0),
 ('lavado-planchado', 'Lavado y Planchado', 180,
  array['Clasificación de prendas por color y tela','Lavado y secado','Planchado y doblado','Guardado ordenado de prendas'],
  'Detergente y suavizante incluidos', 8.0);

insert into public.assistants (id, display_name, bio, years_experience, rating_avg, rating_count, status) values
 ('a1111111-1111-4111-8111-111111111111', 'Rosa M.', 'Limpieza profunda y orden del hogar. Puntual y cuidadosa con los detalles.', 6, 4.9, 128, 'active'),
 ('a2222222-2222-4222-8222-222222222222', 'Carmen L.', 'Especialista en lavado y planchado de prendas delicadas.', 4, 4.7, 64, 'active'),
 ('a3333333-3333-4333-8333-333333333333', 'Lucía V.', 'Atiende departamentos y casas, con referencias de familias en Lima.', 8, 4.8, 91, 'active');

insert into public.assistant_districts (assistant_id, district_id)
select v.aid, d.id
from (values
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'miraflores'),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'san-isidro'),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'san-borja'),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'surco'),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'la-molina'),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'san-borja'),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'miraflores'),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'jesus-maria'),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'magdalena-del-mar'),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'san-isidro'),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'miraflores')
) as v(aid, slug)
join public.districts d on d.slug = v.slug;

insert into public.assistant_services (assistant_id, service_id, hourly_rate)
select v.aid, s.id, v.rate
from (values
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'limpieza', 18.00),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'lavado-planchado', 16.00),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'limpieza', 20.00),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'lavado-planchado', 19.00),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'limpieza', 22.00)
) as v(aid, slug, rate)
join public.services s on s.slug = v.slug;

-- Fechas relativas a hoy para que los antecedentes aparezcan vigentes (90 días)
insert into public.assistant_verifications (assistant_id, type, verified_at, expires_at)
select v.aid, v.type, now() - make_interval(days => v.ago),
       case when v.type like 'antecedentes%' then now() - make_interval(days => v.ago) + interval '90 days' end
from (values
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'dni', 40),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'antecedentes_policiales', 12),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'antecedentes_penales', 12),
  ('a1111111-1111-4111-8111-111111111111'::uuid, 'referencias', 60),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'dni', 55),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'antecedentes_policiales', 25),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'antecedentes_penales', 25),
  ('a2222222-2222-4222-8222-222222222222'::uuid, 'referencias', 70),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'dni', 30),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'antecedentes_policiales', 8),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'antecedentes_penales', 8),
  ('a3333333-3333-4333-8333-333333333333'::uuid, 'referencias', 45)
) as v(aid, type, ago);

insert into public.assistant_reviews (assistant_id, rating, comment, author_name, is_verified, created_at) values
 ('a1111111-1111-4111-8111-111111111111', 5, 'Dejó la casa impecable y llegó puntual. La recomiendo.', 'Mariana P.', true, now() - interval '9 days'),
 ('a1111111-1111-4111-8111-111111111111', 5, 'Muy ordenada y amable con mis hijos.', 'Jorge T.', true, now() - interval '25 days'),
 ('a2222222-2222-4222-8222-222222222222', 5, 'Mis camisas quedaron perfectas, muy cuidadosa con la ropa delicada.', 'Andrea R.', true, now() - interval '12 days'),
 ('a2222222-2222-4222-8222-222222222222', 4, 'Buen trabajo y buena comunicación.', 'Luis C.', true, now() - interval '33 days'),
 ('a3333333-3333-4333-8333-333333333333', 5, 'Experiencia y confianza. Ya la contraté varias veces.', 'Patricia S.', true, now() - interval '6 days'),
 ('a3333333-3333-4333-8333-333333333333', 5, 'Muy detallista en cocina y baños.', 'Diego M.', true, now() - interval '20 days');

-- 6) Funciones
-- Búsqueda pública: solo muestra asistentes activas con DNI y antecedentes policiales y penales vigentes.
create function public.assistant_cards(p_service text, p_district text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    jsonb_agg(t.card order by (t.card ->> 'rating_avg')::numeric desc, (t.card ->> 'rating_count')::int desc),
    '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', a.id,
      'display_name', a.display_name,
      'bio', a.bio,
      'years_experience', a.years_experience,
      'rating_avg', a.rating_avg,
      'rating_count', a.rating_count,
      'hourly_rate', asv.hourly_rate,
      'verifications', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'type', v.type,
                 'verified_at', v.verified_at,
                 'valid', (v.expires_at is null or v.expires_at > now())) order by v.type)
          from public.assistant_verifications v
         where v.assistant_id = a.id and v.status = 'verified'), '[]'::jsonb),
      'reviews', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'rating', r.rating, 'comment', r.comment,
                 'author', r.author_name, 'created_at', r.created_at) order by r.created_at desc)
          from (select * from public.assistant_reviews rr
                 where rr.assistant_id = a.id and rr.is_verified
                 order by rr.created_at desc limit 3) r), '[]'::jsonb)
    ) as card
    from public.assistants a
    join public.assistant_services asv on asv.assistant_id = a.id
    join public.services s on s.id = asv.service_id and s.slug = p_service and s.is_active
    join public.assistant_districts ad on ad.assistant_id = a.id
    join public.districts d on d.id = ad.district_id and d.slug = p_district and d.is_active
    where a.status = 'active'
      and (select count(*) from public.assistant_verifications v
            where v.assistant_id = a.id and v.status = 'verified'
              and v.type in ('dni','antecedentes_policiales','antecedentes_penales')
              and (v.expires_at is null or v.expires_at > now())) = 3
  ) t
$$;

-- Crea la reserva completa de forma atómica. El precio SIEMPRE se calcula aquí, nunca viene del navegador.
create function public.create_booking(
  p_client_id uuid, p_assistant_id uuid, p_service text, p_district text,
  p_date date, p_slot text, p_address_enc text, p_reference_enc text,
  p_otp_enc text, p_policy jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_today    date := (now() at time zone 'America/Lima')::date;
  v_service  public.services%rowtype;
  v_district public.districts%rowtype;
  v_name     text;
  v_rate     numeric(8,2);
  v_subtotal numeric(10,2);
  v_fee      numeric(10,2);
  v_total    numeric(10,2);
  v_id       uuid;
begin
  if p_date < v_today + 1 or p_date > v_today + 60 then raise exception 'fecha_invalida'; end if;
  if p_slot not in ('manana','tarde') then raise exception 'horario_invalido'; end if;

  select * into v_service from public.services where slug = p_service and is_active;
  if not found then raise exception 'servicio_no_disponible'; end if;
  select * into v_district from public.districts where slug = p_district and is_active;
  if not found then raise exception 'distrito_no_disponible'; end if;

  select a.display_name, asv.hourly_rate into v_name, v_rate
    from public.assistants a
    join public.assistant_services asv on asv.assistant_id = a.id and asv.service_id = v_service.id
    join public.assistant_districts ad on ad.assistant_id = a.id and ad.district_id = v_district.id
   where a.id = p_assistant_id and a.status = 'active'
     and (select count(*) from public.assistant_verifications v
           where v.assistant_id = a.id and v.status = 'verified'
             and v.type in ('dni','antecedentes_policiales','antecedentes_penales')
             and (v.expires_at is null or v.expires_at > now())) = 3;
  if not found then raise exception 'asistente_no_disponible'; end if;

  v_subtotal := round(v_rate * v_service.duration_min / 60.0, 2);
  v_fee      := round(v_subtotal * v_service.protection_fee_pct / 100.0, 2);
  v_total    := v_subtotal + v_fee;

  insert into public.bookings (client_id, assistant_id, service_id, district_id, scheduled_date, slot,
                               duration_min, status, price_breakdown, terms_snapshot)
  values (p_client_id, p_assistant_id, v_service.id, v_district.id, p_date, p_slot,
          v_service.duration_min, 'confirmed',
          jsonb_build_object('hourly_rate', v_rate, 'hours', v_service.duration_min / 60.0,
                             'subtotal', v_subtotal, 'protection_fee_pct', v_service.protection_fee_pct,
                             'protection_fee', v_fee, 'total', v_total, 'currency', 'PEN'),
          jsonb_build_object(
            'service', jsonb_build_object('slug', v_service.slug, 'name', v_service.name,
                                          'tasks', to_jsonb(v_service.tasks), 'supplies_note', v_service.supplies_note),
            'assistant', jsonb_build_object('id', p_assistant_id, 'display_name', v_name),
            'district', jsonb_build_object('slug', v_district.slug, 'name', v_district.name),
            'cancellation_policy', p_policy))
  returning id into v_id;

  insert into public.payments (booking_id, amount_pen) values (v_id, v_total);
  insert into public.booking_addresses (booking_id, client_id, address_enc, reference_enc)
  values (v_id, p_client_id, p_address_enc, p_reference_enc);
  insert into public.booking_otps (booking_id, code_enc, expires_at)
  values (v_id, p_otp_enc, (p_date + 1)::timestamptz);
  insert into public.audit_logs (actor_id, action, entity, entity_id)
  values (p_client_id, 'booking.created', 'booking', v_id::text);

  return v_id;
end $$;

-- Guarda la calificación y actualiza el promedio de la asistente
create function public.submit_review(
  p_booking uuid, p_client_id uuid, p_rating int, p_comment text, p_author text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_assistant uuid;
begin
  select assistant_id into v_assistant from public.bookings
   where id = p_booking and client_id = p_client_id and status = 'completed' for update;
  if not found then raise exception 'reserva_no_calificable'; end if;

  insert into public.assistant_reviews (assistant_id, booking_id, rating, comment, author_name, is_verified)
  values (v_assistant, p_booking, p_rating, nullif(left(btrim(coalesce(p_comment, '')), 300), ''), p_author, true);

  update public.assistants
     set rating_avg = round(((rating_avg * rating_count) + p_rating) / (rating_count + 1.0), 1),
         rating_count = rating_count + 1
   where id = v_assistant;
end $$;

revoke execute on function public.assistant_cards(text, text) from public;
grant execute on function public.assistant_cards(text, text) to anon, authenticated;
revoke execute on function public.create_booking(uuid, uuid, text, text, date, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, text, text, date, text, text, text, text, jsonb) to service_role;
revoke execute on function public.submit_review(uuid, uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.submit_review(uuid, uuid, int, text, text) to service_role;
