# Usput

Web aplikacija za dijeljenje svakodnevnog prijevoza među susjedima u manjim mjestima. Vozači koji svaki dan voze istu rutu (npr. Dražice → Rijeka u 7:15) objavljuju vožnje, a susjedi rezerviraju mjesto i plaćaju samo udio u trošku goriva. Ponavljajuće vožnje su glavni koncept. Rute su kratke (do 60 km), a sučelje je prilagođeno i starijim korisnicima.

> **Stanje:** Faza 1 od 8 (temelji: shema baze, RLS, seed, tema i osnovne komponente, CI). Plan je u [`docs/PLAN.md`](docs/PLAN.md), a odluke i pretpostavke u [`DECISIONS.md`](DECISIONS.md).

**Stog:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript strict · Tailwind CSS 4 + komponente u stilu shadcn/ui · Supabase (Postgres + PostGIS, Auth, Realtime) · Drizzle ORM · Zod · date-fns · Vitest · Playwright.

## Pokretanje lokalno

Potrebno: Node.js 22+, pnpm 10 i Docker (za lokalni Supabase).

```bash
pnpm install
pnpm supabase:start      # lokalni Supabase; primjenjuje supabase/migrations
pnpm supabase:env        # upisuje DATABASE_URL i Supabase ključeve u .env.local
pnpm db:seed             # testni podaci: 5 mjesta, 10 stajališta, 8 korisnika, 15 vožnji
pnpm dev                 # http://localhost:3000
```

Testni korisnici (prijava dolazi u Fazi 2): brojevi **+385 91 000 0001** do **0008**, SMS kod **123456**. Za testne brojeve SMS se nikad ne šalje.

| Broj         | Korisnik            | Uloga                                                                 |
| ------------ | ------------------- | --------------------------------------------------------------------- |
| 091 000 0001 | Ana H. (Rijeka)     | administratorica                                                      |
| 091 000 0002 | Marko J. (Dražice)  | vozač: Dražice → Rijeka, pon–pet 7:15 i povratak u 16:00              |
| 091 000 0003 | Petra K. (Viškovo)  | vozačica: Viškovo → Kampus Trsat, pon/sri/pet 7:30, ručno prihvaćanje |
| 091 000 0004 | Ivan B. (Kastav)    | vozač: jednokratna vožnja do KBC Sušak                                |
| 091 000 0005 | Luka M. (Jelenje)   | vozač: jednokratna vožnja sutra u 8:00                                |
| 091 000 0006 | Josip N. (Dražice)  | putnik (potvrđena rezervacija i rezervacija na čekanju)               |
| 091 000 0007 | Maja K. (Viškovo)   | putnica (rezervacija na čekanju)                                      |
| 091 000 0008 | Nikola V. (Dražice) | putnik (dio rute, do Žabice)                                          |

Stranica **`/dizajn`** (samo u razvoju) prikazuje temu i osnovne komponente.

**Bez Dockera:** dovoljan je PostgreSQL 16+ s PostGIS-om. U `.env.local` postavi `DATABASE_URL`, a zatim pokreni `pnpm db:migrate` i `pnpm db:seed`. Migracija tada sama doda mali sloj koji oponaša Supabase (`db/supabase-shim.sql`). Prijava i realtime bez Supabasea ne rade.

## Varijable okruženja

Sve varijable su opisane u [`.env.example`](.env.example). Tajne idu u `.env.local`, koji se ne sprema u repozitorij. U Fazi 1 potreban je samo `DATABASE_URL` (te `TEST_DATABASE_URL` za testove baze).

## Testovi i provjere

```bash
pnpm lint          # ESLint
pnpm typecheck     # TypeScript (strict)
pnpm format:check  # Prettier
pnpm test          # jedinični testovi (lib/: formatiranje, cijena, ponavljanje vožnji, ljetno/zimsko vrijeme)
pnpm test:db       # baza: RLS pravila i istovremene rezervacije; treba TEST_DATABASE_URL
```

Za `pnpm test:db` uz lokalni Supabase:
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres`.
S `TEST_DATABASE_RECREATE=true` i bazom čije ime završava na `_test` baza se svaki put briše i ponovno stvara.

GitHub Actions (`.github/workflows/ci.yml`) na svakom pull requestu pokreće lint, provjeru tipova, formatiranje, jedinične testove i build. U zasebnom poslu podiže lokalni Supabase i pokreće testove baze i seed.

## Baza

- Shema: `db/schema/*.ts` (Drizzle), uključujući RLS politike.
- Migracije: `supabase/migrations/`. Nakon promjene sheme pokreni `pnpm db:generate`. Za funkcije i okidače koristi `pnpm db:migration --name=…` (prazna ručna migracija).
- Server pristupa bazi isključivo kroz `withUser()` (RLS kao prijavljeni korisnik) ili `withAdmin()` (s upisom u zapis radnji); vidi `db/rls.ts`.

## Deployment

Detaljne upute dolaze u Fazi 8. Ukratko: Supabase projekt u EU regiji (`supabase link`, `supabase db push`) i Vercel s varijablama iz `.env.example` (`DATABASE_URL` je connection string transakcijskog poolera). U Supabase nadzornoj ploči treba postaviti SMS pružatelja te istek koda od 5 minuta i duljinu od 6 znamenki.

## Pravna napomena

Aplikacija služi isključivo za nekomercijalno dijeljenje troškova. Gdje u Hrvatskoj prestaje dijeljenje troškova, a počinje prijevoz putnika za koji treba dozvola, nije potvrđeno. Zato su sva pravila o cijeni i broju vožnji postavke u bazi (`app_settings`). Uvjete korištenja i pravila privatnosti mora pregledati pravnik prije javnog pokretanja.
