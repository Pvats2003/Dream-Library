-- Google (Gmail) login: staff can be invited by Gmail as well as by phone.
-- A login is linked to an invite by matching phone OR email, both when the
-- login is created and when the invite is created later.

alter table public.memberships alter column phone drop not null;
alter table public.memberships
  add column email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and email = lower(email)),
  add constraint memberships_phone_or_email check (phone is not null or email is not null);
create unique index memberships_library_email_idx on public.memberships (library_id, email) where email is not null;

alter table public.profiles add column email text;

-- New login → profile, and link any invites waiting for this phone or Gmail.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text := case when new.phone is null or new.phone = '' then null
                          else '+' || ltrim(new.phone, '+') end;
  mail text := nullif(lower(trim(new.email)), '');
begin
  insert into public.profiles (id, phone, email)
  values (new.id, normalized, mail)
  on conflict (id) do nothing;

  if normalized is not null then
    update public.memberships
       set user_id = new.id
     where phone = normalized and user_id is null;
    -- Student portal (phase 5): link student records by phone.
    update public.students
       set user_id = new.id
     where phone = normalized and user_id is null and deleted_at is null;
  end if;
  if mail is not null then
    update public.memberships
       set user_id = new.id
     where email = mail and user_id is null;
  end if;
  return new;
end;
$$;

-- Google logins can confirm their email a moment after the account row is
-- made; link then too.
create or replace function private.handle_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  mail text := nullif(lower(trim(new.email)), '');
begin
  if mail is not null and mail is distinct from nullif(lower(trim(old.email)), '') then
    update public.profiles set email = mail where id = new.id;
    update public.memberships set user_id = new.id where email = mail and user_id is null;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.handle_user_email();

-- Role defaults + link to an existing login with the same phone or Gmail.
create or replace function private.membership_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.permissions := private.default_permissions(new.role) || coalesce(new.permissions, '{}'::jsonb);
  if new.email is not null then
    new.email := lower(trim(new.email));
  end if;
  if new.user_id is null and new.phone is not null then
    select u.id into new.user_id
    from auth.users u
    where '+' || ltrim(u.phone, '+') = new.phone
    limit 1;
  end if;
  if new.user_id is null and new.email is not null then
    select u.id into new.user_id
    from auth.users u
    where lower(u.email) = new.email
    limit 1;
  end if;
  return new;
end;
$$;

revoke all on function private.handle_user_email() from public, anon, authenticated;
