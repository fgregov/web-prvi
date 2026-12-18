# Odluke i pretpostavke

Zapis arhitektonskih odluka i pretpostavki, s datumom. Plan Faze 1 potvrđen je 18. 12. 2026. (`docs/PLAN.md`).

## 2026-12-18 · Faza 1

### Potvrđeni izbori iz plana

- **Repozitorij:** gradi se u `fgregov/web-prvi`. Stari workflow `main.yml` (objava Blazor projekta kojeg nema u repozitoriju) zamijenjen je s `ci.yml`.
- **Obiteljski račun, opcija A:** maloljetnik (15–17) ima vlastitu prijavu brojem mobitela, a skrbnik ga povezuje (Faza 6). Kad maloljetnik sam rezervira, rezervacija ide u status `awaiting_guardian` dok skrbnik ne odobri. Ako rezervira skrbnik, rezervacija je odmah odobrena.
- **Udaljenost rute:** računa je server, preko servisa kompatibilnog s OSRM-om (`ROUTING_URL`). Ako servis nije postavljen, koristi se procjena: zračna udaljenost × 1,3 (`lib/domain/geo.ts`).

### Baza i sigurnost

- **Uloga `app_server`.** Sav korisnički pristup bazi s servera ide kroz `withUser()` (`db/rls.ts`): transakcija postavlja JWT claims korisnika i `set local role app_server`. Ta uloga nasljeđuje `authenticated`, pa vrijede iste politike za čitanje i `auth.uid()`, i jedina ima ovlasti za INSERT/UPDATE/DELETE. Preglednik s javnim Supabase ključem (uloga `authenticated`) može samo čitati ono što RLS dopušta. Time su sve mutacije stvarno serverske, a RLS se ipak primjenjuje i na serverske upite.
- **Administratorske radnje** idu kroz `withAdmin()`: provjerava ulogu u bazi, zaobilazi RLS i u istoj transakciji upisuje red u `admin_audit_log`. Zapis radnji je samo za dodavanje (okidač odbija izmjene i brisanje). ESLint zabranjuje uvoz privilegiranog klijenta (`@/db/client`) izvan `db/` i `features/admin/server/`.
- **Telefon** ostaje samo u `auth.users`. **Registarska oznaka** je u zasebnoj tablici `vehicle_plates` (RLS radi po redovima, ne po stupcima). Oboje, uz točno mjesto ukrcaja, vraća funkcija `get_booking_contact()`, i to samo za potvrđenu rezervaciju. Tu funkciju može pozvati samo server.
- **Javni profil** je pogled `public_profiles` (prava vlasnika, `security_barrier`). Ne prikazuje obrisane korisnike ni korisnike blokirane u bilo kojem smjeru, a prosječnu ocjenu skriva dok ih nema najmanje `min_ratings_to_show`. Tablicu `profiles` korisnik čita samo za sebe.
- **Zaštićeni stupci** (uloga, ocjene, brojači, blokade, `is_driver`) mijenjaju se samo kroz funkcije sustava. Okidač to provodi za klijentske uloge, a uz to postoje i ovlasti po stupcima. `is_driver` održava okidač na `vehicles` (aktivno vozilo = uloga vozača).
- **Rezervacija:** `create_booking()` zaključava redak vožnje (`SELECT … FOR UPDATE`) i u istoj transakciji smanjuje broj slobodnih mjesta. **Pretpostavka:** zahtjev na čekanju (ručno prihvaćanje i čekanje skrbnika) već drži svoja mjesta, a otpušta ih odbijanje, istek ili otkazivanje. Tako vozač nikad ne može prihvatiti više putnika nego što ima mjesta. Cijenu (i razmjernu za dio rute) izračuna server u TypeScriptu, a baza provjerava da nije iznad `price_per_seat_cents × seats`.
- **Rok za ručno prihvaćanje:** `min(polazak − 2 h, sada + 12 h)`. Ako je taj trenutak već prošao (rezervacija manje od 2 h prije polaska), rok je zatvaranje rezervacija (15 min prije polaska).
- **Greške iz baze** su stabilni ključevi (`no_seats`, `own_ride`, …), a `lib/db-errors.ts` ih prevodi na hrvatski.
- **Rate limiting** u Postgresu (`consume_rate_limit`, fiksni prozor), bez vanjskog servisa.
- **Poslovna pravila** (trošak po km 0,15 €, 60 km, 10 vožnji dnevno, rokovi, pragovi…) nalaze se u tablici `app_settings` i početno se upisuju migracijom. U kodu nisu zapisana, osim kao rezervna vrijednost u SQL-u ako postavka nedostaje.
- **Novac u centima, udaljenost u metrima** (cijeli brojevi).

### Promjene sheme u odnosu na polaznu (vidi i `docs/PLAN.md` §3)

