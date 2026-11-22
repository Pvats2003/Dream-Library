-- Flexible plans: a student can book several time blocks (e.g. Morning +
-- Evening, not the afternoon in between), or the owner's own timing, with
-- any length and price. One plan period = one price = one fee, as before.
--
-- subscriptions.time_blocks holds the exact hours (a multirange) and is what
-- the seat-clash rule now checks. shift_minutes is kept as the overall span
-- (first start to last end) so older readers keep working.

-- ---------------------------------------------------------------- helpers
-- "Morning + Evening", or "7:00 AM–11:00 AM" for the owner's own timing.
create or replace function private.time_label(ids uuid[], blocks int4multirange)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select string_agg(s.name, ' + ' order by s.start_min) from public.shifts s where s.id = any(ids)),
    (select string_agg(
              to_char(time '00:00' + lower(r) * interval '1 minute', 'FMHH12:MI AM') || '–' ||
              to_char(time '00:00' + least(upper(r), 1439) * interval '1 minute', 'FMHH12:MI AM'),
              ', ' order by lower(r))
       from unnest(blocks) r)
  );
$$;

-- [[360,720],[1080,1380]] → {[360,720),[1080,1380)}; checks every block.
create or replace function private.blocks_from_json(j jsonb)
returns int4multirange
language plpgsql
immutable
set search_path = ''
as $$
declare
  out int4multirange := '{}';
  b jsonb;
  a int;
  z int;
begin
  for b in select * from jsonb_array_elements(coalesce(j, '[]')) loop
    a := (b ->> 0)::int;
    z := (b ->> 1)::int;
    if a is null or z is null or a < 0 or z > 1440 or a >= z then
      raise exception 'BAD_TIMING' using errcode = '22023';
    end if;
    out := out + int4multirange(int4range(a, z));
  end loop;
  return out;
end;
$$;

create or replace function private.blocks_to_json(m int4multirange)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_array(lower(r), upper(r)) order by lower(r)), '[]') from unnest(m) r;
$$;

-- ------------------------------------------------------------------ plans
alter table public.plans add column shift_ids uuid[] not null default '{}';
alter table public.plans add column time_blocks int4multirange default '{}';
update public.plans set shift_ids = array[shift_id] where shift_id is not null;
alter table public.plans alter column shift_id drop not null;

create or replace function private.plan_prepare()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  if cardinality(new.shift_ids) = 0 and new.shift_id is not null and (new.time_blocks is null or isempty(new.time_blocks)) then
    new.shift_ids := array[new.shift_id];
  end if;
  if cardinality(new.shift_ids) > 0 then
    select range_agg(s.minutes), count(*) into new.time_blocks, n
      from public.shifts s where s.id = any(new.shift_ids) and s.library_id = new.library_id;
    if n <> cardinality(new.shift_ids) then
      raise exception 'SHIFT_NOT_FOUND' using errcode = 'P0002';
    end if;
    new.shift_id := new.shift_ids[1];
  else
    new.shift_id := null;
  end if;
  if new.time_blocks is null or isempty(new.time_blocks) then
    raise exception 'NO_TIMING' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger plan_prepare
  before insert or update on public.plans
  for each row execute function private.plan_prepare();

update public.plans set shift_ids = shift_ids;  -- fills time_blocks via the trigger
alter table public.plans alter column time_blocks set not null;

-- ---------------------------------------------------------- subscriptions
alter table public.subscriptions drop constraint no_seat_clash;
alter table public.subscriptions add column shift_ids uuid[] not null default '{}';
alter table public.subscriptions add column time_blocks int4multirange default '{}';
alter table public.subscriptions add column duration_months smallint check (duration_months between 1 and 24);
alter table public.subscriptions add column duration_days smallint check (duration_days between 1 and 366);
-- Owner set this period's terms by hand: renewals copy them instead of the plan.
alter table public.subscriptions add column is_custom boolean not null default false;
alter table public.subscriptions alter column shift_id drop not null;
alter table public.subscriptions alter column plan_id drop not null;

update public.subscriptions sub
   set shift_ids = array[sub.shift_id],
       time_blocks = int4multirange(sub.shift_minutes),
       duration_months = p.duration_months,
       duration_days = p.duration_days
  from public.plans p
 where p.id = sub.plan_id;
update public.subscriptions set time_blocks = int4multirange(shift_minutes) where time_blocks is null;
alter table public.subscriptions alter column time_blocks set not null;

