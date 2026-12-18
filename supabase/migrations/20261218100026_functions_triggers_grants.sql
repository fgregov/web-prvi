-- Settings defaults, triggers, the public_profiles view, booking functions, grants and
-- realtime publication. Error messages raised here are stable keys mapped to Croatian
-- texts in lib/db-errors.ts.

-- ---------------------------------------------------------------------------
-- Default business settings (editable by admins; never hard-coded in the app)
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('cost_per_km_cents', '15'),
  ('price_rounding_cents', '10'),
  ('max_route_km', '60'),
  ('max_rides_per_driver_per_day', '10'),
  ('publish_min_lead_minutes', '30'),
  ('publish_max_days_ahead', '60'),
  ('booking_close_minutes', '15'),
  ('manual_accept_deadline_before_departure_minutes', '120'),
  ('manual_accept_max_hours', '12'),
  ('free_cancellation_minutes', '120'),
  ('no_show_threshold', '3'),
  ('no_show_window_days', '30'),
  ('no_show_ban_days', '7'),
  ('search_radius_km', '3'),
  ('min_ratings_to_show', '3'),
  ('review_window_days', '7'),
  ('chat_lock_hours', '48'),
  ('share_link_hours_after_arrival', '2'),
  ('quiet_hours', '{"start": "22:00", "end": "06:00"}'),
  ('materialize_days_ahead', '14')
on conflict (key) do nothing;

--> statement-breakpoint
create or replace function public.setting_int(k text, fallback integer)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  select s.value into v from public.app_settings s where s.key = k;
  if v is null or jsonb_typeof(v) <> 'number' then
    return fallback;
  end if;
  return (v #>> '{}')::integer;
end;
$$;

-- ---------------------------------------------------------------------------
-- updated_at on every table that has the column
-- ---------------------------------------------------------------------------
--> statement-breakpoint
do $$
declare
  t record;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb
      on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'updated_at'
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t.table_name
    );
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Profiles: created with the auth user; protected columns
-- ---------------------------------------------------------------------------
--> statement-breakpoint
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone_verified)
  values (new.id, new.phone_confirmed_at is not null)
  on conflict (id) do update set phone_verified = excluded.phone_verified;
  return new;
end;
$$;

--> statement-breakpoint
create trigger on_auth_user_created
  after insert or update of phone_confirmed_at on auth.users
  for each row execute function public.handle_new_user();

--> statement-breakpoint
-- Users may edit their own profile, but not the fields maintained by the system.
-- current_user is the client role here; SECURITY DEFINER functions and admin code run
-- as the table owner and are not restricted.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated', 'app_server') and (
    new.role is distinct from old.role
    or new.is_driver is distinct from old.is_driver
    or new.is_minor is distinct from old.is_minor
    or new.phone_verified is distinct from old.phone_verified
    or new.rating_avg is distinct from old.rating_avg
    or new.rating_count is distinct from old.rating_count
    or new.rides_as_driver is distinct from old.rides_as_driver
    or new.rides_as_passenger is distinct from old.rides_as_passenger
    or new.no_show_count is distinct from old.no_show_count
    or new.late_cancel_count is distinct from old.late_cancel_count
    or new.booking_blocked_until is distinct from old.booking_blocked_until
    or new.blocked_until is distinct from old.blocked_until
    or new.deleted_at is distinct from old.deleted_at
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'forbidden_profile_update' using errcode = '42501';
  end if;
  return new;
end;
$$;

--> statement-breakpoint
create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

--> statement-breakpoint
-- The driver role unlocks when the user has an active vehicle.
create or replace function public.sync_driver_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := coalesce(new.owner_id, old.owner_id);
begin
  update public.profiles p
  set is_driver = exists (
    select 1 from public.vehicles v
    where v.owner_id = owner and v.is_active and v.deleted_at is null
  )
  where p.id = owner;
  return null;
end;
$$;

--> statement-breakpoint
create trigger sync_driver_flag
  after insert or update or delete on public.vehicles
  for each row execute function public.sync_driver_flag();

-- ---------------------------------------------------------------------------
-- Rides, bookings, messages, audit log guards
-- ---------------------------------------------------------------------------
--> statement-breakpoint
create or replace function public.guard_ride_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated', 'app_server') and (
    new.seats_available is distinct from old.seats_available
    or new.seats_total is distinct from old.seats_total
    or new.driver_id is distinct from old.driver_id
  ) then
    raise exception 'forbidden_ride_update' using errcode = '42501';
  end if;
  return new;
end;
$$;

--> statement-breakpoint
create trigger guard_ride_columns
  before update on public.rides
  for each row execute function public.guard_ride_columns();

--> statement-breakpoint
create or replace function public.prevent_own_ride_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.rides r where r.id = new.ride_id and r.driver_id = new.passenger_id) then
    raise exception 'own_ride' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

--> statement-breakpoint
create trigger prevent_own_ride_booking
  before insert or update of ride_id, passenger_id on public.bookings
  for each row execute function public.prevent_own_ride_booking();

