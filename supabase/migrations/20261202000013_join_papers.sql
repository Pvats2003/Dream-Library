-- QR form papers: the student adds a parent's number, their photo and a photo
-- of their Aadhaar card from their own phone (not logged in). On approval
-- they become the student's papers.
--
-- Uploads from the QR form go to student-files/join/<join code>/<file>.
-- Anyone with a valid join link may ADD a file there (5 MB images only, no
-- reading, changing or deleting). Staff can read such a file only when it is
-- attached to a request or student of their own library.

alter table public.join_requests
  add column guardian_phone text check (guardian_phone is null or guardian_phone ~ '^\+91[6-9][0-9]{9}$'),
  add column photo_path text check (photo_path is null or photo_path like 'join/%'),
  add column id_proof_path text check (id_proof_path is null or id_proof_path like 'join/%');

-- Is this the library's current join code? (Used by the upload rule below.)
create or replace function public.join_code_ok(code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.libraries where join_code = lower(code));
$$;
revoke all on function public.join_code_ok(text) from public;
grant execute on function public.join_code_ok(text) to anon, authenticated;

-- The library a file's folder belongs to, or null (never errors on odd names).
create or replace function private.folder_library(object_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  f text := (storage.foldername(object_name))[1];
begin
  if f ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return f::uuid;
  end if;
  return null;
end;
$$;

-- Library folders: same rules as before, written so other folders can't break them.
drop policy if exists student_files_read on storage.objects;
drop policy if exists student_files_write on storage.objects;
drop policy if exists student_files_update on storage.objects;
create policy student_files_read on storage.objects for select to authenticated
  using (bucket_id = 'student-files' and private.is_member(private.folder_library(name)));
create policy student_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'student-files' and private.is_member(private.folder_library(name)));
create policy student_files_update on storage.objects for update to authenticated
  using (bucket_id = 'student-files' and private.is_member(private.folder_library(name)));

-- QR form uploads.
create policy student_files_join_add on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'student-files'
    and (storage.foldername(name))[1] = 'join'
    and public.join_code_ok((storage.foldername(name))[2])
  );
create policy student_files_join_read on storage.objects for select to authenticated
  using (
    bucket_id = 'student-files'
    and (storage.foldername(name))[1] = 'join'
    and (
      exists (select 1 from public.join_requests r
               where (r.photo_path = storage.objects.name or r.id_proof_path = storage.objects.name)
                 and private.is_member(r.library_id))
      or exists (select 1 from public.students s
                  where (s.photo_path = storage.objects.name or s.id_proof_path = storage.objects.name)
                    and private.is_member(s.library_id))
    )
  );

-- Requests now carry the papers.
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
  folder text := 'join/' || lower(trim(code)) || '/';
  guardian text := nullif(input ->> 'guardian_phone', '');
  photo text := nullif(input ->> 'photo_path', '');
  idp text := nullif(input ->> 'id_proof_path', '');
begin
  select l.id into lib from public.libraries l where l.join_code = lower(trim(code));
  if lib is null then
    raise exception 'BAD_LINK' using errcode = 'P0002';
  end if;
  if length(nm) not between 1 and 80 or ph is null or ph !~ '^\+91[6-9][0-9]{9}$'
     or (guardian is not null and guardian !~ '^\+91[6-9][0-9]{9}$') then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  -- Only files sent through this library's own link.
  if photo is not null and (photo not like folder || '%' or not exists (select 1 from storage.objects o where o.bucket_id = 'student-files' and o.name = photo)) then
    photo := null;
  end if;
  if idp is not null and (idp not like folder || '%' or not exists (select 1 from storage.objects o where o.bucket_id = 'student-files' and o.name = idp)) then
    idp := null;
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
      exam_target = nullif(trim(coalesce(input ->> 'exam_target', '')), ''),
      guardian_phone = coalesce(guardian, guardian_phone),
      photo_path = coalesce(photo, photo_path),
      id_proof_path = coalesce(idp, id_proof_path)
    where id = existing;
  else
    insert into public.join_requests (library_id, name, phone, gender, shift_id, shift_ids, seat_label, last_paid_on, exam_target,
                                      guardian_phone, photo_path, id_proof_path)
    values (lib, nm, ph, nullif(input ->> 'gender', '')::public.gender, ids[1], ids,
            nullif(upper(trim(coalesce(input ->> 'seat_label', ''))), ''), paid,
            nullif(trim(coalesce(input ->> 'exam_target', '')), ''),
            guardian, photo, idp);
  end if;
end;
$$;

-- On approval, the request's papers become the student's.
create or replace function private.copy_request_papers()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status <> 'approved' and new.student_id is not null then
    update public.students s set
      guardian_phone = coalesce(s.guardian_phone, new.guardian_phone),
      photo_path = coalesce(s.photo_path, new.photo_path),
      id_proof_path = coalesce(s.id_proof_path, new.id_proof_path)
    where s.id = new.student_id and s.library_id = new.library_id;
  end if;
  return new;
end;
$$;

create trigger copy_request_papers
  after update of status on public.join_requests
  for each row execute function private.copy_request_papers();

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
