-- QR form papers: parent's number, photo, Aadhaar; copied to the student on approval.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, phone, aud, role) values ('00000000-0000-0000-0000-0000000000c1', '918700000001', 'authenticated', 'authenticated');
insert into public.libraries (id, name, slug, join_code) values ('10000000-0000-0000-0000-0000000000c1', 'Lib P', 'lib-p-papers', 'papers1234');
insert into public.memberships (library_id, phone, display_name, role) values ('10000000-0000-0000-0000-0000000000c1', '+918700000001', 'Owner', 'owner');
insert into public.plans (id, library_id, name, duration_months, price_paise, time_blocks) values
  ('30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'Own hours', 1, 50000, '{[480,720)}');

-- ---------------------------------------------------------------- student (not logged in)
set local role anon;
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('student-files', 'join/papers1234/photo-1.webp') $$,
  'a student can upload a photo through a valid join link');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('student-files', 'join/wrongcode/photo-2.webp') $$,
  '42501', null, 'but not through a wrong link');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('student-files', '10000000-0000-0000-0000-0000000000c1/photo-3.webp') $$,
  '42501', null, 'and never into the library''s own folder');
reset role;
insert into storage.objects (bucket_id, name) values ('student-files', 'join/papers1234/id-1.webp');
set local role anon;
select lives_ok($$ select public.submit_join_request('papers1234', jsonb_build_object(
  'name', 'Paper Kid', 'phone', '+919870000001', 'guardian_phone', '+919870000009',
  'photo_path', 'join/papers1234/photo-1.webp', 'id_proof_path', 'join/papers1234/id-1.webp')) $$, 'request with papers');
select lives_ok($$ select public.submit_join_request('papers1234', jsonb_build_object(
  'name', 'Sneaky', 'phone', '+919870000002', 'photo_path', 'join/othercode/photo-1.webp')) $$, 'a file from another link is ignored, not an error');
reset role;
select is((select photo_path from public.join_requests where phone = '+919870000002'), null, 'other library''s file not attached');

-- ---------------------------------------------------------------- owner approves
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*)::int from storage.objects where name = 'join/papers1234/photo-1.webp'), 1, 'owner can see the photo the student sent');
select public.import_student(jsonb_build_object(
  'library_id', '10000000-0000-0000-0000-0000000000c1',
  'request_id', (select id from public.join_requests where phone = '+919870000001'),
  'name', 'Paper Kid', 'phone', '+919870000001', 'start_date', current_date, 'plan_id', '30000000-0000-0000-0000-0000000000c1'));
select is((select guardian_phone || ' ' || photo_path || ' ' || id_proof_path from public.students where phone = '+919870000001'),
  '+919870000009 join/papers1234/photo-1.webp join/papers1234/id-1.webp', 'approval copies the papers to the student');

select * from finish();
rollback;
