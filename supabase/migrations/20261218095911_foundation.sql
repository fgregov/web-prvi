-- Foundation: extensions, the app_server role and helper functions used by RLS policies.
-- Helper functions are plpgsql so that they can be created before the tables they read.

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

-- app_server: role used by server-side code via withUser(). It inherits `authenticated`
-- (read policies, auth.uid()) and is the only non-admin role with write grants.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_server') then
    create role app_server nologin inherit;
  end if;
end
$$;
grant authenticated to app_server;
grant app_server to postgres;
grant usage on schema public to app_server;
grant usage on schema extensions to app_server;

--> statement-breakpoint
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

--> statement-breakpoint
create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.deleted_at is null
  );
end;
$$;

--> statement-breakpoint
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if a is null or b is null then
    return false;
  end if;
  return exists (
    select 1 from public.blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b) or (bl.blocker_id = b and bl.blocked_id = a)
  );
end;
$$;

--> statement-breakpoint
create or replace function public.is_guardian_of(member uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.family_members f
    where f.guardian_id = auth.uid() and f.member_profile_id = member
  );
end;
$$;

--> statement-breakpoint
create or replace function public.is_ride_driver(ride uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (select 1 from public.rides r where r.id = ride and r.driver_id = auth.uid());
end;
$$;

--> statement-breakpoint
create or replace function public.is_conversation_participant(conv uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  return exists (
    select 1 from public.conversations c
    where c.id = conv
      and (
        c.driver_id = me
        or c.passenger_id = me
        or exists (
          select 1 from public.family_members f
          where f.guardian_id = me and f.member_profile_id = c.passenger_id
        )
      )
  );
end;
$$;

--> statement-breakpoint
-- Sending (as opposed to reading) is limited to the driver and the passenger, while the
-- conversation is not locked and neither side has blocked the other.
create or replace function public.can_send_message(conv uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  return exists (
    select 1 from public.conversations c
    where c.id = conv
      and (c.driver_id = me or c.passenger_id = me)
      and c.locked_at is null
      and not public.is_blocked_between(c.driver_id, c.passenger_id)
  );
end;
$$;
