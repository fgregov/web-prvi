CREATE TYPE "public"."booking_status" AS ENUM('awaiting_guardian', 'pending', 'confirmed', 'rejected', 'expired', 'cancelled_by_passenger', 'cancelled_by_driver', 'completed', 'no_show');--> statement-breakpoint
CREATE TYPE "public"."legal_kind" AS ENUM('terms', 'privacy');--> statement-breakpoint
CREATE TYPE "public"."notification_event" AS ENUM('booking_new', 'booking_confirmed', 'booking_rejected', 'booking_cancelled', 'message_new', 'reminder', 'saved_route_match', 'review_request', 'guardian_approval', 'ride_started', 'ride_completed');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('inappropriate', 'dangerous_driving', 'fraud', 'overcharging', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'dismissed', 'warned', 'suspended', 'banned');--> statement-breakpoint
CREATE TYPE "public"."report_target" AS ENUM('user', 'ride', 'message');--> statement-breakpoint
CREATE TYPE "public"."ride_status" AS ENUM('scheduled', 'started', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."series_status" AS ENUM('active', 'paused', 'ended', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."standing_booking_status" AS ENUM('awaiting_guardian', 'pending', 'confirmed', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"municipality" text NOT NULL,
	"location" geography(Point,4326) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "places" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"location" geography(Point,4326) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stops" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "family_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guardian_id" uuid NOT NULL,
	"member_profile_id" uuid NOT NULL,
	"relationship" text NOT NULL,
	"requires_approval" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_members_not_self" CHECK ("family_members"."guardian_id" <> "family_members"."member_profile_id")
);
--> statement-breakpoint
ALTER TABLE "family_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"first_name" text,
	"last_name" text,
	"avatar_url" text,
	"bio" text,
	"home_place_id" uuid,
	"phone_verified" boolean DEFAULT false NOT NULL,
	"is_driver" boolean DEFAULT false NOT NULL,
	"is_minor" boolean DEFAULT false NOT NULL,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"rating_avg" numeric(3, 2),
	"rating_count" integer DEFAULT 0 NOT NULL,
	"rides_as_driver" integer DEFAULT 0 NOT NULL,
	"rides_as_passenger" integer DEFAULT 0 NOT NULL,
	"no_show_count" integer DEFAULT 0 NOT NULL,
	"late_cancel_count" integer DEFAULT 0 NOT NULL,
	"booking_blocked_until" timestamp with time zone,
	"terms_version" text,
	"terms_accepted_at" timestamp with time zone,
	"privacy_version" text,
	"adult_confirmed_at" timestamp with time zone,
	"blocked_until" timestamp with time zone,
	"deletion_requested_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_bio_length" CHECK (char_length("profiles"."bio") <= 300),
	CONSTRAINT "profiles_first_name_length" CHECK (char_length("profiles"."first_name") between 1 and 50),
	CONSTRAINT "profiles_last_name_length" CHECK (char_length("profiles"."last_name") between 1 and 50),
	CONSTRAINT "profiles_rating_range" CHECK ("profiles"."rating_avg" is null or "profiles"."rating_avg" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vehicle_plates" (
	"vehicle_id" uuid PRIMARY KEY NOT NULL,
	"plate" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicle_plates_length" CHECK (char_length("vehicle_plates"."plate") between 2 and 15)
);
--> statement-breakpoint
ALTER TABLE "vehicle_plates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"color" text NOT NULL,
	"seats" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_seats_range" CHECK ("vehicles"."seats" between 1 and 6)
);
--> statement-breakpoint
ALTER TABLE "vehicles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ride_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"idx" smallint NOT NULL,
	"name" text NOT NULL,
	"location" geography(Point,4326) NOT NULL,
	"stop_id" uuid,
	"eta_offset_min" integer DEFAULT 0 NOT NULL,
	"cum_distance_m" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ride_points_idx_range" CHECK ("ride_points"."idx" between 0 and 4),
	CONSTRAINT "ride_points_nonneg" CHECK ("ride_points"."eta_offset_min" >= 0 and "ride_points"."cum_distance_m" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ride_points" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ride_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"origin_name" text NOT NULL,
	"origin_location" geography(Point,4326) NOT NULL,
	"origin_stop_id" uuid,
	"destination_name" text NOT NULL,
	"destination_location" geography(Point,4326) NOT NULL,
	"destination_stop_id" uuid,
	"waypoints" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"departure_time" time NOT NULL,
	"duration_min" integer NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"seats" integer NOT NULL,
	"price_per_seat_cents" integer NOT NULL,
	"auto_accept" boolean DEFAULT false NOT NULL,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text,
	"status" "series_status" DEFAULT 'active' NOT NULL,
	"return_series_id" uuid,
	"distance_m" integer NOT NULL,
	"route_geometry" geography(LineString,4326),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ride_series_seats_range" CHECK ("ride_series"."seats" between 1 and 6),
	CONSTRAINT "ride_series_price_nonneg" CHECK ("ride_series"."price_per_seat_cents" >= 0),
	CONSTRAINT "ride_series_weekdays" CHECK (cardinality("ride_series"."weekdays") between 1 and 7 and "ride_series"."weekdays" <@ array[1,2,3,4,5,6,7]::smallint[]),
	CONSTRAINT "ride_series_dates" CHECK ("ride_series"."end_date" is null or "ride_series"."end_date" >= "ride_series"."start_date"),
	CONSTRAINT "ride_series_note_length" CHECK (char_length("ride_series"."note") <= 300),
	CONSTRAINT "ride_series_waypoints_max" CHECK (jsonb_array_length("ride_series"."waypoints") <= 3),
	CONSTRAINT "ride_series_distance_pos" CHECK ("ride_series"."distance_m" > 0),
	CONSTRAINT "ride_series_duration_pos" CHECK ("ride_series"."duration_min" > 0)
);
--> statement-breakpoint
ALTER TABLE "ride_series" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"series_id" uuid,
	"occurrence_date" date,
	"is_modified" boolean DEFAULT false NOT NULL,
	"driver_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"departure_at" timestamp with time zone NOT NULL,
	"arrival_at" timestamp with time zone NOT NULL,
	"origin_name" text NOT NULL,
	"origin_location" geography(Point,4326) NOT NULL,
	"destination_name" text NOT NULL,
	"destination_location" geography(Point,4326) NOT NULL,
	"route_geometry" geography(LineString,4326),
	"distance_m" integer NOT NULL,
	"seats_total" integer NOT NULL,
	"seats_available" integer NOT NULL,
	"price_per_seat_cents" integer NOT NULL,
	"auto_accept" boolean DEFAULT false NOT NULL,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text,
	"status" "ride_status" DEFAULT 'scheduled' NOT NULL,
	"return_ride_id" uuid,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rides_seats_total_range" CHECK ("rides"."seats_total" between 1 and 6),
	CONSTRAINT "rides_seats_available_range" CHECK ("rides"."seats_available" between 0 and "rides"."seats_total"),
	CONSTRAINT "rides_price_nonneg" CHECK ("rides"."price_per_seat_cents" >= 0),
	CONSTRAINT "rides_arrival_after_departure" CHECK ("rides"."arrival_at" > "rides"."departure_at"),
	CONSTRAINT "rides_note_length" CHECK (char_length("rides"."note") <= 300),
	CONSTRAINT "rides_distance_pos" CHECK ("rides"."distance_m" > 0)
);
--> statement-breakpoint
ALTER TABLE "rides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"passenger_id" uuid NOT NULL,
	"booked_by_id" uuid NOT NULL,
	"seats" integer NOT NULL,
	"pickup_point_idx" smallint NOT NULL,
	"dropoff_point_idx" smallint NOT NULL,
	"price_cents" integer NOT NULL,
	"status" "booking_status" NOT NULL,
	"standing_booking_id" uuid,
	"expires_at" timestamp with time zone,
	"guardian_approved_at" timestamp with time zone,
	"not_picked_up_reported_at" timestamp with time zone,
	"cancelled_reason" text,
	"cancelled_late" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_seats_range" CHECK ("bookings"."seats" between 1 and 6),
	CONSTRAINT "bookings_points_order" CHECK ("bookings"."pickup_point_idx" < "bookings"."dropoff_point_idx"),
	CONSTRAINT "bookings_price_nonneg" CHECK ("bookings"."price_cents" >= 0),
	CONSTRAINT "bookings_cancelled_reason_length" CHECK (char_length("bookings"."cancelled_reason") <= 300)
);
--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "standing_bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"series_id" uuid NOT NULL,
	"passenger_id" uuid NOT NULL,
	"booked_by_id" uuid NOT NULL,
	"seats" integer NOT NULL,
	"pickup_point_idx" smallint NOT NULL,
	"dropoff_point_idx" smallint NOT NULL,
	"status" "standing_booking_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "standing_bookings_seats_range" CHECK ("standing_bookings"."seats" between 1 and 6),
	CONSTRAINT "standing_bookings_points_order" CHECK ("standing_bookings"."pickup_point_idx" < "standing_bookings"."dropoff_point_idx")
);
--> statement-breakpoint
ALTER TABLE "standing_bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"passenger_id" uuid NOT NULL,
	"locked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid,
	"body" text NOT NULL,
	"quick_reply_key" text,
	"read_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_body_length" CHECK (char_length("messages"."body") between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"author_id" uuid,
	"subject_id" uuid NOT NULL,
	"rating" smallint NOT NULL,
	"comment" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_rating_range" CHECK ("reviews"."rating" between 1 and 5),
	CONSTRAINT "reviews_not_self" CHECK ("reviews"."author_id" is distinct from "reviews"."subject_id"),
	CONSTRAINT "reviews_comment_length" CHECK (char_length("reviews"."comment") <= 500)
);
--> statement-breakpoint
ALTER TABLE "reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_type" "notification_event" NOT NULL,
	"push" boolean DEFAULT true NOT NULL,
	"email" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notification_event" NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dedupe_key" text,
	"read_at" timestamp with time zone,
	"deliver_after" timestamp with time zone DEFAULT now() NOT NULL,
	"dispatched_at" timestamp with time zone,
	"sent_channels" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"keys" jsonb NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "saved_routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"origin_name" text NOT NULL,
	"origin_location" geography(Point,4326) NOT NULL,
	"destination_name" text NOT NULL,
	"destination_location" geography(Point,4326) NOT NULL,
	"radius_km" smallint DEFAULT 3 NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"time_from" time NOT NULL,
	"time_to" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_routes_radius_range" CHECK ("saved_routes"."radius_km" between 1 and 10),
	CONSTRAINT "saved_routes_weekdays" CHECK (cardinality("saved_routes"."weekdays") between 1 and 7 and "saved_routes"."weekdays" <@ array[1,2,3,4,5,6,7]::smallint[])
);
--> statement-breakpoint
ALTER TABLE "saved_routes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"blocker_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocks_not_self" CHECK ("blocks"."blocker_id" <> "blocks"."blocked_id")
);
--> statement-breakpoint
ALTER TABLE "blocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid,
	"target_type" "report_target" NOT NULL,
	"target_id" uuid NOT NULL,
	"reason" "report_reason" NOT NULL,
	"details" text,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolved_by" uuid,
	"resolution" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_details_length" CHECK (char_length("reports"."details") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"passenger_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "share_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admin_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "legal_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "legal_kind" NOT NULL,
	"version" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "legal_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rate_limit_buckets" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limit_buckets_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
