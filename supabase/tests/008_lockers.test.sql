-- Lockers: an optional ₹100/month add-on that renewals keep.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, phone, aud, role) values ('00000000-0000-0000-0000-0000000000a1', '918500000001', 'authenticated', 'authenticated');
insert into public.libraries (id, name, slug, receipt_prefix) values ('10000000-0000-0000-0000-0000000000a1', 'Lib L', 'lib-l-lock', 'LL');
insert into public.memberships (library_id, phone, display_name, role) values ('10000000-0000-0000-0000-0000000000a1', '+918500000001', 'Owner', 'owner');
insert into public.shifts (id, library_id, name, start_min, end_min) values ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'Morning', 360, 720);
insert into public.plans (id, library_id, name, shift_id, duration_months, price_paise) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'Morning Monthly', '20000000-0000-0000-0000-0000000000a1', 1, 60000),
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a1', 'Morning 3 Months', '20000000-0000-0000-0000-0000000000a1', 3, 170000);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);

create temp table a as select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student', jsonb_build_object('name', 'Locker One', 'phone', '+919850000001'),
  'plan_id', '30000000-0000-0000-0000-0000000000a1',
  'locker', jsonb_build_object('wanted', true, 'label', ' L5 '))) as res;
select is((select (res ->> 'amount_due_paise')::int from a), 70000, 'plan ₹600 + locker ₹100 = ₹700');
select is((select locker_label from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a)), 'L5', 'locker number kept');

create temp table b as select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student', jsonb_build_object('name', 'No Locker', 'phone', '+919850000002'),
  'plan_id', '30000000-0000-0000-0000-0000000000a1')) as res;
select is((select (res ->> 'amount_due_paise')::int from b), 60000, 'no locker unless asked');

create temp table c as select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student', jsonb_build_object('name', 'Three Months', 'phone', '+919850000003'),
  'plan_id', '30000000-0000-0000-0000-0000000000a3',
  'locker', jsonb_build_object('wanted', true))) as res;
select is((select (res ->> 'amount_due_paise')::int from c), 200000, '3-month plan: locker ₹100 × 3');

-- Renewal that says nothing about the locker keeps it.
create temp table r as select public.renew_subscription(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student_id', (select (res ->> 'student_id')::uuid from a) )) as res;
select is((select (res ->> 'amount_due_paise')::int from r), 70000, 'renewal keeps the locker');
select is((select locker_label from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from r)), 'L5', 'and its number');

-- Owner gives the locker back on renewal.
create temp table r2 as select public.renew_subscription(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student_id', (select (res ->> 'student_id')::uuid from a),
  'plan_id', '30000000-0000-0000-0000-0000000000a1',
  'locker', jsonb_build_object('wanted', false))) as res;
select is((select (res ->> 'amount_due_paise')::int from r2), 60000, 'locker can be dropped');

-- Library sets its own fee.
reset role;
update public.libraries set settings = settings || '{"locker_fee_paise": 15000}' where id = '10000000-0000-0000-0000-0000000000a1';
set local role authenticated;
create temp table d as select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student', jsonb_build_object('name', 'Own Fee', 'phone', '+919850000004'),
  'plan_id', '30000000-0000-0000-0000-0000000000a1',
  'locker', jsonb_build_object('wanted', true))) as res;
select is((select (res ->> 'amount_due_paise')::int from d), 75000, 'library''s own locker fee (₹150)');

select throws_ok($$ select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000a1',
  'student', jsonb_build_object('name', 'Over', 'phone', '+919850000005'),
  'plan_id', '30000000-0000-0000-0000-0000000000a1',
  'locker', jsonb_build_object('wanted', true),
  'payment', jsonb_build_object('amount_paise', 80000, 'method', 'cash'))) $$,
  '22023', 'OVERPAYMENT', 'can pay plan + locker, not more');

select * from finish();
rollback;
