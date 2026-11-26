begin;
create or replace function public.has_hotel_role(allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.roles r on r.id=p.role_id
    where p.id=auth.uid() and r.name=any(allowed_roles)
  );
$$;
revoke all on function public.has_hotel_role(text[]) from public,anon;
grant execute on function public.has_hotel_role(text[]) to authenticated;
grant select on public.roles,public.room_categories,public.rooms,public.rate_plans,public.conference_rooms,public.conference_reservations,public.reservation_rooms to authenticated;
grant select,update on public.reservations to authenticated;
grant select on public.booking_inquiries to authenticated;
grant select on public.payments to authenticated;
grant insert,update,delete on public.room_categories,public.rooms,public.rate_plans,public.conference_rooms to authenticated;
create policy staff_roles_read on public.roles for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','accountant','booking_agent']));
create policy staff_reservations_read on public.reservations for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','accountant','booking_agent']));
create policy staff_reservations_update on public.reservations for update to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','booking_agent'])) with check(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','booking_agent']));
create policy staff_booking_inquiries_read on public.booking_inquiries for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','booking_agent']));
create policy finance_staff_payments_read on public.payments for select to authenticated using(public.has_hotel_role(array['super_admin','admin','accountant']));
create policy hotel_ops_categories_all on public.room_categories for all to authenticated using(public.has_hotel_role(array['super_admin','admin','hotel_manager'])) with check(public.has_hotel_role(array['super_admin','admin','hotel_manager']));
create policy hotel_ops_rooms_all on public.rooms for all to authenticated using(public.has_hotel_role(array['super_admin','admin','hotel_manager'])) with check(public.has_hotel_role(array['super_admin','admin','hotel_manager']));
create policy hotel_ops_rates_all on public.rate_plans for all to authenticated using(public.has_hotel_role(array['super_admin','admin','hotel_manager'])) with check(public.has_hotel_role(array['super_admin','admin','hotel_manager']));
create policy hotel_ops_conference_all on public.conference_rooms for all to authenticated using(public.has_hotel_role(array['super_admin','admin','hotel_manager'])) with check(public.has_hotel_role(array['super_admin','admin','hotel_manager']));
create policy staff_conference_reservations_read on public.conference_reservations for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','booking_agent']));
create policy staff_reservation_room_read on public.reservation_rooms for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','booking_agent']));
create policy staff_profile_directory_read on public.profiles for select to authenticated using(public.has_hotel_role(array['super_admin','admin','receptionist','hotel_manager','accountant','booking_agent']));
commit;
