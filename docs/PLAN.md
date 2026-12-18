# Usput — plan za Fazu 1 (potvrđen)

> **Potvrđeno 18. 12. 2026.** Provedena odstupanja i dodatne pretpostavke zapisane su u [`DECISIONS.md`](../DECISIONS.md).

Datum: 18. 12. 2026.

## 0. Gdje i s čime

- **Repozitorij:** `fgregov/web-prvi`, grana `claude/busy-brown-nrvbj1`. Repozitorij je zasad prazan (README i jedan workflow).
- **Postojeći `.github/workflows/main.yml`** objavljuje Blazor projekt (`WebApiPovezivaje`) kojeg nema u repozitoriju, pa pada na svakom pushu i PR-u prema `main`. Predlažem da ga zamijenim novim `ci.yml` (vidi §6).
- **Upravitelj paketa:** pnpm. **Verzije u trenutku pisanja:** Next.js 16.5, React 19.3, Tailwind 4.3, Drizzle ORM 0.45 / drizzle-kit 0.31, Zod 4, Vitest 5, Playwright 1.66.
- **Lokalna baza:** Supabase CLI (`supabase start`, Docker) diže Postgres + PostGIS, Auth, Realtime i Storage lokalno. Za lokalni razvoj ne trebaju nikakvi pravi ključevi.
- **SMS u razvoju:** Supabase podržava testne brojeve s fiksnim kodom (`[auth.sms.test_otp]` u `supabase/config.toml`), pa za razvoj i testove ne treba SMS pružatelj. Za produkciju Supabase Auth treba pravog pružatelja (Twilio, Vonage, MessageBird…). To se bira tek pri deploymentu i ide u `.env.example` bez izmišljenih vrijednosti.

## 1. Ključne tehničke odluke (i gdje odstupam od prompta)

