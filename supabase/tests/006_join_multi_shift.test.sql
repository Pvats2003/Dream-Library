-- QR form with several shifts, and approving it with the owner's own terms.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', '918300000001', 'authenticated', 'authenticated'), -- owner
  ('00000000-0000-0000-0000-0000000000e2', '918300000002', 'authenticated', 'authenticated'); -- desk
insert into public.libraries (id, name, slug, join_code) values ('10000000-0000-0000-0000-0000000000ee', 'Lib E', 'lib-e-multi', 'multi12345');
insert into public.memberships (library_id, phone, display_name, role) values
  ('10000000-0000-0000-0000-0000000000ee', '+918300000001', 'Owner', 'owner'),
  ('10000000-0000-0000-0000-0000000000ee', '+918300000002', 'Desk', 'desk');
insert into public.shifts (id, library_id, name, start_min, end_min) values
  ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000ee', 'Morning', 360, 720),
  ('20000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-0000000000ee', 'Afternoon', 720, 1080),
  ('20000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-0000000000ee', 'Evening', 1080, 1380);
insert into public.plans (id, library_id, name, shift_id, duration_months, price_paise) values
  ('30000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000ee', 'Morning Monthly', '20000000-0000-0000-0000-0000000000e1', 1, 60000);
insert into public.seats (id, library_id, label) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000ee', 'E1');

-- ---------------------------------------------------------------- student, no login
set local role anon;
select lives_ok($$
  select public.submit_join_request('multi12345', jsonb_build_object(
    'name', 'Two Shifts', 'phone', '+919820000001',
    'shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000e3', '20000000-0000-0000-0000-0000000000e1', '99999999-0000-0000-0000-000000000000'),
    'last_paid_on', (current_date - 3)::text))
$$, 'a student can tick Morning and Evening on the QR form');
select lives_ok($$
  select public.submit_join_request('multi12345', jsonb_build_object('name', 'Old Form', 'phone', '+919820000002',
    'shift_id', '20000000-0000-0000-0000-0000000000e2'))
$$, 'the older one-shift form still works');

reset role;
select is((select shift_ids from public.join_requests where phone = '+919820000001'),
  array['20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e3']::uuid[],
  'both shifts are kept, in time order; unknown ids are dropped');
select is((select shift_ids from public.join_requests where phone = '+919820000002'),
  array['20000000-0000-0000-0000-0000000000e2']::uuid[], 'one shift from the older form');

-- ---------------------------------------------------------------- desk
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000e2", "role": "authenticated"}', true);
select throws_ok($$
  select public.import_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ee',
    'request_id', (select id from public.join_requests where phone = '+919820000001'),
    'name', 'Two Shifts', 'phone', '+919820000001', 'start_date', current_date - 3,
    'terms', jsonb_build_object('shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e3'),
                                'months', 1, 'price_paise', 100000)))
$$, '42501', 'NO_CUSTOM_PERMISSION', 'desk staff can''t approve with their own fee');

-- ---------------------------------------------------------------- owner
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated"}', true);
create temp table imp as
select public.import_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000ee',
  'request_id', (select id from public.join_requests where phone = '+919820000001'),
  'name', 'Two Shifts', 'phone', '+919820000001', 'start_date', current_date - 3, 'pending_paise', 40000,
  'seat_id', '40000000-0000-0000-0000-0000000000e1',
  'terms', jsonb_build_object('shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e3'),
                              'months', 1, 'price_paise', 100000))) as res;
select is((select time_blocks::text from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from imp)),
  '{[360,720),[1080,1380)}', 'owner approves on Morning + Evening');
select is((select amount_due_paise - amount_paid_paise from public.invoices where subscription_id = (select (res ->> 'subscription_id')::uuid from imp)),
  40000, 'their own fee, with what they still owe');
select is((select status::text from public.join_requests where phone = '+919820000001'), 'approved', 'request marked done');

select * from finish();
rollback;