ALTER TABLE "rate_limit_buckets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stops" ADD CONSTRAINT "stops_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_guardian_id_profiles_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_member_profile_id_profiles_id_fk" FOREIGN KEY ("member_profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_home_place_id_places_id_fk" FOREIGN KEY ("home_place_id") REFERENCES "public"."places"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_plates" ADD CONSTRAINT "vehicle_plates_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_points" ADD CONSTRAINT "ride_points_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_points" ADD CONSTRAINT "ride_points_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_series" ADD CONSTRAINT "ride_series_driver_id_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_series" ADD CONSTRAINT "ride_series_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_series" ADD CONSTRAINT "ride_series_origin_stop_id_stops_id_fk" FOREIGN KEY ("origin_stop_id") REFERENCES "public"."stops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_series" ADD CONSTRAINT "ride_series_destination_stop_id_stops_id_fk" FOREIGN KEY ("destination_stop_id") REFERENCES "public"."stops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_series" ADD CONSTRAINT "ride_series_return_series_id_ride_series_id_fk" FOREIGN KEY ("return_series_id") REFERENCES "public"."ride_series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_series_id_ride_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."ride_series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_driver_id_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_return_ride_id_rides_id_fk" FOREIGN KEY ("return_ride_id") REFERENCES "public"."rides"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_passenger_id_profiles_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_booked_by_id_profiles_id_fk" FOREIGN KEY ("booked_by_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_standing_booking_id_standing_bookings_id_fk" FOREIGN KEY ("standing_booking_id") REFERENCES "public"."standing_bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_bookings" ADD CONSTRAINT "standing_bookings_series_id_ride_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."ride_series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_bookings" ADD CONSTRAINT "standing_bookings_passenger_id_profiles_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_bookings" ADD CONSTRAINT "standing_bookings_booked_by_id_profiles_id_fk" FOREIGN KEY ("booked_by_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_driver_id_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_passenger_id_profiles_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_profiles_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_author_id_profiles_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subject_id_profiles_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_routes" ADD CONSTRAINT "saved_routes_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_id_profiles_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_profiles_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_profiles_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_profiles_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_passenger_id_profiles_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_id_profiles_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "places_location_gist" ON "places" USING gist ("location");--> statement-breakpoint
CREATE INDEX "stops_location_gist" ON "stops" USING gist ("location");--> statement-breakpoint
CREATE INDEX "stops_place_idx" ON "stops" USING btree ("place_id");--> statement-breakpoint
CREATE UNIQUE INDEX "family_members_pair_uq" ON "family_members" USING btree ("guardian_id","member_profile_id");--> statement-breakpoint
CREATE INDEX "vehicles_owner_idx" ON "vehicles" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ride_points_ride_idx_uq" ON "ride_points" USING btree ("ride_id","idx");--> statement-breakpoint
CREATE INDEX "ride_points_location_gist" ON "ride_points" USING gist ("location");--> statement-breakpoint
CREATE INDEX "ride_series_driver_idx" ON "ride_series" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "ride_series_origin_gist" ON "ride_series" USING gist ("origin_location");--> statement-breakpoint
CREATE INDEX "ride_series_destination_gist" ON "ride_series" USING gist ("destination_location");--> statement-breakpoint
CREATE INDEX "rides_departure_status_idx" ON "rides" USING btree ("departure_at","status");--> statement-breakpoint
CREATE INDEX "rides_driver_departure_idx" ON "rides" USING btree ("driver_id","departure_at");--> statement-breakpoint
CREATE INDEX "rides_origin_gist" ON "rides" USING gist ("origin_location");--> statement-breakpoint
CREATE INDEX "rides_destination_gist" ON "rides" USING gist ("destination_location");--> statement-breakpoint
CREATE INDEX "rides_route_gist" ON "rides" USING gist ("route_geometry");--> statement-breakpoint
CREATE UNIQUE INDEX "rides_series_occurrence_uq" ON "rides" USING btree ("series_id","occurrence_date");--> statement-breakpoint
CREATE INDEX "bookings_ride_status_idx" ON "bookings" USING btree ("ride_id","status");--> statement-breakpoint
CREATE INDEX "bookings_passenger_status_idx" ON "bookings" USING btree ("passenger_id","status");--> statement-breakpoint
CREATE INDEX "bookings_expires_idx" ON "bookings" USING btree ("expires_at") WHERE "bookings"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_active_uq" ON "bookings" USING btree ("ride_id","passenger_id") WHERE "bookings"."status" in ('awaiting_guardian', 'pending', 'confirmed');--> statement-breakpoint
CREATE INDEX "standing_bookings_series_idx" ON "standing_bookings" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX "standing_bookings_passenger_idx" ON "standing_bookings" USING btree ("passenger_id");--> statement-breakpoint
CREATE UNIQUE INDEX "standing_bookings_active_uq" ON "standing_bookings" USING btree ("series_id","passenger_id") WHERE "standing_bookings"."status" in ('awaiting_guardian', 'pending', 'confirmed');--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_ride_passenger_uq" ON "conversations" USING btree ("ride_id","passenger_id");--> statement-breakpoint
CREATE INDEX "conversations_driver_idx" ON "conversations" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "conversations_passenger_idx" ON "conversations" USING btree ("passenger_id");--> statement-breakpoint
CREATE INDEX "messages_conversation_created_idx" ON "messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_ride_author_subject_uq" ON "reviews" USING btree ("ride_id","author_id","subject_id");--> statement-breakpoint
CREATE INDEX "reviews_subject_published_idx" ON "reviews" USING btree ("subject_id","published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_settings_user_event_uq" ON "notification_settings" USING btree ("user_id","event_type");--> statement-breakpoint
CREATE INDEX "notifications_user_read_idx" ON "notifications" USING btree ("user_id","read_at");--> statement-breakpoint
CREATE INDEX "notifications_dispatch_idx" ON "notifications" USING btree ("deliver_after") WHERE "notifications"."dispatched_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_dedupe_uq" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_uq" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "saved_routes_user_idx" ON "saved_routes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "saved_routes_origin_gist" ON "saved_routes" USING gist ("origin_location");--> statement-breakpoint
CREATE INDEX "saved_routes_destination_gist" ON "saved_routes" USING gist ("destination_location");--> statement-breakpoint
CREATE UNIQUE INDEX "blocks_pair_uq" ON "blocks" USING btree ("blocker_id","blocked_id");--> statement-breakpoint
CREATE INDEX "blocks_blocked_idx" ON "blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "reports_status_created_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reports_target_idx" ON "reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "share_links_token_hash_uq" ON "share_links" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "share_links_ride_idx" ON "share_links" USING btree ("ride_id");--> statement-breakpoint
CREATE INDEX "admin_audit_log_created_idx" ON "admin_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_log_admin_idx" ON "admin_audit_log" USING btree ("admin_id");--> statement-breakpoint
CREATE UNIQUE INDEX "legal_documents_kind_version_uq" ON "legal_documents" USING btree ("kind","version");--> statement-breakpoint
CREATE INDEX "rate_limit_buckets_window_idx" ON "rate_limit_buckets" USING btree ("window_start");--> statement-breakpoint
CREATE POLICY "places_select_all" ON "places" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "stops_select_active" ON "stops" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING ("stops"."is_active" or (select public.is_admin()));--> statement-breakpoint
CREATE POLICY "family_members_select_party" ON "family_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("family_members"."guardian_id" = (select auth.uid()) or "family_members"."member_profile_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "family_members_write_guardian" ON "family_members" AS PERMISSIVE FOR ALL TO "app_server" USING ("family_members"."guardian_id" = (select auth.uid())) WITH CHECK ("family_members"."guardian_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_select_own" ON "profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profiles"."id" = (select auth.uid()) or (select public.is_admin()));--> statement-breakpoint
CREATE POLICY "profiles_update_own" ON "profiles" AS PERMISSIVE FOR UPDATE TO "app_server" USING ("profiles"."id" = (select auth.uid())) WITH CHECK ("profiles"."id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "vehicle_plates_select_owner" ON "vehicle_plates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (exists (select 1 from public.vehicles v where v.id = "vehicle_plates"."vehicle_id" and v.owner_id = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "vehicle_plates_write_owner" ON "vehicle_plates" AS PERMISSIVE FOR ALL TO "app_server" USING (exists (select 1 from public.vehicles v where v.id = "vehicle_plates"."vehicle_id" and v.owner_id = (select auth.uid()))) WITH CHECK (exists (select 1 from public.vehicles v where v.id = "vehicle_plates"."vehicle_id" and v.owner_id = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "vehicles_select_all" ON "vehicles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("vehicles"."deleted_at" is null or "vehicles"."owner_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "vehicles_write_owner" ON "vehicles" AS PERMISSIVE FOR ALL TO "app_server" USING ("vehicles"."owner_id" = (select auth.uid())) WITH CHECK ("vehicles"."owner_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "ride_points_select" ON "ride_points" AS PERMISSIVE FOR SELECT TO "authenticated" USING (exists (select 1 from public.rides r where r.id = "ride_points"."ride_id"));--> statement-breakpoint
CREATE POLICY "ride_points_write_driver" ON "ride_points" AS PERMISSIVE FOR ALL TO "app_server" USING (exists (select 1 from public.rides r where r.id = "ride_points"."ride_id" and r.driver_id = (select auth.uid()))) WITH CHECK (exists (select 1 from public.rides r where r.id = "ride_points"."ride_id" and r.driver_id = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "ride_series_select" ON "ride_series" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("ride_series"."driver_id" = (select auth.uid()) or not (select public.is_blocked_between((select auth.uid()), "ride_series"."driver_id")));--> statement-breakpoint
CREATE POLICY "ride_series_write_driver" ON "ride_series" AS PERMISSIVE FOR ALL TO "app_server" USING ("ride_series"."driver_id" = (select auth.uid())) WITH CHECK ("ride_series"."driver_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "rides_select" ON "rides" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("rides"."driver_id" = (select auth.uid()) or not (select public.is_blocked_between((select auth.uid()), "rides"."driver_id")));--> statement-breakpoint
CREATE POLICY "rides_write_driver" ON "rides" AS PERMISSIVE FOR ALL TO "app_server" USING ("rides"."driver_id" = (select auth.uid())) WITH CHECK ("rides"."driver_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "bookings_select_party" ON "bookings" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("bookings"."passenger_id" = (select auth.uid()) or "bookings"."booked_by_id" = (select auth.uid())
        or (select public.is_guardian_of("bookings"."passenger_id"))
        or (select public.is_ride_driver("bookings"."ride_id")));--> statement-breakpoint
CREATE POLICY "standing_bookings_select_party" ON "standing_bookings" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("standing_bookings"."passenger_id" = (select auth.uid()) or "standing_bookings"."booked_by_id" = (select auth.uid())
        or (select public.is_guardian_of("standing_bookings"."passenger_id"))
        or exists (select 1 from public.ride_series s where s.id = "standing_bookings"."series_id" and s.driver_id = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "conversations_select_participant" ON "conversations" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("conversations"."driver_id" = (select auth.uid()) or "conversations"."passenger_id" = (select auth.uid()) or (select public.is_guardian_of("conversations"."passenger_id")));--> statement-breakpoint
CREATE POLICY "messages_select_participant" ON "messages" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select public.is_conversation_participant("messages"."conversation_id")));--> statement-breakpoint
CREATE POLICY "messages_insert_participant" ON "messages" AS PERMISSIVE FOR INSERT TO "app_server" WITH CHECK ("messages"."sender_id" = (select auth.uid()) and (select public.can_send_message("messages"."conversation_id")));--> statement-breakpoint
CREATE POLICY "messages_update_recipient" ON "messages" AS PERMISSIVE FOR UPDATE TO "app_server" USING ((select public.is_conversation_participant("messages"."conversation_id")) and "messages"."sender_id" is distinct from (select auth.uid())) WITH CHECK ((select public.is_conversation_participant("messages"."conversation_id")) and "messages"."sender_id" is distinct from (select auth.uid()));--> statement-breakpoint
CREATE POLICY "reviews_select" ON "reviews" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("reviews"."author_id" = (select auth.uid()) or "reviews"."published_at" is not null);--> statement-breakpoint
CREATE POLICY "notification_settings_select_own" ON "notification_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("notification_settings"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "notification_settings_write_own" ON "notification_settings" AS PERMISSIVE FOR ALL TO "app_server" USING ("notification_settings"."user_id" = (select auth.uid())) WITH CHECK ("notification_settings"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "notifications_select_own" ON "notifications" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("notifications"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "notifications_update_own" ON "notifications" AS PERMISSIVE FOR UPDATE TO "app_server" USING ("notifications"."user_id" = (select auth.uid())) WITH CHECK ("notifications"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "push_subscriptions_select_own" ON "push_subscriptions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("push_subscriptions"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "push_subscriptions_write_own" ON "push_subscriptions" AS PERMISSIVE FOR ALL TO "app_server" USING ("push_subscriptions"."user_id" = (select auth.uid())) WITH CHECK ("push_subscriptions"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "saved_routes_select_own" ON "saved_routes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("saved_routes"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "saved_routes_write_own" ON "saved_routes" AS PERMISSIVE FOR ALL TO "app_server" USING ("saved_routes"."user_id" = (select auth.uid())) WITH CHECK ("saved_routes"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "blocks_select_own" ON "blocks" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("blocks"."blocker_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "blocks_insert_own" ON "blocks" AS PERMISSIVE FOR INSERT TO "app_server" WITH CHECK ("blocks"."blocker_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "blocks_delete_own" ON "blocks" AS PERMISSIVE FOR DELETE TO "app_server" USING ("blocks"."blocker_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "reports_select_own" ON "reports" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("reports"."reporter_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "reports_insert_own" ON "reports" AS PERMISSIVE FOR INSERT TO "app_server" WITH CHECK ("reports"."reporter_id" = (select auth.uid()) and "reports"."status" = 'open');--> statement-breakpoint
CREATE POLICY "share_links_select_own" ON "share_links" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("share_links"."passenger_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "share_links_write_own" ON "share_links" AS PERMISSIVE FOR ALL TO "app_server" USING ("share_links"."passenger_id" = (select auth.uid())) WITH CHECK ("share_links"."passenger_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "app_settings_select_server" ON "app_settings" AS PERMISSIVE FOR SELECT TO "app_server" USING (true);--> statement-breakpoint
CREATE POLICY "legal_documents_select_all" ON "legal_documents" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);