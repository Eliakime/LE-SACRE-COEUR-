begin;

alter table public.booking_inquiries
  add column if not exists total_xof integer check (total_xof is null or total_xof >= 0),
  add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid','awaiting_verification','confirmed','refused','refunded')),
  add column if not exists guest_token_hash text;

alter table public.payments
  alter column reservation_id drop not null,
  add column if not exists booking_inquiry_id uuid references public.booking_inquiries(id) on delete cascade,
  add column if not exists provider text,
  add column if not exists gateway_transaction_id text,
  add column if not exists customer_transaction_reference text,
  add column if not exists evidence_path text,
  add column if not exists declared_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists idempotency_key text;

alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('mtn_money','moov_money','celtiis_cash','bank_transfer','fedapay','kkiapay','cash','other'));
alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('unpaid','declared','awaiting_verification','deposit_received','partially_paid','paid','confirmed','refused','refunded','failed'));
alter table public.payments add constraint payments_one_booking_parent_check
  check ((reservation_id is not null)::integer + (booking_inquiry_id is not null)::integer = 1);
create unique index if not exists payments_idempotency_key_unique on public.payments(idempotency_key) where idempotency_key is not null;
create unique index if not exists payments_gateway_transaction_unique on public.payments(provider,gateway_transaction_id) where gateway_transaction_id is not null;
create index if not exists payments_booking_inquiry_idx on public.payments(booking_inquiry_id,created_at desc);

insert into public.site_settings(key,value,is_public)
values (
  'official_payment_details',
  '{"mobile_money":{"mtn":{"label":"MTN Mobile Money","number":"01 61 23 65 63","enabled":true},"moov":{"label":"Moov Money","number":"01 45 38 87 77","enabled":true},"celtiis":{"label":"Celtiis Cash","number":null,"enabled":false}},"bank_transfer":{"bank":"ECOBANK","account_number":"110336611002","enabled":true},"contact":{"whatsapp":"01 59 70 78 68","email":"centreaccueilsacrecoeur3909@gmail.com"},"card":{"fedapay_enabled":false,"kkiapay_enabled":false}}'::jsonb,
  true
)
on conflict (key) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hotel-payment-evidence','hotel-payment-evidence',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

alter table public.site_settings enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

grant select,insert,update on public.site_settings to authenticated;
grant select,update on public.payments to authenticated;
grant select on public.audit_logs to authenticated;

create policy payment_settings_staff_manage on public.site_settings
  for all to authenticated
  using (public.has_hotel_role(array['super_admin','admin','accountant']))
  with check (public.has_hotel_role(array['super_admin','admin','accountant']));
create policy payment_staff_review on public.payments
  for update to authenticated
  using (public.has_hotel_role(array['super_admin','admin','accountant']))
  with check (public.has_hotel_role(array['super_admin','admin','accountant']));
create policy payment_audit_staff_read on public.audit_logs
  for select to authenticated
  using (public.has_hotel_role(array['super_admin','admin','accountant']));

commit;
