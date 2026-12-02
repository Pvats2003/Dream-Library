-- हिसाब: month by month, money in (fees collected, after any reversals),
-- money out (expenses by category) and how many students were on a plan.
-- Deposits are left out: they are held to be returned, not earned.
-- Only for people allowed to see earnings.

create or replace function public.money_report(lib uuid, months int default 6)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  tz text;
  first_month date;
  result jsonb;
begin
  if not private.has_perm(lib, 'can_see_earnings') then
    raise exception 'NO_PERMISSION' using errcode = '42501';
  end if;
  select timezone into tz from public.libraries where id = lib;
  first_month := (date_trunc('month', private.library_today(lib)) - make_interval(months => greatest(1, least(months, 24)) - 1))::date;

  with m as (
    select g::date as start, (g + interval '1 month')::date as next
    from generate_series(first_month, date_trunc('month', private.library_today(lib)), interval '1 month') g
  ),
  paid as (
    select date_trunc('month', p.received_at at time zone tz)::date as month, sum(p.amount_paise)::bigint as total
    from public.payments p
    where p.library_id = lib and p.received_at >= (first_month::timestamp at time zone tz)
    group by 1
  ),
  spent as (
    select date_trunc('month', e.spent_on)::date as month, e.category::text as category, sum(e.amount_paise)::bigint as total
    from public.expenses e
    where e.library_id = lib and e.deleted_at is null and e.spent_on >= first_month
    group by 1, 2
  )
  select jsonb_build_object(
    'today', private.library_today(lib),
    'months', coalesce(jsonb_agg(jsonb_build_object(
      'month', m.start,
      'collected_paise', coalesce((select total from paid where paid.month = m.start), 0),
      'expenses_paise', coalesce((select sum(total) from spent where spent.month = m.start), 0),
      'by_category', coalesce((select jsonb_object_agg(category, total) from spent where spent.month = m.start), '{}'::jsonb),
      'students', (select count(distinct s.student_id) from public.subscriptions s
                    where s.library_id = lib and s.status <> 'cancelled'
                      and s.start_date < m.next and s.end_date >= m.start)
    ) order by m.start), '[]'::jsonb)
  ) into result
  from m;
  return result;
end;
$$;

grant execute on function public.money_report(uuid, int) to authenticated;
revoke execute on function public.money_report(uuid, int) from anon, public;
