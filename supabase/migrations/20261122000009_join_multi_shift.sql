-- QR join form: a student can tick more than one shift (e.g. Morning +
-- Evening). When approving, the owner can use a ready-made plan or their own
-- terms (same rules as admitting).

alter table public.join_requests add column shift_ids uuid[] not null default '{}';
update public.join_requests set shift_ids = array[shift_id] where shift_id is not null;

-- Never reveals whether someone is already a student (privacy): every valid
-- request gets the same answer.
create or replace function public.submit_join_request(code text, input jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lib uuid;
  today date;
  ph text := input ->> 'phone';
  nm text := trim(coalesce(input ->> 'name', ''));
  ids uuid[];
  paid date := nullif(input ->> 'last_paid_on', '')::date;
  existing uuid;
begin
  select l.id into lib from public.libraries l where l.join_code = lower(trim(code));
  if lib is null then
    raise exception 'BAD_LINK' using errcode = 'P0002';
  end if;
  if length(nm) not between 1 and 80 or ph is null or ph !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'INVALID' using errcode = '22023';
  end if;

  -- Shifts they ticked (older forms send one shift_id). Unknown ids are dropped.
  select coalesce(array_agg(s.id order by s.start_min), '{}') into ids
    from public.shifts s
   where s.library_id = lib and s.is_active
     and s.id::text in (
       select jsonb_array_elements_text(coalesce(input -> 'shift_ids', '[]'))
       union select input ->> 'shift_id' where nullif(input ->> 'shift_id', '') is not null);

  today := private.library_today(lib);
  if paid is not null and (paid > today or paid < today - 400) then
    paid := null;
  end if;

  -- Limits against spam: 5 sends per number per day, 500 waiting per library.
  if (select count(*) from public.join_requests r
       where r.library_id = lib and r.phone = ph and r.created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.join_requests r where r.library_id = lib and r.status = 'pending') >= 500 then
    raise exception 'TOO_MANY' using errcode = '54000';
  end if;

  -- Sending again replaces their earlier waiting request.
  select r.id into existing from public.join_requests r
   where r.library_id = lib and r.phone = ph and r.status = 'pending'
   order by r.created_at desc limit 1;

  if existing is not null then
    update public.join_requests set
      name = nm,
      gender = nullif(input ->> 'gender', '')::public.gender,
      shift_id = ids[1],
      shift_ids = ids,
      seat_label = nullif(upper(trim(coalesce(input ->> 'seat_label', ''))), ''),
      last_paid_on = paid,
      exam_target = nullif(trim(coalesce(input ->> 'exam_target', '')), '')
    where id = existing;
  else
    insert into public.join_requests (library_id, name, phone, gender, shift_id, shift_ids, seat_label, last_paid_on, exam_target)
    values (lib, nm, ph, nullif(input ->> 'gender', '')::public.gender, ids[1], ids,
            nullif(upper(trim(coalesce(input ->> 'seat_label', ''))), ''), paid,
            nullif(trim(coalesce(input ->> 'exam_target', '')), ''));
  end if;
end;
$$;

-- Add an existing student (from a request or typed by hand).
-- input: name, phone, gender, exam_target, plan_id OR terms, seat_id,
-- start_date (when their current period began), pending_paise, request_id.
create or replace function public.import_student(input jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  lib uuid := (input ->> 'library_id')::uuid;
  req uuid := nullif(input ->> 'request_id', '')::uuid;
  terms jsonb;
  months int;
  days int;
  price integer;
  ids uuid[];
  blocks int4multirange;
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

  -- A ready-made plan, or the owner's own terms (needs discount permission).
  terms := private.requested_terms(lib, input);
  months := nullif(terms ->> 'months', '')::int;
  days := nullif(terms ->> 'days', '')::int;
  price := (terms ->> 'price_paise')::int;
  ids := array(select jsonb_array_elements_text(coalesce(terms -> 'shift_ids', '[]'))::uuid);
  if (months is null) = (days is null) or months not between 1 and 24 or days not between 1 and 366 then
    raise exception 'BAD_DURATION' using errcode = '22023';
  end if;
  if price is null or price < 0 then
    raise exception 'BAD_PRICE' using errcode = '22023';
  end if;
  if cardinality(ids) = 0 then
    blocks := private.blocks_from_json(terms -> 'blocks');
  end if;
  if pending > price then
    raise exception 'OVERPAYMENT' using errcode = '22023';
  end if;

  today := private.library_today(lib);
  next_start := case when months is not null
                     then private.add_months_on_billing_day(start_on, months, extract(day from start_on)::int)
                     else start_on + days end;
  end_on := next_start - 1;
  st := case when end_on < today then 'expired' when start_on > today then 'upcoming' else 'active' end;

  insert into public.students (library_id, name, phone, gender, exam_target, joined_on, status, source)
  values (lib, trim(input ->> 'name'), input ->> 'phone', nullif(input ->> 'gender', '')::public.gender,
          nullif(trim(coalesce(input ->> 'exam_target', '')), ''), start_on, 'active', 'walk_in')
  returning id into stu;

  insert into public.subscriptions (library_id, student_id, plan_id, seat_id, shift_ids, shift_minutes, time_blocks,
                                    duration_months, duration_days, is_custom, start_date, end_date, billing_day, price_paise, status)
  values (lib, stu, nullif(terms ->> 'plan_id', '')::uuid,
          case when st = 'expired' then null else nullif(input ->> 'seat_id', '')::uuid end,
          ids, 'empty', blocks, months, days, coalesce((terms ->> 'custom')::boolean, false),
          start_on, end_on, extract(day from start_on)::int, price, st)
  returning id into sub;

  -- What they paid before the app is an opening amount, not a payment today.
  insert into public.invoices (library_id, student_id, subscription_id, amount_due_paise, opening_paid_paise,
                               amount_paid_paise, due_date, period_start, period_end, status, note)
  values (lib, stu, sub, price, price - pending, price - pending, start_on, start_on, end_on,
          (case when pending = 0 then 'paid' when pending < price then 'partial' else 'due' end)::public.invoice_status,
          'Before LibraryOS');

  if req is not null then
    update public.join_requests set status = 'approved', student_id = stu, reviewed_by = auth.uid(), reviewed_at = now()
     where id = req;
  end if;

  return jsonb_build_object('student_id', stu, 'subscription_id', sub, 'start_date', start_on, 'end_date', end_on, 'status', st);
end;
$$;
