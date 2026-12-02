-- Gmail invites: a Google login finds its library, in either order.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.libraries (id, name, slug, join_code) values ('10000000-0000-0000-0000-0000000000f1', 'Lib G', 'lib-g-google', 'google1234');
insert into auth.users (id, phone, aud, role) values ('00000000-0000-0000-0000-0000000000f1', '918400000001', 'authenticated', 'authenticated');
insert into public.memberships (library_id, phone, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', '+918400000001', 'Owner', 'owner');

-- Invite first, then the Google login arrives.
insert into public.memberships (library_id, email, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', 'Friend.Owner@Gmail.com', 'Friend', 'owner');
select is((select email from public.memberships where display_name = 'Friend'), 'friend.owner@gmail.com', 'Gmail is stored in small letters');
select is((select user_id from public.memberships where display_name = 'Friend'), null, 'waits for the login');
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000000f2', 'friend.owner@gmail.com', 'authenticated', 'authenticated');
select is((select user_id from public.memberships where display_name = 'Friend'), '00000000-0000-0000-0000-0000000000f2'::uuid, 'Google login links to the Gmail invite');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'), 'friend.owner@gmail.com', 'profile keeps the Gmail');

-- Login first, invite later.
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000000f3', 'desk.person@gmail.com', 'authenticated', 'authenticated');
insert into public.memberships (library_id, email, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', 'desk.person@gmail.com', 'Desk', 'desk');
select is((select user_id from public.memberships where display_name = 'Desk'), '00000000-0000-0000-0000-0000000000f3'::uuid, 'an invite for an existing Google login links straight away');

-- Email confirmed after the account row was made.
insert into public.memberships (library_id, email, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', 'late@gmail.com', 'Late', 'desk');
insert into auth.users (id, aud, role) values ('00000000-0000-0000-0000-0000000000f4', 'authenticated', 'authenticated');
update auth.users set email = 'late@gmail.com' where id = '00000000-0000-0000-0000-0000000000f4';
select is((select user_id from public.memberships where display_name = 'Late'), '00000000-0000-0000-0000-0000000000f4'::uuid, 'links when the Gmail arrives later');

select throws_ok($$ insert into public.memberships (library_id, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', 'Nobody', 'desk') $$,
  '23514', null, 'an invite needs a phone or a Gmail');
select throws_ok($$ insert into public.memberships (library_id, email, display_name, role) values ('10000000-0000-0000-0000-0000000000f1', 'FRIEND.owner@gmail.com', 'Again', 'desk') $$,
  '23505', null, 'the same Gmail can''t be added twice');

select * from finish();
rollback;