--> statement-breakpoint
create or replace function public.guard_message_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated', 'app_server') and (
    new.body is distinct from old.body
    or new.sender_id is distinct from old.sender_id
    or new.conversation_id is distinct from old.conversation_id
    or new.quick_reply_key is distinct from old.quick_reply_key
    or new.deleted_at is distinct from old.deleted_at
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'forbidden_message_update' using errcode = '42501';
  end if;
  return new;
end;
$$;

--> statement-breakpoint
create trigger guard_message_update
  before update on public.messages
  for each row execute function public.guard_message_update();

--> statement-breakpoint
-- The audit log is append-only. The only allowed update is the FK action that clears
-- admin_id when an admin account is deleted.
create or replace function public.audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.admin_id is null
     and old.admin_id is not null
     and (to_jsonb(new) - 'admin_id' - 'updated_at') = (to_jsonb(old) - 'admin_id' - 'updated_at') then
    return new;
  end if;
  raise exception 'audit_log_append_only' using errcode = '42501';
end;
$$;

--> statement-breakpoint
create trigger audit_log_append_only
  before update or delete on public.admin_audit_log
  for each row execute function public.audit_log_append_only();

-- ---------------------------------------------------------------------------
-- Public profile view (definer rights, filtered)
-- ---------------------------------------------------------------------------
--> statement-breakpoint
create view public.public_profiles with (security_barrier = true) as
select
  p.id,
  p.first_name,
  p.last_name,
  p.avatar_url,
  p.bio,
  p.home_place_id,
  p.phone_verified,
  p.is_driver,
  case when p.rating_count >= public.setting_int('min_ratings_to_show', 3) then p.rating_avg end as rating_avg,
  p.rating_count,
  p.rides_as_driver,
  p.rides_as_passenger,
  p.created_at
from public.profiles p
where p.deleted_at is null
  and auth.uid() is not null
  and not public.is_blocked_between(auth.uid(), p.id);

-- ---------------------------------------------------------------------------
-- Booking: seats are taken in one transaction with the ride row locked
-- ---------------------------------------------------------------------------
--> statement-breakpoint
create or replace function public.create_booking(
  p_ride_id uuid,
  p_seats integer,
  p_pickup_idx smallint,
  p_dropoff_idx smallint,
  p_price_cents integer,
  p_passenger_id uuid default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  passenger uuid := coalesce(p_passenger_id, auth.uid());
  ride public.rides;
  prof public.profiles;
  last_idx smallint;
  needs_guardian boolean := false;
  new_status public.booking_status;
  deadline timestamptz;
  result public.bookings;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if passenger <> me and not public.is_guardian_of(passenger) then
    raise exception 'not_guardian' using errcode = '42501';
  end if;

  -- Serialises concurrent bookings of the same ride.
  select * into ride from public.rides r where r.id = p_ride_id for update;
  if not found then
    raise exception 'ride_not_found' using errcode = 'P0001';
  end if;
  if ride.driver_id = passenger then
    raise exception 'own_ride' using errcode = 'P0001';
  end if;
  if ride.status <> 'scheduled' then
    raise exception 'ride_not_bookable' using errcode = 'P0001';
  end if;
  if ride.departure_at - make_interval(mins => public.setting_int('booking_close_minutes', 15)) <= now() then
    raise exception 'booking_closed' using errcode = 'P0001';
  end if;
  if public.is_blocked_between(ride.driver_id, passenger) then
    raise exception 'blocked' using errcode = 'P0001';
  end if;

  select * into prof from public.profiles p where p.id = passenger;
  if prof.deleted_at is not null or (prof.blocked_until is not null and prof.blocked_until > now()) then
    raise exception 'account_blocked' using errcode = 'P0001';
  end if;
  if prof.booking_blocked_until is not null and prof.booking_blocked_until > now() then
    raise exception 'booking_blocked' using errcode = 'P0001';
  end if;

  if p_seats is null or p_seats < 1 or p_seats > ride.seats_available then
    raise exception 'no_seats' using errcode = 'P0001';
  end if;

  select max(rp.idx) into last_idx from public.ride_points rp where rp.ride_id = ride.id;
  if last_idx is null or p_pickup_idx < 0 or p_dropoff_idx > last_idx or p_pickup_idx >= p_dropoff_idx then
    raise exception 'invalid_stops' using errcode = 'P0001';
  end if;

  -- The server computes the (proportional) price; the database enforces the cap.
  if p_price_cents is null or p_price_cents < 0 or p_price_cents > ride.price_per_seat_cents * p_seats then
    raise exception 'invalid_price' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.ride_id = ride.id and b.passenger_id = passenger
      and b.status in ('awaiting_guardian', 'pending', 'confirmed')
  ) then
    raise exception 'already_booked' using errcode = 'P0001';
  end if;

  -- A minor booking on their own needs the guardian's approval first.
  if passenger = me and prof.is_minor then
    needs_guardian := exists (
      select 1 from public.family_members f where f.member_profile_id = passenger and f.requires_approval
    );
  end if;

  if needs_guardian then
    new_status := 'awaiting_guardian';
  elsif ride.auto_accept then
    new_status := 'confirmed';
  else
    new_status := 'pending';
  end if;

  if new_status in ('pending', 'awaiting_guardian') then
    deadline := least(
      ride.departure_at - make_interval(mins => public.setting_int('manual_accept_deadline_before_departure_minutes', 120)),
      now() + make_interval(hours => public.setting_int('manual_accept_max_hours', 12))
    );
    if deadline <= now() then
      deadline := ride.departure_at - make_interval(mins => public.setting_int('booking_close_minutes', 15));
    end if;
  end if;

  -- Pending requests hold their seats too (see DECISIONS.md).
  update public.rides set seats_available = seats_available - p_seats where id = ride.id;

  insert into public.bookings (
    ride_id, passenger_id, booked_by_id, seats, pickup_point_idx, dropoff_point_idx,
    price_cents, status, expires_at, guardian_approved_at
  ) values (
    ride.id, passenger, me, p_seats, p_pickup_idx, p_dropoff_idx,
    p_price_cents, new_status, deadline, case when passenger <> me then now() end
  )
  returning * into result;

  insert into public.conversations (ride_id, driver_id, passenger_id)
  values (ride.id, ride.driver_id, passenger)
  on conflict (ride_id, passenger_id) do nothing;

  return result;
