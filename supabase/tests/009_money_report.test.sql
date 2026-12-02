-- हिसाब: money in, money out, only for people who may see earnings.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-0000000000b1', '918600000001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', '918600000002', 'authenticated', 'authenticated');
insert into public.libraries (id, name, slug) values ('10000000-0000-0000-0000-0000000000b1', 'Lib M', 'lib-m-money');
insert into public.memberships (library_id, phone, display_name, role) values
  ('10000000-0000-0000-0000-0000000000b1', '+918600000001', 'Owner', 'owner'),
  ('10000000-0000-0000-0000-0000000000b1', '+918600000002', 'Desk', 'desk');
insert into public.expenses (library_id, category, amount_paise, spent_on) values
  ('10000000-0000-0000-0000-0000000000b1', 'rent', 500000, private.library_today('10000000-0000-0000-0000-0000000000b1')),
  ('10000000-0000-0000-0000-0000000000b1', 'electricity', 120000, private.library_today('10000000-0000-0000-0000-0000000000b1'));
insert into public.expenses (library_id, category, amount_paise, spent_on, deleted_at) values
  ('10000000-0000-0000-0000-0000000000b1', 'other', 999900, private.library_today('10000000-0000-0000-0000-0000000000b1'), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}', true);
create temp table r as select public.money_report('10000000-0000-0000-0000-0000000000b1', 3) as res;
select is((select jsonb_array_length(res -> 'months') from r), 3, 'three months, oldest first');
select is((select (res -> 'months' -> 2 ->> 'expenses_paise')::int from r), 620000, 'this month''s expenses, deleted ones left out');
select is((select (res -> 'months' -> 2 -> 'by_category' ->> 'electricity')::int from r), 120000, 'split by category');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}', true);
select throws_ok($$ select public.money_report('10000000-0000-0000-0000-0000000000b1') $$, '42501', 'NO_PERMISSION', 'desk staff can''t see the money report');

select * from finish();
rollback;
