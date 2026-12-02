-- Lockers: an optional add-on to a student's plan, ₹100 a month by default.
-- The library sets the monthly fee in settings.locker_fee_paise (0 = no lockers).
-- A period's bill = plan price + locker fee (per month of the plan) − discount.
-- Renewals keep the locker unless the owner turns it off.

alter table public.subscriptions
  add column has_locker boolean not null default false,
  add column locker_label text check (locker_label is null or length(locker_label) between 1 and 20),
  add column locker_fee_paise integer not null default 0 check (locker_fee_paise >= 0);

-- The library's monthly locker fee (₹100 unless set).
create or replace function private.locker_fee(lib uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce((settings ->> 'locker_fee_paise')::int, 10000) from public.libraries where id = lib;
$$;

-- { locker, locker_label } from what admit / renew sent, if it said anything.
create or replace function private.locker_from_input(input jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when input ? 'locker' then jsonb_build_object(
    'locker', coalesce((input -> 'locker' ->> 'wanted')::boolean, false),
    'locker_label', nullif(trim(input -> 'locker' ->> 'label'), ''))
  else '{}'::jsonb end;
$$;

-- Terms asked for by admit / renew / approve: as before, plus the locker.
create or replace function private.requested_terms(lib uuid, input jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  t jsonb := input -> 'terms';
begin
  if t is null then
    return private.terms_from_plan(lib, (input ->> 'plan_id')::uuid) || private.locker_from_input(input);
  end if;
  if auth.uid() is not null and not private.has_perm(lib, 'can_discount') then
    raise exception 'NO_CUSTOM_PERMISSION' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'plan_id', nullif(t ->> 'plan_id', ''), 'shift_ids', coalesce(t -> 'shift_ids', '[]'), 'blocks', coalesce(t -> 'blocks', '[]'),
    'months', t -> 'months', 'days', t -> 'days', 'price_paise', t -> 'price_paise', 'custom', true)
    || private.locker_from_input(input);
end;
$$;

-- The next period: same deal (or the plan as it is today), same locker.
create or replace function private.next_terms(sub uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  s public.subscriptions;
  lock jsonb;
begin
  select * into s from public.subscriptions where id = sub;
  lock := jsonb_build_object('locker', s.has_locker, 'locker_label', s.locker_label);
  if not s.is_custom and exists (select 1 from public.plans p where p.id = s.plan_id and p.is_active) then
    return private.terms_from_plan(s.library_id, s.plan_id) || lock;
  end if;
  return jsonb_build_object(
    'plan_id', s.plan_id, 'shift_ids', to_jsonb(s.shift_ids), 'blocks', private.blocks_to_json(s.time_blocks),
    'months', s.duration_months,
    'days', case when s.duration_months is null then coalesce(s.duration_days, s.end_date - s.start_date + 1) end,
    'price_paise', s.price_paise, 'custom', true) || lock;
end;
$$;

create or replace function private.start_period(
  lib uuid,
  stu uuid,
  terms jsonb,
  seat uuid,
  start_on date,
  billing_day int,
  discount integer,
  discount_note text,
  pay jsonb,
  op uuid,
  renewed_from uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  sub_id uuid;
  inv_id uuid;
  end_on date;
  next_start date;
  months int := nullif(terms ->> 'months', '')::int;
  days int := nullif(terms ->> 'days', '')::int;
  price integer := (terms ->> 'price_paise')::int;
  ids uuid[] := array(select jsonb_array_elements_text(coalesce(terms -> 'shift_ids', '[]'))::uuid);
  blocks int4multirange;
  paid public.payments;
  today date := private.library_today(lib);
  locker boolean := coalesce((terms ->> 'locker')::boolean, false);
  locker_fee integer := 0;
  total integer;
begin
  if (months is null) = (days is null) or months not between 1 and 24 or days not between 1 and 366 then
    raise exception 'BAD_DURATION' using errcode = '22023';
  end if;
  if price is null or price < 0 then
    raise exception 'BAD_PRICE' using errcode = '22023';
  end if;
  if cardinality(ids) = 0 then
    blocks := private.blocks_from_json(terms -> 'blocks');
  end if;
  -- Locker: the monthly fee for each month of the plan (a day plan counts per 30 days).
  if locker then
    locker_fee := private.locker_fee(lib) * coalesce(months, ceil(days / 30.0)::int);
  end if;
  total := price + locker_fee;

  next_start := case
    when months is not null then private.add_months_on_billing_day(start_on, months, billing_day)
    else start_on + days
  end;
  end_on := next_start - 1;

  insert into public.subscriptions (
    library_id, student_id, plan_id, seat_id, shift_id, shift_ids, shift_minutes, time_blocks,
    duration_months, duration_days, is_custom, start_date, end_date, billing_day,
    price_paise, discount_paise, discount_reason, status, renewed_from_id, client_op_id,
    has_locker, locker_label, locker_fee_paise
  ) values (
    lib, stu, nullif(terms ->> 'plan_id', '')::uuid, seat, null, ids, 'empty', blocks,
    months, days, coalesce((terms ->> 'custom')::boolean, false), start_on, end_on, billing_day,
    price, coalesce(discount, 0), nullif(trim(discount_note), ''),
    (case when start_on > today then 'upcoming' else 'active' end)::public.subscription_status,
    renewed_from, op,
    locker, case when locker then nullif(trim(terms ->> 'locker_label'), '') end, locker_fee
  ) returning id into sub_id;

  insert into public.invoices (library_id, student_id, subscription_id, amount_due_paise, due_date, period_start, period_end)
  values (lib, stu, sub_id, total - coalesce(discount, 0), start_on, start_on, end_on)
  returning id into inv_id;

  if pay is not null and coalesce((pay ->> 'amount_paise')::int, 0) > 0 then
    if (pay ->> 'amount_paise')::int > total - coalesce(discount, 0) then
      raise exception 'OVERPAYMENT' using errcode = '22023';
    end if;
    paid := private.insert_payment(lib, inv_id, stu, (pay ->> 'amount_paise')::int,
      (pay ->> 'method')::public.payment_method, pay ->> 'reference', null);
  end if;

  return jsonb_build_object(
    'subscription_id', sub_id,
    'invoice_id', inv_id,
    'start_date', start_on,
    'end_date', end_on,
    'amount_due_paise', total - coalesce(discount, 0),
    'locker_fee_paise', locker_fee,
    'payment_id', paid.id,
    'receipt_number', paid.receipt_number,
    'receipt_token', paid.receipt_token
  );
end;
$$;

-- Renew: as before; a renewal that doesn't mention the locker keeps it.
create or replace function public.renew_subscription(input jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  lib uuid := (input ->> 'library_id')::uuid;
  op uuid := (input ->> 'client_op_id')::uuid;
  prev public.subscriptions;
  today date;
  start_on date;
  bday int;
  terms jsonb;
  result jsonb;
begin
  if not private.is_member(lib) then
    raise exception 'NOT_A_MEMBER' using errcode = '42501';
  end if;
  if op is not null then
    select jsonb_build_object('student_id', sub.student_id, 'subscription_id', sub.id, 'duplicate', true)
      into result from public.subscriptions sub where sub.library_id = lib and sub.client_op_id = op;
    if result is not null then
      return result;
    end if;
  end if;

  today := private.library_today(lib);
  -- Continue from the student's latest live or finished plan.
  select * into prev from public.subscriptions
   where library_id = lib and student_id = (input ->> 'student_id')::uuid and status <> 'cancelled'
   order by end_date desc limit 1;

  if prev.id is not null and prev.end_date >= today - 1 then
    start_on := prev.end_date + 1;      -- no gap: keep the billing day
    bday := prev.billing_day;
  else
    start_on := coalesce((input ->> 'start_date')::date, today);
    bday := extract(day from start_on)::int;
  end if;

  update public.students set status = 'active'
   where id = (input ->> 'student_id')::uuid and library_id = lib and status = 'left';

  terms := case when input ? 'terms' or input ? 'plan_id' then private.requested_terms(lib, input)
                when prev.id is not null then private.next_terms(prev.id)
                else private.requested_terms(lib, input) end;
  if not input ? 'locker' and prev.has_locker then
    terms := terms || jsonb_build_object('locker', true, 'locker_label', prev.locker_label);
  end if;

  result := private.start_period(
    lib, (input ->> 'student_id')::uuid, terms,
    case when input ? 'seat_id' then (input ->> 'seat_id')::uuid else prev.seat_id end,
    start_on, bday,
    coalesce((input ->> 'discount_paise')::int, 0), input ->> 'discount_reason',
    input -> 'payment', op, prev.id
  );
  return result || jsonb_build_object('student_id', (input ->> 'student_id')::uuid);
end;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