end;
$$;

--> statement-breakpoint
-- Exact pickup point, driver's phone and plate: only for a confirmed booking.
create or replace function public.get_booking_contact(p_booking_id uuid)
returns table (driver_phone text, vehicle_plate text, pickup_name text, pickup_lng double precision, pickup_lat double precision)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  return query
  select
    u.phone::text,
    vp.plate,
    rp.name,
    extensions.st_x(rp.location::extensions.geometry),
    extensions.st_y(rp.location::extensions.geometry)
  from public.bookings b
  join public.rides r on r.id = b.ride_id
  join auth.users u on u.id = r.driver_id
  left join public.vehicle_plates vp on vp.vehicle_id = r.vehicle_id
  left join public.ride_points rp on rp.ride_id = r.id and rp.idx = b.pickup_point_idx
  where b.id = p_booking_id
    and b.status = 'confirmed'
    and me is not null
    and (b.passenger_id = me or b.booked_by_id = me or public.is_guardian_of(b.passenger_id));
end;
$$;

--> statement-breakpoint
-- Fixed-window rate limiter. Returns true when the call is allowed.
create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  c integer;
begin
  insert into public.rate_limit_buckets as b (key, window_start, count)
  values (p_key, ws, 1)
  on conflict (key, window_start) do update set count = b.count + 1
  returning b.count into c;
  return c <= p_limit;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Supabase grants everything to anon/authenticated by default; we start from
-- nothing and allow reads only where RLS policies exist. Writes: app_server only.
-- ---------------------------------------------------------------------------
--> statement-breakpoint
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

--> statement-breakpoint
grant select on public.places, public.stops, public.legal_documents to anon;

grant select on
  public.places, public.stops, public.legal_documents,
  public.profiles, public.family_members, public.vehicles, public.vehicle_plates,
  public.ride_series, public.rides, public.ride_points,
  public.bookings, public.standing_bookings,
  public.conversations, public.messages, public.reviews,
  public.saved_routes, public.notifications, public.push_subscriptions, public.notification_settings,
  public.reports, public.blocks, public.share_links,
  public.public_profiles
to authenticated;

grant select on public.app_settings to app_server;
grant update (first_name, last_name, avatar_url, bio, home_place_id, terms_version, terms_accepted_at,
  privacy_version, adult_confirmed_at, deletion_requested_at) on public.profiles to app_server;
grant insert, update, delete on
  public.family_members, public.vehicles, public.vehicle_plates,
  public.ride_series, public.rides, public.ride_points,
  public.saved_routes, public.push_subscriptions, public.notification_settings,
  public.share_links
to app_server;
grant insert on public.messages, public.reports, public.blocks to app_server;
grant update (read_at) on public.messages, public.notifications to app_server;
grant delete on public.blocks to app_server;

--> statement-breakpoint
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function
  public.is_blocked_between(uuid, uuid),
  public.is_guardian_of(uuid),
  public.is_ride_driver(uuid),
  public.is_conversation_participant(uuid),
  public.can_send_message(uuid),
  public.setting_int(text, integer)
to authenticated;
grant execute on function
  public.create_booking(uuid, integer, smallint, smallint, integer, uuid),
  public.get_booking_contact(uuid),
  public.consume_rate_limit(text, integer, integer)
to app_server;

-- ---------------------------------------------------------------------------
-- Realtime (chat, booking status, notification badge). RLS applies to subscribers.
-- ---------------------------------------------------------------------------
--> statement-breakpoint
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.bookings, public.notifications;
  end if;
end
$$;
