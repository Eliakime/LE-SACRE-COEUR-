begin;
create table public.booking_inquiries (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('SC-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  customer_email text not null check (char_length(customer_email) between 5 and 254),
  customer_phone text not null check (char_length(customer_phone) between 6 and 40),
  room_category text not null check (char_length(room_category) between 2 and 160),
  check_in date not null,
  check_out date not null,
  adults integer not null default 1 check (adults between 1 and 20),
  children integer not null default 0 check (children between 0 and 20),
  requested_rooms integer not null default 1 check (requested_rooms between 1 and 10),
  special_requests text check (special_requests is null or char_length(special_requests) <= 2000),
  status text not null default 'pending' check (status = 'pending'),
  created_at timestamptz not null default now(),
  check (check_out > check_in)
);
create index booking_inquiries_created_idx on public.booking_inquiries(created_at desc);
alter table public.booking_inquiries enable row level security;
revoke all on public.booking_inquiries from anon, authenticated;
grant insert(customer_name,customer_email,customer_phone,room_category,check_in,check_out,adults,children,requested_rooms,special_requests) on public.booking_inquiries to anon,authenticated;
create policy public_submit_booking_inquiry on public.booking_inquiries for insert to anon,authenticated with check (status='pending' and check_out>check_in);
commit;