-- THE seat-clash rule, now on exact hours: one seat, overlapping hours,
-- overlapping dates = impossible. Morning + Evening leaves the afternoon free.
alter table public.subscriptions add constraint no_seat_clash exclude using gist (
  seat_id     with =,
  time_blocks with &&,
  active_dates with &&
) where (status in ('upcoming', 'active', 'paused') and seat_id is not null);

create or replace function private.subscription_prepare()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  if tg_op = 'INSERT'
     or new.shift_id is distinct from old.shift_id
     or new.shift_ids is distinct from old.shift_ids
     or new.time_blocks is distinct from old.time_blocks
  then
    if tg_op = 'UPDATE' and new.shift_id is distinct from old.shift_id and new.shift_ids is not distinct from old.shift_ids then
      new.shift_ids := case when new.shift_id is null then '{}'::uuid[] else array[new.shift_id] end;
    end if;
    if tg_op = 'INSERT' and cardinality(new.shift_ids) = 0 and new.shift_id is not null and (new.time_blocks is null or isempty(new.time_blocks)) then
      new.shift_ids := array[new.shift_id];
    end if;
    if cardinality(new.shift_ids) > 0 then
      select range_agg(s.minutes), count(*) into new.time_blocks, n
        from public.shifts s where s.id = any(new.shift_ids) and s.library_id = new.library_id;
      if n <> cardinality(new.shift_ids) then
        raise exception 'SHIFT_NOT_FOUND' using errcode = 'P0002';
      end if;
      new.shift_id := new.shift_ids[1];
    else
      new.shift_id := null;
    end if;
    if new.time_blocks is null or isempty(new.time_blocks) then
      raise exception 'NO_TIMING' using errcode = '22023';
    end if;
    new.shift_minutes := range_merge(new.time_blocks);
  end if;

  -- Discounts need permission (desk staff can't give them). Service role
  -- (seed, nightly jobs) has no auth.uid() and is trusted.
  if new.discount_paise > 0
     and (tg_op = 'INSERT' or new.discount_paise is distinct from old.discount_paise)
     and auth.uid() is not null
     and not private.has_perm(new.library_id, 'can_discount')
  then
    raise exception 'NO_DISCOUNT_PERMISSION' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Shift hours edited in setup: live plans that use that shift follow.
create or replace function private.shift_hours_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.minutes is distinct from old.minutes then
    update public.subscriptions sub
       set time_blocks = (select range_agg(s.minutes) from public.shifts s where s.id = any(sub.shift_ids))
     where new.id = any(sub.shift_ids) and sub.status in ('upcoming', 'active', 'paused');
    update public.plans p
       set time_blocks = (select range_agg(s.minutes) from public.shifts s where s.id = any(p.shift_ids))
     where new.id = any(p.shift_ids);
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------------ terms
-- A period's terms as one object:
--   { plan_id, shift_ids: [...], blocks: [[from,to],...], months | days, price_paise, custom }
create or replace function private.terms_from_plan(lib uuid, plan uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  p public.plans;
begin
  select * into p from public.plans where id = plan and library_id = lib and is_active;
  if p.id is null then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'plan_id', p.id, 'shift_ids', to_jsonb(p.shift_ids), 'blocks', private.blocks_to_json(p.time_blocks),
    'months', p.duration_months, 'days', p.duration_days, 'price_paise', p.price_paise, 'custom', false);
end;
$$;

-- What the next period should be: the same custom deal, or the plan as it is today.
create or replace function private.next_terms(sub uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  s public.subscriptions;
begin
  select * into s from public.subscriptions where id = sub;
  if not s.is_custom and exists (select 1 from public.plans p where p.id = s.plan_id and p.is_active) then
    return private.terms_from_plan(s.library_id, s.plan_id);
  end if;
  return jsonb_build_object(
    'plan_id', s.plan_id, 'shift_ids', to_jsonb(s.shift_ids), 'blocks', private.blocks_to_json(s.time_blocks),
    'months', s.duration_months,
    'days', case when s.duration_months is null then coalesce(s.duration_days, s.end_date - s.start_date + 1) end,
    'price_paise', s.price_paise, 'custom', true);
end;
$$;

-- Terms asked for by admit / renew: a ready plan, or the owner's own terms
-- (custom price, length, shifts or hours). Custom terms need the same
-- permission as discounts, since they can change the price.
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
    return private.terms_from_plan(lib, (input ->> 'plan_id')::uuid);
  end if;
  if auth.uid() is not null and not private.has_perm(lib, 'can_discount') then
    raise exception 'NO_CUSTOM_PERMISSION' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'plan_id', nullif(t ->> 'plan_id', ''), 'shift_ids', coalesce(t -> 'shift_ids', '[]'), 'blocks', coalesce(t -> 'blocks', '[]'),
    'months', t -> 'months', 'days', t -> 'days', 'price_paise', t -> 'price_paise', 'custom', true);
end;
$$;

-- --------------------------------------------- start a period (new shape)
drop function private.start_period(uuid, uuid, uuid, uuid, date, int, integer, text, jsonb, uuid, uuid);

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

  next_start := case
    when months is not null then private.add_months_on_billing_day(start_on, months, billing_day)
    else start_on + days
  end;
  end_on := next_start - 1;

  insert into public.subscriptions (
    library_id, student_id, plan_id, seat_id, shift_id, shift_ids, shift_minutes, time_blocks,
    duration_months, duration_days, is_custom, start_date, end_date, billing_day,
    price_paise, discount_paise, discount_reason, status, renewed_from_id, client_op_id
  ) values (
    lib, stu, nullif(terms ->> 'plan_id', '')::uuid, seat, null, ids, 'empty', blocks,
    months, days, coalesce((terms ->> 'custom')::boolean, false), start_on, end_on, billing_day,
    price, coalesce(discount, 0), nullif(trim(discount_note), ''),
    (case when start_on > today then 'upcoming' else 'active' end)::public.subscription_status,
    renewed_from, op
  ) returning id into sub_id;

  insert into public.invoices (library_id, student_id, subscription_id, amount_due_paise, due_date, period_start, period_end)
  values (lib, stu, sub_id, price - coalesce(discount, 0), start_on, start_on, end_on)
  returning id into inv_id;

  if pay is not null and coalesce((pay ->> 'amount_paise')::int, 0) > 0 then
    if (pay ->> 'amount_paise')::int > price - coalesce(discount, 0) then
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
    'amount_due_paise', price - coalesce(discount, 0),
    'payment_id', paid.id,
    'receipt_number', paid.receipt_number,
    'receipt_token', paid.receipt_token
  );
