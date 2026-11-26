begin;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('super_admin','admin','receptionist','hotel_manager','accountant','booking_agent','customer')),
  label text not null,
  created_at timestamptz not null default now()
);
insert into public.roles(name,label) values
  ('super_admin','Super administrateur'),('admin','Administrateur'),('receptionist','Réceptionniste'),
  ('hotel_manager','Gestionnaire hôtelier'),('accountant','Comptable'),('booking_agent','Agent de réservation'),('customer','Client')
  on conflict (name) do nothing;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role_id uuid not null references public.roles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,full_name,role_id)
  values(new.id,nullif(new.raw_user_meta_data->>'full_name',''),(select id from public.roles where name='customer'))
  on conflict(id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
revoke all on function public.handle_new_user() from public,anon,authenticated;

create table public.room_categories (
  id uuid primary key default gen_random_uuid(), name text not null unique, description text,
  ventilation text check (ventilation in ('fan','air_conditioning','mixed') or ventilation is null),
  hot_water boolean, beds integer check (beds>0), max_guests integer check (max_guests>0),
  price_xof integer check (price_xof>=0), breakfast_included boolean,
  validation_status text not null default 'pending' check (validation_status in ('pending','approved','rejected')),
  is_published boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(), room_number text not null unique,
  category_id uuid not null references public.room_categories(id),
  status text not null default 'available' check (status in ('available','occupied','reserved','cleaning','maintenance','out_of_service')),
  is_published boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.rate_plans (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references public.room_categories(id) on delete cascade,
  name text not null, price_xof integer not null check (price_xof>=0), guest_count integer check (guest_count>0),
  valid_from date, valid_until date, breakfast_included boolean,
  validation_status text not null default 'pending' check (validation_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(valid_until is null or valid_from is null or valid_until>=valid_from)
);
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  booking_reference text not null unique default ('SC-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null, customer_email text not null, customer_phone text not null,
  room_category_id uuid not null references public.room_categories(id), check_in date not null, check_out date not null,
  adults integer not null default 1 check(adults>0), children integer not null default 0 check(children>=0),
  requested_rooms integer not null default 1 check(requested_rooms>0), special_requests text,
  status text not null default 'pending' check(status in ('pending','confirming','confirmed','checked_in','in_stay','checked_out','cancelled','rejected','completed')),
  total_xof integer check(total_xof>=0), deposit_xof integer not null default 0 check(deposit_xof>=0), internal_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(check_out>check_in)
);
create table public.reservation_rooms (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references public.reservations(id) on delete cascade,
  room_id uuid not null references public.rooms(id), stay daterange not null, created_at timestamptz not null default now(),
  exclude using gist(room_id with =,stay with &&)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references public.reservations(id) on delete cascade,
  method text not null check(method in ('mtn_money','moov_money','bank_transfer','cash','other')),
  amount_xof integer not null check(amount_xof>0), transaction_reference text,
  status text not null default 'awaiting_verification' check(status in ('unpaid','awaiting_verification','deposit_received','partially_paid','paid','refunded','failed')),
  paid_at timestamptz, verified_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.conference_rooms (
  id uuid primary key default gen_random_uuid(), name text not null, category text not null, description text,
  capacity integer check(capacity>0), price_xof integer check(price_xof>=0),
  validation_status text not null default 'pending' check(validation_status in ('pending','approved','rejected')),
  is_published boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.conference_reservations (
  id uuid primary key default gen_random_uuid(), conference_room_id uuid not null references public.conference_rooms(id),
  customer_name text not null, customer_email text not null, customer_phone text not null,
  starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','confirmed','cancelled','rejected','completed')),
  event_details text, created_at timestamptz not null default now(), check(ends_at>starts_at)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  title text not null, body text not null, kind text not null, read_at timestamptz, created_at timestamptz not null default now()
);
create table public.site_settings (key text primary key, value jsonb not null, is_public boolean not null default false, updated_at timestamptz not null default now());
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id) on delete set null,
  action text not null, entity_type text not null, entity_id uuid, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index reservations_dates_status_idx on public.reservations(check_in,check_out,status);
create index reservations_customer_idx on public.reservations(customer_id,created_at desc);
create index reservations_email_idx on public.reservations(lower(customer_email));
create index payments_reservation_idx on public.payments(reservation_id,created_at desc);
create index rooms_category_status_idx on public.rooms(category_id,status);
create index notifications_user_created_idx on public.notifications(user_id,created_at desc);
insert into public.room_categories(name,ventilation,hot_water,beds,price_xof,validation_status,is_published) values
  ('Chambre ventilée avec eau chaude','fan',true,null,9500,'pending',false),
  ('Chambre ventilée sans eau chaude','fan',false,null,8500,'pending',false),
  ('Chambre climatisée','air_conditioning',null,null,13500,'pending',false),
  ('Chambre climatisée avec grand lit','air_conditioning',null,null,16500,'pending',false),
  ('Chambre ventilée, deux lits — une personne','fan',null,2,7500,'pending',false),
  ('Chambre ventilée, deux lits — deux personnes','fan',null,2,14500,'pending',false)
  on conflict(name) do nothing;
insert into public.conference_rooms(name,category,price_xof,validation_status,is_published) values
  ('Salle ventilée','ventilated',150000,'pending',false),
  ('Salle climatisée','air_conditioned',200000,'pending',false),
  ('Salle VIP climatisée','vip_air_conditioned',100000,'pending',false);

alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.room_categories enable row level security;
alter table public.rooms enable row level security;
alter table public.rate_plans enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_rooms enable row level security;
alter table public.payments enable row level security;
alter table public.conference_rooms enable row level security;
alter table public.conference_reservations enable row level security;
alter table public.notifications enable row level security;
alter table public.site_settings enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.roles,public.profiles,public.room_categories,public.rooms,public.rate_plans,public.reservations,public.reservation_rooms,public.payments,public.conference_rooms,public.conference_reservations,public.notifications,public.site_settings,public.audit_logs from anon,authenticated;
grant select on public.room_categories,public.rooms,public.rate_plans,public.conference_rooms,public.site_settings to anon,authenticated;
grant insert(customer_name,customer_email,customer_phone,room_category_id,check_in,check_out,adults,children,requested_rooms,special_requests) on public.reservations to anon,authenticated;
grant select on public.reservations,public.payments,public.profiles,public.notifications to authenticated;
grant update(full_name,phone,updated_at) on public.profiles to authenticated;
create policy published_categories_read on public.room_categories for select to anon,authenticated using(is_published and validation_status='approved');
create policy published_rooms_read on public.rooms for select to anon,authenticated using(is_published and status='available' and exists(select 1 from public.room_categories c where c.id=category_id and c.is_published and c.validation_status='approved'));
create policy published_rates_read on public.rate_plans for select to anon,authenticated using(validation_status='approved' and exists(select 1 from public.room_categories c where c.id=category_id and c.is_published and c.validation_status='approved'));
create policy published_conference_rooms_read on public.conference_rooms for select to anon,authenticated using(is_published and validation_status='approved');
create policy public_settings_read on public.site_settings for select to anon,authenticated using(is_public);
create policy public_booking_insert on public.reservations for insert to anon,authenticated with check(status='pending' and customer_id is null and check_out>check_in);
create policy own_profile_read on public.profiles for select to authenticated using(id=auth.uid());
create policy own_profile_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own_reservations_read on public.reservations for select to authenticated using(customer_id=auth.uid());
create policy own_payments_read on public.payments for select to authenticated using(exists(select 1 from public.reservations r where r.id=reservation_id and r.customer_id=auth.uid()));
create policy own_notifications_read on public.notifications for select to authenticated using(user_id=auth.uid());
commit;