| #   | Odluka                                                                                                                                                                                                                                                                                                | Zašto                                                                                                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Drizzle uz RLS:** sve korisničke Server Actions izvršavaju upite kroz `withUser(session, tx => …)`, koji u transakciji radi `set local role authenticated` i postavlja `request.jwt.claims`. Time RLS vrijedi i za Drizzle, iako se spaja izravno na Postgres.                                      | Bez ovoga bi Drizzle (spojen kao `postgres`) zaobilazio RLS, a prompt to zabranjuje.                                                                                                                                               |
| 2   | **Administratorske akcije** idu kroz `withAdmin(adminId, tx => …)`: zaobilazi RLS, ali u istoj transakciji upisuje red u `admin_audit_log`. ESLint `no-restricted-imports` dopušta izravan uvoz klijenta baze samo iz `db/` i `features/admin/server/`.                                               | Jedina dopuštena iznimka od RLS-a, a ujedno se ne može zaboraviti zapis radnje.                                                                                                                                                    |
| 3   | **RLS politike pišem u Drizzle shemi** (`pgPolicy`, `authenticatedRole` iz `drizzle-orm/supabase`), pa ih drizzle-kit stavlja u migracije. Funkcije, okidači i PostGIS idu u ručne migracije (`drizzle-kit generate --custom`).                                                                       | Svaka promjena sheme i pravila je migracija u repozitoriju.                                                                                                                                                                        |
| 4   | **Telefon se ne kopira u `profiles`.** Ostaje samo u `auth.users`. Putnik ga dobiva preko `SECURITY DEFINER` funkcije `get_booking_contact(booking_id)`, koja vraća broj vozača, registarsku oznaku i točno mjesto ukrcaja samo kad je pozivatelj putnik (ili skrbnik) potvrđene rezervacije.         | Broj se ne može slučajno poslati klijentu nekim `select *`.                                                                                                                                                                        |
| 5   | **Registarska oznaka u zasebnoj tablici `vehicle_plates`** (vlasnik vidi svoju, ostali samo preko funkcije iz #4).                                                                                                                                                                                    | RLS radi po redovima, ne po stupcima. Skrivanje stupca preko GRANT-ova je krhko i ne slaže se dobro s ORM-om.                                                                                                                      |
| 6   | **Točke rute u tablici `ride_points`** (polazište = indeks 0, usputna stajališta, odredište = zadnji indeks), s GiST indeksom. `rides.waypoints` jsonb izbacujem. `ride_series.waypoints` ostaje jsonb kao predložak.                                                                                 | Pretraga „unutar 3 km od polazišta _ili usputnog stajališta_, u istom smjeru“ postaje jedan indeksirani upit: točka A blizu putnikova polazišta, točka B blizu odredišta, `A.idx < B.idx`. Jsonb se ne može prostorno indeksirati. |
| 7   | **Novac u centima (`integer`), udaljenost u metrima (`integer`).**                                                                                                                                                                                                                                    | Bez grešaka zaokruživanja s float vrijednostima. Formatiranje „2,50 €“ radi se samo u prikazu.                                                                                                                                     |
| 8   | **Postavke u tablici `app_settings`** (ključ → jsonb, tipizirano Zodom): trošak po km, najveća duljina rute, najviše vožnji dnevno, rokovi otkazivanja, prag nepojavljivanja, radijus pretrage, tihi sati… Administracija ih uređuje, a svaka promjena ide u zapis radnji.                            | Prompt traži da cijena i ograničenja ne budu zapisani u kodu (pravni okvir još nije potvrđen).                                                                                                                                     |
| 9   | **Rezervacija, otkazivanje, prihvaćanje i odbijanje su Postgres funkcije** (`SECURITY DEFINER`, provjeravaju `auth.uid()`, rade `SELECT … FOR UPDATE` na retku vožnje). Server Action ih poziva kroz `withUser`. Uz to, `CHECK (seats_available BETWEEN 0 AND seats_total)` služi kao zadnja zaštita. | Dvije istovremene rezervacije zadnjeg mjesta: jedna uspije, druga dobije jasnu grešku. Test to dokazuje s dvije paralelne konekcije.                                                                                               |
| 10  | **Vremena:** `rides.departure_at` je `timestamptz` (UTC). `ride_series.departure_time` je lokalno vrijeme (`time`) uz zonu `Europe/Zagreb`. Termini se generiraju pomoću `@date-fns/tz` (`TZDate`), tako da „7:15“ ostaje 7:15 i nakon prelaska na ljetno ili zimsko vrijeme.                         | Testovi pokrivaju zadnji vikend u ožujku i listopadu.                                                                                                                                                                              |
| 11  | **Zakazani poslovi preko Supabase `pg_cron` + `pg_net`**, koji pozivaju `/api/cron/tick` (svake minute) i `/api/cron/nightly` (noću), zaštićene s `CRON_SECRET`. Sama logika je u TypeScriptu (testabilna).                                                                                           | Vercel Cron na besplatnom planu radi samo jednom dnevno, a podsjetnici 60 i 15 minuta prije polaska i istek rezervacija trebaju minutnu rezoluciju.                                                                                |
| 12  | **Rate limiting u Postgresu** (tablica `rate_limit_buckets` + funkcija `consume_rate_limit(key, limit, window)`), bez vanjskog servisa. Za OTP vrijede i ugrađena ograničenja Supabase Autha.                                                                                                         | Prompt traži da ne izmišljam vanjske servise (npr. Upstash).                                                                                                                                                                       |
| 13  | **Geokodiranje:** prvo popis stajališta mjesta, zatim Photon preko našeg proxyja `/api/geocode` (predmemorija, rate limit, atribucija, URL u varijabli `GEOCODER_URL`). Nominatim kao alternativa samo uz poštivanje pravila od 1 zahtjeva u sekundi i bez autocompletea.                             | Pravila korištenja Nominatima zabranjuju autocomplete.                                                                                                                                                                             |
| 14  | **Udaljenost rute računa server**, a ne klijent, preko servisa kompatibilnog s OSRM-om (`ROUTING_URL`). Ako ga nema: zračna udaljenost × 1,3, uz oznaku „procjena“.                                                                                                                                   | O udaljenosti ovisi gornja granica cijene i limit od 60 km, pa se ne smije vjerovati podatku iz preglednika. **Vidi pitanje 3.**                                                                                                   |
| 15  | **Dob 18+:** obavezna kvačica „Potvrđujem da imam najmanje 18 godina“ s vremenom potvrde (`adult_confirmed_at`). Datum rođenja ne spremam.                                                                                                                                                            | Načelo najmanje količine podataka (GDPR).                                                                                                                                                                                          |
| 16  | **Tekst poruka i opisa** sprema se kao čisti tekst: na serveru se uklanja HTML (`sanitize-html` bez dopuštenih oznaka), a React ga u prikazu dodatno escapea.                                                                                                                                         | Zahtjev iz odjeljka o sigurnosti.                                                                                                                                                                                                  |
| 17  | **Tokeni dijeljenih linkova:** 32 nasumična bajta (base64url) u URL-u, a u bazi samo SHA-256 sažetak.                                                                                                                                                                                                 | Ni curenje baze ne otkriva važeće linkove.                                                                                                                                                                                         |
| 18  | **PWA bez dodatnog paketa:** `app/manifest.ts`, ručno pisan `public/sw.js` (offline stranica i web push).                                                                                                                                                                                             | Manji paket, potpuna kontrola, bez ovisnosti o dodatku koji kasni za Next.js verzijama.                                                                                                                                            |

## 2. Struktura mapa

```
app/
  (public)/            page.tsx (odredišna), uvjeti/, privatnost/, pracenje/[token]/
  (auth)/              prijava/, dobrodoslica/, auth/callback/route.ts
  (app)/               layout.tsx (donja traka / bočna traka)
    pocetna/  trazi/  objavi/  voznja/[id]/ (+ uredi/, rezervacija/)
    moje-voznje/  poruke/ (+ [id]/)  profil/[id]/
    postavke/ (profil/, vozilo/, obavijesti/, obitelj/, privatnost/)
  admin/               layout.tsx (provjera uloge na serveru) + podstranice
  api/                 cron/tick, cron/nightly, geocode, route, export
  offline/  manifest.ts  error.tsx  not-found.tsx  globals.css
features/
  rides/      components/ server/ (actions, queries) domain/ (čiste funkcije) schemas.ts
  bookings/   …isto…
  chat/       …
  profile/    …
  admin/      …
  notifications/  search/  family/  safety/   (izdvojeno zbog veličine; mogu ih spojiti ako želiš točno 5 mapa)
lib/
  domain/     pricing.ts, recurrence.ts, seats.ts, geo.ts, time.ts, quiet-hours.ts  (bez ovisnosti o frameworku)
  supabase/   server.ts, client.ts, middleware.ts
  format/     hr.ts (datumi „pet, 18. pro.“, „sutra u 7:15“, „2,50 €“)
  validation/ phone.ts (+385), common.ts
  security/   rate-limit.ts, sanitize.ts, tokens.ts
  logger.ts   settings.ts   env.ts (Zod provjera varijabli okruženja)
components/ui/    shadcn/ui komponente
components/       zajedničke (RideCard, EmptyState, Skeletoni, AppNav…)
db/
  schema/     po domenama (profiles.ts, rides.ts, bookings.ts, chat.ts, …) + policies
  migrations/ generirane i ručne (PostGIS, funkcije, okidači, pg_cron)
  client.ts   rls.ts (withUser / withAdmin)   seed.ts
supabase/config.toml  (lokalni Auth: SMS OTP 6 znamenki, 300 s, testni brojevi)
tests/
  unit/   (Vitest, lib/domain)
  db/     (Vitest protiv lokalnog Supabasea: RLS, istovremene rezervacije)
  e2e/    (Playwright)
public/   sw.js, ikone, offline resursi
DECISIONS.md  README.md  .env.example
```

> Napomena: datoteka `middleware.ts` u Next.js 16 zove se `proxy.ts`. U njoj se osvježava Supabase sesija i postavljaju sigurnosna zaglavlja (CSP s nonceom, HSTS, X-Frame-Options, Referrer-Policy).

## 3. Shema baze

Sve tablice imaju `id uuid`, `created_at` i `updated_at` (okidač). `deleted_at` imaju tablice s korisničkim sadržajem. Promjene u odnosu na polaznu shemu označene su s **⚠**.

### Enumi

- `user_role`: user, admin
- `ride_status`: scheduled, started, completed, cancelled
- `series_status`: active, paused, ended, cancelled
- `booking_status`: pending, confirmed, rejected, expired, cancelled_by_passenger, cancelled_by_driver, completed, no_show **⚠ + awaiting_guardian** (ovisi o pitanju 2)
- `standing_booking_status`: pending, confirmed, rejected, cancelled
- `report_target`: user, ride, message · `report_reason`: inappropriate, dangerous_driving, fraud, overcharging, other · `report_status`: open, dismissed, warned, suspended, banned
- `notification_event`: booking_new, booking_confirmed, booking_rejected, booking_cancelled, message_new, reminder, saved_route_match, review_request (+ guardian_approval, ride_started, ride_completed za obiteljski račun)

### Tablice

| Tablica                 | Polja (⚠ = promjena)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`              | ⚠ `id` = `auth.users.id` (umjesto zasebnog `user_id`), first_name, last_name (može biti samo inicijal), avatar_url, bio (≤300), home_place_id, phone_verified, is_driver, role, rating_avg, rating_count, rides_as_driver, rides_as_passenger, no_show_count, ⚠ late_cancel_count, ⚠ booking_blocked_until, terms_version, terms_accepted_at, ⚠ privacy_version, ⚠ adult_confirmed_at, ⚠ is_minor, blocked_until, ⚠ deletion_requested_at, deleted_at                                     |
| `family_members`        | guardian_id, member_profile_id, relationship, requires_approval (unique guardian + member)                                                                                                                                                                                                                                                                                                                                                                                                |
| `vehicles`              | owner_id, make, model, color, seats (1–6), is_active — ⚠ bez `plate`                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ⚠ `vehicle_plates`      | vehicle_id (PK/FK), plate — RLS: samo vlasnik                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `places`                | name, municipality, location `geography(Point,4326)`                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `stops`                 | place_id, name, description, location, is_active                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ride_series`           | driver_id, vehicle_id, origin_name, origin_location, ⚠ origin_stop_id?, destination_name, destination_location, ⚠ destination_stop_id?, waypoints jsonb (naziv, točka, pomak u minutama), weekdays int[] (1=pon…7=ned), departure_time `time`, start_date, end_date?, seats, price_per_seat_cents, auto_accept, preferences jsonb, note (≤300), status, return_series_id?, ⚠ distance_m, ⚠ route_geometry                                                                                 |
| `rides`                 | series_id?, ⚠ occurrence_date? (unique series_id + occurrence_date, da nova generacija ne pregazi ručno uređen termin), ⚠ is_modified, driver_id, vehicle_id, departure_at timestamptz, ⚠ origin/destination naziv + točka (denormalizirano za prikaz), route_geometry `geography(LineString)`, distance_m, seats_total, seats_available, price_per_seat_cents, auto_accept, ⚠ preferences, ⚠ note, status, ⚠ return_ride_id?, ⚠ started_at, completed_at, cancelled_at, cancelled_reason |
| ⚠ `ride_points`         | ride_id, idx (0…n), name, location, stop_id?, eta_offset_min, ⚠ cum_distance_m (za razmjernu cijenu djelomične rute) — GiST na location, unique (ride_id, idx)                                                                                                                                                                                                                                                                                                                            |
| `bookings`              | ride_id, passenger_id, booked_by_id, seats, pickup_point_idx, dropoff_point_idx, ⚠ price_cents (izračunato za taj dio rute u trenutku rezervacije), status, standing_booking_id?, expires_at, ⚠ guardian_approved_at, ⚠ not_picked_up_reported_at, cancelled_reason, ⚠ cancelled_late                                                                                                                                                                                                     |
| `standing_bookings`     | series_id, passenger_id, ⚠ booked_by_id, seats, ⚠ pickup_point_idx, dropoff_point_idx, status                                                                                                                                                                                                                                                                                                                                                                                             |
| `conversations`         | ride_id, driver_id, passenger_id, locked_at — unique (ride_id, passenger_id)                                                                                                                                                                                                                                                                                                                                                                                                              |
| `messages`              | conversation_id, sender_id, body (≤1000), quick_reply_key?, read_at, deleted_at                                                                                                                                                                                                                                                                                                                                                                                                           |
| `reviews`               | ride_id, author_id, subject_id, rating 1–5, comment (≤500), published_at — ⚠ unique (ride_id, author_id, **subject_id**), jer vozač ocjenjuje svakog putnika posebno. Polazni prijedlog (autor + vožnja) ne bi to dopustio.                                                                                                                                                                                                                                                               |
| `saved_routes`          | user_id, origin naziv + točka, destination naziv + točka, radius_km, weekdays int[], ⚠ time_from, time_to (umjesto jednog polja time_window)                                                                                                                                                                                                                                                                                                                                              |
| `notifications`         | user_id, type, payload jsonb, read_at, sent_channels text[], ⚠ dedupe_key (unique user + dedupe_key, da se podsjetnik ne pošalje dvaput), ⚠ deliver_after (tihi sati), ⚠ dispatched_at                                                                                                                                                                                                                                                                                                    |
| `push_subscriptions`    | user_id, endpoint (unique), keys jsonb, user_agent                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `notification_settings` | user_id, event_type, push, email — unique (user, event)                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `reports`               | reporter_id, target_type, target_id, reason, details (≤1000), status, resolved_by, resolution, ⚠ resolved_at                                                                                                                                                                                                                                                                                                                                                                              |
| `blocks`                | blocker_id, blocked_id — unique par, CHECK blocker ≠ blocked                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `share_links`           | ride_id, passenger_id, ⚠ token_hash (umjesto tokena), expires_at, ⚠ revoked_at                                                                                                                                                                                                                                                                                                                                                                                                            |
| `admin_audit_log`       | admin_id, action, target_type, target_id, details jsonb — samo INSERT, bez UPDATE i DELETE                                                                                                                                                                                                                                                                                                                                                                                                |
| ⚠ `app_settings`        | key (PK), value jsonb, updated_by — vidi odluku #8                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ⚠ `legal_documents`     | kind (terms/privacy), version, published_at — da se zna koju je verziju korisnik prihvatio                                                                                                                                                                                                                                                                                                                                                                                                |
| ⚠ `rate_limit_buckets`  | key, window_start, count — vidi odluku #12                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### Ograničenja i indeksi

- GiST na svim `geography` stupcima (places, stops, ride_series origin/destination, rides origin/destination/route_geometry, ride_points, saved_routes).
- `rides (departure_at, status)`, `rides (driver_id, departure_at)`, `bookings (ride_id, status)`, `bookings (passenger_id, status)`, `messages (conversation_id, created_at)`, `notifications (user_id, read_at)`, `reports (status, created_at)`.
- CHECK: `seats_available BETWEEN 0 AND seats_total`, `rating BETWEEN 1 AND 5`, `seats BETWEEN 1 AND 6`, `price_per_seat_cents >= 0`, `pickup_point_idx < dropoff_point_idx`, `cardinality(weekdays) BETWEEN 1 AND 7`.
- Okidač (CHECK ne smije gledati drugu tablicu): putnik ≠ vozač vožnje → „Ne možeš rezervirati vlastitu vožnju.“ Ista provjera postoji i u `create_booking`.

### Postgres funkcije

`create_booking`, `respond_to_booking` (prihvati/odbij), `cancel_booking`, `cancel_ride` (jedan termin ili serija), `mark_no_show`, `get_booking_contact`, `search_rides(from, to, date, time, radius)`, `consume_rate_limit`, `is_admin()`, `is_blocked_between(a, b)`, `can_view_profile(id)`.

### RLS ukratko

- `profiles`: javni stupci čitljivi prijavljenima, osim blokiranih (u oba smjera). Svoj profil se uređuje, ali ne i `role`, ocjene, brojači ni blokade (provjera u okidaču i politici).
- `vehicles`: čitljivo prijavljenima (bez oznake). `vehicle_plates`: samo vlasnik.
- `rides` / `ride_points` / `ride_series`: čitljivo prijavljenima (osim blokiranih). Pisanje samo vozaču, a promjenu mjesta i statusa rade samo funkcije.
- `bookings`: putnik, onaj koji je rezervirao, skrbnik i vozač te vožnje. Izravan INSERT i UPDATE nisu dopušteni, samo kroz funkcije.
- `conversations` / `messages`: samo dva sudionika (i skrbnik maloljetnog putnika, ako se tako odluči). Slanje samo dok nije `locked_at` i ako nema blokade.
- `reviews`: autor vidi svoje, ostali samo objavljene.
- `notifications`, `push_subscriptions`, `notification_settings`, `saved_routes`, `blocks`: samo vlasnik.
- `reports`: autor vidi svoje, admin preko `withAdmin`.
- `share_links`: samo putnik. Javna stranica `/pracenje/[token]` čita podatke preko `SECURITY DEFINER` funkcije koja provjerava sažetak tokena i rok.
- `admin_audit_log`, `app_settings` (pisanje), `rate_limit_buckets`: nedostupno klijentu.

**RLS testovi u Fazi 1:** korisnik ne može pročitati tuđe poruke, tuđi telefon ni registarsku oznaku bez potvrđene rezervacije, ne može rezervirati vlastitu vožnju i ne može sam sebi mijenjati ulogu.

### Seed

5 mjesta (Dražice, Jelenje, Kastav, Viškovo, Rijeka) sa stvarnim koordinatama, 10 stajališta (npr. „Parkiralište kod crkve, Dražice“, „Autobusni kolodvor Delta, Rijeka“…), 8 testnih korisnika (admin, 4 vozača, 3 putnika; telefoni +385 91 000 000x s fiksnim OTP-om), vozila, 15 vožnji (3 ponavljajuće serije s generiranim terminima + jednokratne), nekoliko rezervacija u različitim statusima i početne `app_settings` (0,15 €/km…).

## 4. Rute

**Stranice** (sve iz prompta, uz nekoliko podstranica):

| Ruta                                                                                                                                               | Pristup                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `/`, `/uvjeti`, `/privatnost`, `/pracenje/[token]`, `/offline`                                                                                     | javno                                                   |
| `/prijava`, `/auth/callback`                                                                                                                       | neprijavljeni                                           |
| `/dobrodoslica`                                                                                                                                    | prijavljeni bez dovršenog profila                       |
| `/pocetna`, `/trazi`, `/voznja/[id]`, `/voznja/[id]/rezervacija`, `/moje-voznje`, `/poruke`, `/poruke/[id]`, `/profil/[id]`                        | prijavljeni                                             |
| `/objavi`, `/voznja/[id]/uredi`                                                                                                                    | prijavljeni s vozilom (inače poziv „Dodaj vozilo“)      |
| `/postavke`, `/postavke/{profil,vozilo,obavijesti,obitelj,privatnost}`                                                                             | prijavljeni                                             |
| `/admin`, `/admin/prijave`, `/admin/prijave/[id]`, `/admin/korisnici`, `/admin/korisnici/[id]`, `/admin/mjesta`, `/admin/postavke`, `/admin/zapis` | admin (provjera na serveru u layoutu i u svakoj akciji) |

**Route handleri:** `GET /api/geocode`, `POST /api/route` (udaljenost i geometrija), `GET /api/export` (JSON izvoz mojih podataka), `POST /api/cron/tick`, `POST /api/cron/nightly`, `GET /auth/callback`.

**Server Actions** (po domenama): profil i uvod, vozilo, objava, uređivanje i otkazivanje vožnje, rezervacija (create / respond / cancel / standing), chat (send / markRead), ocjene, prijave i blokade, obitelj, obavijesti (pretplata i postavke), admin (sve kroz `withAdmin`).

## 5. Ovisnosti

**Runtime:** next, react, react-dom, @supabase/supabase-js, @supabase/ssr, drizzle-orm, postgres (postgres.js), zod, react-hook-form, @hookform/resolvers, date-fns, @date-fns/tz, tailwindcss + @tailwindcss/postcss, shadcn/ui (kopirane komponente + radix-ui, class-variance-authority, clsx, tailwind-merge, tw-animate-css), lucide-react, sonner (toast), next-themes, leaflet + react-leaflet (učitavaju se lijeno), libphonenumber-js, web-push, resend, sanitize-html (samo na serveru).

**Razvoj:** typescript, drizzle-kit, supabase (CLI), tsx (seed), vitest, @vitest/coverage-v8, @playwright/test, eslint + eslint-config-next, prettier + prettier-plugin-tailwindcss, @types/leaflet, @types/web-push, @types/sanitize-html.

Bez analitike, bez Google Maps, bez vanjskih servisa za rate limiting i logove (strukturirani JSON logovi preko vlastitog `lib/logger.ts`).

## 6. Što Faza 1 isporučuje

1. Next.js 16 + TypeScript strict + ESLint/Prettier, struktura mapa iz §2.
2. Tailwind 4 + shadcn/ui, tema (morska plava, topla narančasta, neutralne sive; svijetla i tamna; kontrast provjeren za AA), font Nunito ili Inter (`next/font`, latin-ext za č ć š ž đ), osnovne komponente: Button (≥44 px), Input s porukom greške, Card, RideCard, EmptyState, Skeleton, toast, AppNav (donja traka / bočna traka) — za sada s praznim stranicama.
3. `lib/format/hr.ts` s testovima (datumi, vremena, eura).
4. Drizzle shema, migracije, PostGIS, funkcije, okidači, RLS politike.
5. Lokalni Supabase (`supabase/config.toml`), seed skripta.
6. Testovi: formatiranje + RLS (poruke, telefon, oznaka) + istovremena rezervacija zadnjeg mjesta (funkcija postoji već u Fazi 1, iako sučelje dolazi u Fazi 4).
7. `ci.yml`: pnpm install → lint → typecheck → unit testovi → `supabase start` + DB testovi → build. Stari Blazor `main.yml` se briše.
8. README (pokretanje u ≤5 naredbi), DECISIONS.md, .env.example.

## 7. Otvorena pitanja

1. **Repozitorij i CI:** gradim u `web-prvi` i brišem stari Blazor workflow `main.yml`? _(Prijedlog: da.)_
2. **Obiteljski račun — kako se maloljetnik prijavljuje?**
   - **A (prijedlog):** maloljetnik ima vlastitu prijavu brojem mobitela, a skrbnik ga poveže kodom za poziv. Maloljetnik sam traži, rezervira i dopisuje se s vozačem. Svaka rezervacija ide u status `awaiting_guardian` dok skrbnik ne odobri, a skrbnik dobiva obavijesti o ukrcaju i završetku vožnje.
   - **B (jednostavnije):** maloljetnik nema vlastitu prijavu. Skrbnik upravlja njegovim profilom, rezervira umjesto njega i sam se dopisuje s vozačem.
3. **Servis za udaljenost rute** (o njemu ovisi gornja granica cijene):
   - **(a) prijedlog:** varijabla `ROUTING_URL` za OSRM-kompatibilni servis. Javni OSRM demo smije se koristiti samo u razvoju, a za produkciju treba vlastiti OSRM ili plaćeni servis (to biraš kasnije). Bez servisa vrijedi procjena (zračna udaljenost × 1,3).
   - **(b)** samo procjena po zračnoj udaljenosti, bez ikakvog servisa.

Ako se slažeš s prijedlozima, dovoljno je napisati „potvrđujem“. Inače napiši što mijenjaš.