- `profiles.id` = `auth.users.id` (bez zasebnog `user_id`). Profil nastaje okidačem kad se stvori korisnik.
- Dodane tablice: `vehicle_plates`, `ride_points`, `app_settings`, `legal_documents`, `rate_limit_buckets`.
- Dodano trajanje vožnje: `ride_series.duration_min` i `rides.arrival_at`. Potrebni su za rokove koji se računaju od dolaska (dijeljeni link vrijedi 2 h nakon dolaska, chat se zaključava 48 h nakon vožnje).
- `rides.occurrence_date` + `is_modified`: jedinstveni termin po seriji, pa noćno generiranje ne pregazi ručno uređeni termin.
- `reviews` je jedinstven po (vožnja, autor, ocijenjeni), jer vozač ocjenjuje svakog putnika posebno.
- `saved_routes.time_window` je razdvojen na `time_from` i `time_to`.
- `share_links` sprema samo SHA-256 sažetak tokena.
- `rate_limit_buckets` nema `id` ni `updated_at`: to je tehnička tablica s prirodnim ključem (ključ, početak prozora).

### Okvir i alati

- **Migracije** su u `supabase/migrations` (drizzle-kit s `prefix: supabase`), pa ih jednako primjenjuju `supabase db reset` (lokalno/CI) i `supabase db push` (produkcija). Shemu i RLS politike generira drizzle-kit iz `db/schema/`. Funkcije, okidači i ovlasti su u ručnim migracijama. `pnpm db:generate` nakon generiranja ispravlja navodnike oko PostGIS tipova (poznata greška drizzle-kita s prilagođenim tipovima).
- **Lokalno bez Dockera:** `db/supabase-shim.sql` oponaša dijelove Supabasea na koje se migracije oslanjaju (uloge, `auth.users`, `auth.uid()`). Primjenjuje se samo ako shema `auth` ne postoji. U CI-ju testovi rade na pravom lokalnom Supabaseu.
- **SMS lokalno:** testni brojevi +385 91 000 0001–0009 s kodom 123456 (`supabase/config.jsonc`). GoTrue uključuje prijavu telefonom samo kad je postavljen pružatelj, pa je lokalno uključen Twilio s lažnim vrijednostima iz `supabase/.env` (`local-test-otp-only`). Za testne brojeve SMS se nikad ne šalje. Pravi pružatelj postavlja se u Supabase nadzornoj ploči pri deploymentu.
- **Trajanje OTP-a (5 min) i 6 znamenki:** u produkciji se postavljaju u Supabase nadzornoj ploči (Auth → Providers → Phone). Lokalni CLI ne nudi postavku za istek SMS koda. Ograničenje od 5 pokušaja na sat provodi aplikacija (`consume_rate_limit`, Faza 2) uz ugrađena ograničenja Supabase Autha.
- **Next.js 16.5 s Cache Components** (zadano u novom projektu). Zbog toga:
  - **CSP bez noncea.** Nonce zahtijeva dinamičko renderiranje svake stranice i nije spojiv s Partial Prerenderingom (dokumentacija Next.js 16.5). CSP je postavljen u `next.config.ts`: inline skripte su dopuštene (Next ih umeće), a sve ostalo je ograničeno (`connect-src` samo na Supabase, `frame-ancestors 'none'`, `object-src 'none'`…). Rizik XSS-a smanjuju React escaping i čišćenje HTML-a na serveru. Odstupanje od plana (§2 je predviđao nonce).
  - **Formatiranje datuma preko `Intl`** (`lib/format/hr.ts`), a ne preko `TZDate`, jer `TZDate` iznutra poziva `new Date()`, što Cache Components zabranjuje tijekom prerenderiranja. Za izračune (generiranje termina) i dalje se koriste `date-fns` i `@date-fns/tz`.
  - `middleware.ts` se u Next.js 16 zove `proxy.ts` (koristit će se od Faze 2 za osvježavanje Supabase sesije).
- **Termin u nepostojećem satu** (proljetni prijelaz, npr. 2:30) pomiče se sat kasnije. U dvosmislenom satu (jesenski prijelaz) bira se kasniji trenutak. Za uobičajena vremena polazaka (6–22 h) to nema učinka.
- **Tekst nikad manji od 14 px:** u temi je `text-xs` redefiniran na 14 px.
- **Stavka „Profil“ u navigaciji** vodi na `/postavke` (vlastiti profil i postavke). `/profil/[id]` je javni profil drugih korisnika.
- **`/dizajn`** je razvojna stranica za pregled teme i komponenti s primjerima podataka. U produkciji vraća 404.
- **Koordinate u seedu** su približne (središta naselja, poznate točke) i treba ih provjeriti prije stvarne upotrebe.
