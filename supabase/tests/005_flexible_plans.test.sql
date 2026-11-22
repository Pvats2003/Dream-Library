-- Flexible plans: several shifts (Morning + Evening), the owner's own hours,
-- custom length and price; who may set them; renewals keep the deal.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-0000000000f1', '918200000001', 'authenticated', 'authenticated'), -- owner
  ('00000000-0000-0000-0000-0000000000f2', '918200000002', 'authenticated', 'authenticated'); -- desk
insert into public.libraries (id, name, slug, receipt_prefix) values ('10000000-0000-0000-0000-0000000000ff', 'Lib F', 'lib-f-flex', 'LF');
insert into public.memberships (library_id, phone, display_name, role) values
  ('10000000-0000-0000-0000-0000000000ff', '+918200000001', 'Owner', 'owner'),
  ('10000000-0000-0000-0000-0000000000ff', '+918200000002', 'Desk', 'desk');
insert into public.shifts (id, library_id, name, start_min, end_min, is_full_day) values
  ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000ff', 'Morning', 360, 720, false),
  ('20000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000ff', 'Afternoon', 720, 1080, false),
  ('20000000-0000-0000-0000-0000000000f3', '10000000-0000-0000-0000-0000000000ff', 'Evening', 1080, 1380, false);
insert into public.plans (id, library_id, name, shift_id, duration_months, price_paise) values
  ('30000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000ff', 'Afternoon', '20000000-0000-0000-0000-0000000000f2', 1, 50000);
-- A ready-made plan covering two shifts.
insert into public.plans (id, library_id, name, shift_ids, duration_months, price_paise) values
  ('30000000-0000-0000-0000-0000000000f4', '10000000-0000-0000-0000-0000000000ff', 'Morning + Evening',
   array['20000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f3']::uuid[], 1, 90000);
insert into public.seats (id, library_id, label) values
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000ff', 'F1'),
  ('40000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000ff', 'F2');

select is((select time_blocks::text from public.plans where id = '30000000-0000-0000-0000-0000000000f4'),
  '{[360,720),[1080,1380)}', 'a plan can cover Morning + Evening without the afternoon');
select is((select time_blocks::text from public.plans where id = '30000000-0000-0000-0000-0000000000f2'),
  '{[720,1080)}', 'an old-style one-shift plan still works');

-- ------------------------------------------------------------- as owner
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000f1", "role": "authenticated"}', true);

create temp table a as
select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000ff',
  'student', jsonb_build_object('name', 'Two Shift', 'phone', '+919810000001'),
  'seat_id', '40000000-0000-0000-0000-0000000000f1',
  'terms', jsonb_build_object(
    'shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f3'),
    'months', 2, 'price_paise', 170000)
)) as res;

select is((select time_blocks::text from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a)),
  '{[360,720),[1080,1380)}', 'owner admits on Morning + Evening');
select is((select is_custom from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a)), true, 'marked as the owner''s own terms');
select is((select (res ->> 'amount_due_paise')::int from a), 170000, 'owner''s own price is the fee');
select ok((select end_date from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a))
          >= (select start_date + 58 from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a)), 'owner''s own length (2 months)');
select is((select private.time_label(shift_ids, time_blocks) from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from a)),
  'Morning + Evening', 'shown as "Morning + Evening"');

-- Same seat, the afternoon in between: allowed.
select lives_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Afternoon Kid', 'phone', '+919810000002'),
    'seat_id', '40000000-0000-0000-0000-0000000000f1',
    'plan_id', '30000000-0000-0000-0000-0000000000f2'))
$$, 'the afternoon on the same seat stays free for someone else');

-- Same seat in the morning: refused.
select throws_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Clash', 'phone', '+919810000003'),
    'seat_id', '40000000-0000-0000-0000-0000000000f1',
    'terms', jsonb_build_object('blocks', jsonb_build_array(jsonb_build_array(600, 660)), 'days', 30, 'price_paise', 30000)))
$$, '23P01', null, 'a morning booking on that seat is refused');

-- The owner's own hours, any length in days.
create temp table b as
select public.admit_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000ff',
  'student', jsonb_build_object('name', 'Own Hours', 'phone', '+919810000004'),
  'seat_id', '40000000-0000-0000-0000-0000000000f2',
  'terms', jsonb_build_object('blocks', jsonb_build_array(jsonb_build_array(420, 660)), 'days', 15, 'price_paise', 25000)
)) as res;
select is((select time_blocks::text from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from b)), '{[420,660)}', 'own hours: 7 to 11');
select is((select end_date - start_date + 1 from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from b)), 15, 'own length: 15 days');
select is((select private.time_label(shift_ids, time_blocks) from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from b)),
  '7:00 AM–11:00 AM', 'own hours shown as a time');

select throws_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Bad', 'phone', '+919810000005'),
    'terms', jsonb_build_object('blocks', jsonb_build_array(jsonb_build_array(700, 600)), 'days', 30, 'price_paise', 1)))
$$, '22023', 'BAD_TIMING', 'end before start is refused');
select throws_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Bad', 'phone', '+919810000006'),
    'terms', jsonb_build_object('shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000f1'), 'months', 1, 'days', 10, 'price_paise', 1)))
$$, '22023', 'BAD_DURATION', 'months and days together are refused');

-- Renewal keeps the custom deal.
create temp table rn as
select public.renew_subscription(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000ff',
  'student_id', (select (res ->> 'student_id')::uuid from a))) as res;
select is((select time_blocks::text from public.subscriptions where id = (select (res ->> 'subscription_id')::uuid from rn)),
  '{[360,720),[1080,1380)}', 'renewal keeps Morning + Evening');
select is((select (res ->> 'amount_due_paise')::int from rn), 170000, 'renewal keeps the owner''s price');

-- A ready-made plan's renewal follows the plan's current price.
reset role;
update public.plans set price_paise = 55000 where id = '30000000-0000-0000-0000-0000000000f2';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000f1", "role": "authenticated"}', true);
select is((public.renew_subscription(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000ff',
  'student_id', (select id from public.students where phone = '+919810000002'))) ->> 'amount_due_paise')::int,
  55000, 'a ready-made plan renews at its new price');

-- ------------------------------------------------------------- as desk
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000f2", "role": "authenticated"}', true);
select throws_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Desk Try', 'phone', '+919810000007'),
    'terms', jsonb_build_object('shift_ids', jsonb_build_array('20000000-0000-0000-0000-0000000000f1'), 'months', 1, 'price_paise', 100)))
$$, '42501', 'NO_CUSTOM_PERMISSION', 'desk staff can''t set their own price or terms');
select lives_ok($$
  select public.admit_student(jsonb_build_object(
    'library_id', '10000000-0000-0000-0000-0000000000ff',
    'student', jsonb_build_object('name', 'Desk Ready', 'phone', '+919810000008'),
    'plan_id', '30000000-0000-0000-0000-0000000000f4'))
$$, 'desk staff can use a ready-made two-shift plan');

select * from finish();
rollback;