end;
$$;

create or replace function public.admit_student(input jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  lib uuid := (input ->> 'library_id')::uuid;
  op uuid := (input ->> 'client_op_id')::uuid;
  s jsonb := input -> 'student';
  stu uuid;
  existing public.students;
  start_on date := coalesce((input ->> 'start_date')::date, private.library_today(lib));
  result jsonb;
begin
  if not private.is_member(lib) then
    raise exception 'NOT_A_MEMBER' using errcode = '42501';
  end if;

  -- Retried from the offline queue: return what we did the first time.
  if op is not null then
    select jsonb_build_object('student_id', sub.student_id, 'subscription_id', sub.id, 'duplicate', true)
      into result
      from public.subscriptions sub where sub.library_id = lib and sub.client_op_id = op;
    if result is not null then
      return result;
    end if;
  end if;

  select * into existing from public.students
   where library_id = lib and phone = s ->> 'phone' and deleted_at is null;

  if existing.id is not null and existing.status <> 'left' then
    raise exception 'PHONE_EXISTS' using errcode = '23505', detail = existing.id::text;
  end if;

  if existing.id is not null then
    -- Coming back after leaving: same record, history kept.
    update public.students set
      name = coalesce(nullif(trim(s ->> 'name'), ''), name),
      gender = coalesce((s ->> 'gender')::public.gender, gender),
      exam_target = coalesce(nullif(trim(s ->> 'exam_target'), ''), exam_target),
      photo_path = coalesce(s ->> 'photo_path', photo_path),
      status = 'active'
    where id = existing.id;
    stu := existing.id;
  else
    insert into public.students (
      library_id, name, phone, alt_phone, gender, exam_target, address, guardian_phone,
      photo_path, id_proof_path, source, referred_by, notes, joined_on
    ) values (
      lib, trim(s ->> 'name'), s ->> 'phone', nullif(s ->> 'alt_phone', ''),
      (s ->> 'gender')::public.gender, nullif(trim(s ->> 'exam_target'), ''), nullif(trim(s ->> 'address'), ''),
      nullif(s ->> 'guardian_phone', ''), s ->> 'photo_path', s ->> 'id_proof_path',
      (s ->> 'source')::public.student_source, (s ->> 'referred_by')::uuid, nullif(trim(s ->> 'notes'), ''), start_on
    ) returning id into stu;
  end if;

  result := private.start_period(
    lib, stu, private.requested_terms(lib, input), (input ->> 'seat_id')::uuid, start_on,
    extract(day from start_on)::int,
    coalesce((input ->> 'discount_paise')::int, 0), input ->> 'discount_reason',
    input -> 'payment', op, null
  );

  if coalesce((input -> 'deposit' ->> 'amount_paise')::int, 0) > 0 then
    insert into public.deposits (library_id, student_id, amount_paise, method)
    values (lib, stu, (input -> 'deposit' ->> 'amount_paise')::int,
            coalesce((input -> 'deposit' ->> 'method')::public.payment_method, 'cash'));
  end if;

  return result || jsonb_build_object('student_id', stu, 'returning', existing.id is not null);
end;
$$;

create or replace function public.renew_subscription(input jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  lib uuid := (input ->> 'library_id')::uuid;
  op uuid := (input ->> 'client_op_id')::uuid;
  prev public.subscriptions;
  latest_end date;
  today date;
  start_on date;
  bday int;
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

  result := private.start_period(
    lib, (input ->> 'student_id')::uuid,
    case when input ? 'terms' or input ? 'plan_id' then private.requested_terms(lib, input)
         when prev.id is not null then private.next_terms(prev.id)
         else private.requested_terms(lib, input) end,
    case when input ? 'seat_id' then (input ->> 'seat_id')::uuid else prev.seat_id end,
    start_on, bday,
    coalesce((input ->> 'discount_paise')::int, 0), input ->> 'discount_reason',
    input -> 'payment', op, prev.id
  );
  return result || jsonb_build_object('student_id', (input ->> 'student_id')::uuid);
end;
$$;

create or replace function private.nightly(only_library uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l record;
  s record;
  terms jsonb;
  today date;
  renew_days int;
  renewed int := 0;
  expired int := 0;
  activated int := 0;
  resumed int := 0;
begin
  for l in select id, timezone, settings from public.libraries where only_library is null or id = only_library loop
    today := (now() at time zone l.timezone)::date;
    renew_days := coalesce((l.settings ->> 'renew_days_before')::int, 3);

    -- Pauses that have run out.
    with r as (
      update public.subscriptions sub set status = 'active'
       where sub.library_id = l.id and sub.status = 'paused'
         and not exists (select 1 from public.subscription_pauses p where p.subscription_id = sub.id and p.to_date >= today)
      returning sub.student_id)
    update public.students st set status = 'active' from r where st.id = r.student_id and st.status = 'paused';
    get diagnostics resumed = row_count;

    -- Plans that ended yesterday or earlier.
    update public.subscriptions set status = 'expired'
     where library_id = l.id and status = 'active' and end_date < today;
    get diagnostics expired = row_count;

    -- Next periods that start today.
    update public.subscriptions set status = 'active'
     where library_id = l.id and status = 'upcoming' and start_date <= today;
    get diagnostics activated = row_count;

    -- Raise next period's fee a few days before the plan ends (same plan,
    -- same seat if it is still free). Students who left, paused or whose
    -- plan is set not to renew are skipped.
    for s in
      select sub.*
        from public.subscriptions sub
        join public.students st on st.id = sub.student_id and st.status = 'active' and st.deleted_at is null
       where sub.library_id = l.id and sub.status = 'active' and sub.auto_renew
         and sub.end_date between today and today + renew_days
         and not exists (
           select 1 from public.subscriptions nxt
            where nxt.student_id = sub.student_id and nxt.start_date > sub.end_date and nxt.status in ('upcoming', 'active'))
    loop
      -- Same deal as the period that is ending (custom terms stay custom).
      terms := private.next_terms(s.id);
      begin
        perform private.start_period(l.id, s.student_id, terms, s.seat_id, s.end_date + 1, s.billing_day,
                                     0, null, null, null, s.id);
      exception when exclusion_violation then
        perform private.start_period(l.id, s.student_id, terms, null, s.end_date + 1, s.billing_day,
                                     0, null, null, null, s.id);
      end;
      renewed := renewed + 1;
    end loop;
  end loop;
  return jsonb_build_object('renewed', renewed, 'expired', expired, 'activated', activated, 'resumed', resumed);
end;
$$;

create or replace function public.import_student(input jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  lib uuid := (input ->> 'library_id')::uuid;
  req uuid := nullif(input ->> 'request_id', '')::uuid;
  p public.plans;
  stu uuid;
  sub uuid;
  start_on date := (input ->> 'start_date')::date;
  next_start date;
  end_on date;
  today date;
  pending integer := greatest(0, coalesce((input ->> 'pending_paise')::int, 0));
  st public.subscription_status;
begin
  if not private.is_member(lib) then
    raise exception 'NOT_A_MEMBER' using errcode = '42501';
  end if;
  if req is not null and not exists (
    select 1 from public.join_requests r where r.id = req and r.library_id = lib and r.status = 'pending' for update
  ) then
    raise exception 'REQUEST_DONE' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.students s where s.library_id = lib and s.phone = input ->> 'phone' and s.deleted_at is null) then
    raise exception 'PHONE_EXISTS' using errcode = '23505';
  end if;
  select * into p from public.plans where id = (input ->> 'plan_id')::uuid and library_id = lib;
  if p.id is null then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if pending > p.price_paise then
    raise exception 'OVERPAYMENT' using errcode = '22023';
  end if;

  today := private.library_today(lib);
  next_start := case when p.duration_months is not null
                     then private.add_months_on_billing_day(start_on, p.duration_months, extract(day from start_on)::int)
                     else start_on + p.duration_days end;
  end_on := next_start - 1;
  st := case when end_on < today then 'expired' when start_on > today then 'upcoming' else 'active' end;

  insert into public.students (library_id, name, phone, gender, exam_target, joined_on, status, source)
  values (lib, trim(input ->> 'name'), input ->> 'phone', nullif(input ->> 'gender', '')::public.gender,
          nullif(trim(coalesce(input ->> 'exam_target', '')), ''), start_on, 'active', 'walk_in')
  returning id into stu;

  insert into public.subscriptions (library_id, student_id, plan_id, seat_id, shift_id, shift_ids, shift_minutes, time_blocks,
                                    duration_months, duration_days, start_date, end_date, billing_day, price_paise, status)
  values (lib, stu, p.id, case when st = 'expired' then null else nullif(input ->> 'seat_id', '')::uuid end,
          p.shift_id, p.shift_ids, 'empty', p.time_blocks, p.duration_months, p.duration_days,
          start_on, end_on, extract(day from start_on)::int, p.price_paise, st)
  returning id into sub;

  -- What they paid before the app is an opening amount, not a payment today.
  insert into public.invoices (library_id, student_id, subscription_id, amount_due_paise, opening_paid_paise,
                               amount_paid_paise, due_date, period_start, period_end, status, note)
  values (lib, stu, sub, p.price_paise, p.price_paise - pending, p.price_paise - pending, start_on, start_on, end_on,
          (case when pending = 0 then 'paid' when pending < p.price_paise then 'partial' else 'due' end)::public.invoice_status,
          'Before LibraryOS');

  if req is not null then
    update public.join_requests set status = 'approved', student_id = stu, reviewed_by = auth.uid(), reviewed_at = now()
     where id = req;
  end if;

  return jsonb_build_object('student_id', stu, 'subscription_id', sub, 'start_date', start_on, 'end_date', end_on, 'status', st);
end;
$$;

create or replace function public.today_summary(lib uuid, on_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  can_money boolean;
  day_start timestamptz;
  day_end timestamptz;
  tz text;
  result jsonb;
begin
  if not private.is_member(lib) then
    raise exception 'NOT_A_MEMBER' using errcode = '42501';
  end if;
  can_money := private.has_perm(lib, 'can_see_earnings');
  select l.timezone into tz from public.libraries l where l.id = lib;
  day_start := (on_date::timestamp at time zone tz);
  day_end := ((on_date + 1)::timestamp at time zone tz);

  with
  collected as (
    select coalesce(sum(p.amount_paise), 0) as paise, count(*) filter (where p.amount_paise > 0) as n
    from public.payments p
    where p.library_id = lib and p.received_at >= day_start and p.received_at < day_end
  ),
  open_invoices as (
    select i.*, i.amount_due_paise - i.amount_paid_paise as owed
    from public.invoices i
    join public.students s on s.id = i.student_id and s.deleted_at is null and s.status <> 'left'
    where i.library_id = lib and i.status in ('due', 'partial')
      and (i.snoozed_until is null or i.snoozed_until <= on_date)
  ),
  overdue as (
    select coalesce(sum(owed), 0) as paise, count(distinct student_id) as n
    from open_invoices where due_date < on_date
  ),
  due_week as (
    select coalesce(sum(owed), 0) as paise, count(distinct student_id) as n
    from open_invoices where due_date between on_date and on_date + 6
  ),
  -- Plans ending in the next 7 days with no follow-on plan yet.
  ending as (
    select count(*) as n, coalesce(sum(sub.price_paise - sub.discount_paise), 0) as paise
    from public.subscriptions sub
    join public.students s on s.id = sub.student_id and s.deleted_at is null and s.status = 'active'
    where sub.library_id = lib and sub.status = 'active'
      and sub.end_date between on_date and on_date + 6
      and not exists (
        select 1 from public.subscriptions nxt
        where nxt.renewed_from_id = sub.id or (nxt.student_id = sub.student_id and nxt.start_date > sub.end_date
              and nxt.status in ('upcoming', 'active')))
  ),
  base_shifts as (
    select sh.id, sh.name, sh.minutes, sh.sort_order, sh.is_full_day
    from public.shifts sh where sh.library_id = lib and sh.is_active
  ),
  active_seats as (
    select st.id from public.seats st where st.library_id = lib and st.is_active
  ),
  busy as (
    select sub.seat_id, sub.time_blocks
    from public.subscriptions sub
    where sub.library_id = lib and sub.seat_id is not null
      and sub.status in ('active', 'paused', 'upcoming')
      and sub.active_dates @> on_date
  ),
  free_by_shift as (
    select bs.id, bs.name, bs.sort_order, bs.is_full_day,
           (select count(*) from active_seats) as total,
           (select count(*) from active_seats a
             where not exists (select 1 from busy b where b.seat_id = a.id and b.time_blocks && bs.minutes)) as free
    from base_shifts bs
  ),
  in_now as (
    select count(*) as n from public.attendance a
    where a.library_id = lib and a.check_out_at is null and a.check_in_at >= day_start
  )
  select jsonb_build_object(
    'can_see_money', can_money,
    'collected_today', case when can_money then (select paise from collected) end,
    'payments_today', (select n from collected),
    'overdue_paise', case when can_money then (select paise from overdue) end,
    'overdue_students', (select n from overdue),
    'due_week_paise', case when can_money then (select paise from due_week) + (select paise from ending) end,
    'due_week_students', (select n from due_week) + (select n from ending),
    'ending_week', (select n from ending),
    'in_library_now', (select n from in_now),
    'active_students', (select count(*) from public.students s where s.library_id = lib and s.status = 'active' and s.deleted_at is null),
    'seats', coalesce((
      select jsonb_agg(jsonb_build_object('shift_id', f.id, 'name', f.name, 'free', f.free, 'total', f.total, 'full_day', f.is_full_day)
                       order by f.sort_order)
      from free_by_shift f), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

create or replace function public.get_receipt(token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'library_name', l.name,
    'city', l.city,
    'address', l.address,
    'whatsapp_number', l.whatsapp_number,
    'brand_color', l.brand_color,
    'receipt_number', p.receipt_number,
    'amount_paise', p.amount_paise,
    'method', p.method,
    'reference', p.reference,
    'received_at', p.received_at,
    'timezone', l.timezone,
    'student_name', s.name,
    'phone_last4', right(s.phone, 4),
    'plan_name', pl.name,
    'period_start', i.period_start,
    'period_end', i.period_end,
    'seat_label', se.label,
    'shift_name', private.time_label(sub.shift_ids, sub.time_blocks),
    'invoice_due_paise', i.amount_due_paise,
    'invoice_paid_paise', i.amount_paid_paise,
    'received_by', (select m.display_name from public.memberships m where m.library_id = l.id and m.user_id = p.received_by limit 1),
    'reversed', exists (select 1 from public.payments r where r.reverses_payment_id = p.id)
  )
  from public.payments p
  join public.libraries l on l.id = p.library_id
  join public.invoices i on i.id = p.invoice_id
  join public.students s on s.id = p.student_id
  left join public.subscriptions sub on sub.id = i.subscription_id
  left join public.plans pl on pl.id = sub.plan_id
  left join public.seats se on se.id = sub.seat_id
  where p.receipt_token = token and p.amount_paise > 0;
$$;

-- Same rule as before: private helpers are callable only through the app's own functions.
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke all on function public.get_receipt(text) from public;
grant execute on function public.get_receipt(text) to anon, authenticated;
