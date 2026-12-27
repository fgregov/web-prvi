# QA izvještaj

Datum: 27. 12. 2026. Okruženje: Linux, Node 22.24, Chromium iz Playwrighta 1.63 s programskim WebGL-om (SwiftShader). Stvarna grafička kartica, mobitel, Firefox i Safari nisu bili dostupni.

## Kako ponoviti

```bash
npm ci && npm run build
npm run test
npm run e2e                     # ili: node e2e/smoke.mjs igra | oruzje | sucelje | rubno
node e2e/soak.mjs 10            # deset minuta u pregledniku, nakon builda
```

E2e provjere trebaju dostupan paket `playwright` s Chromiumom. Nije u ovisnostima projekta. Ako je instaliran globalno: `NODE_PATH=$(npm root -g) npm run e2e`.

## Rezultati

| Provjera | Ishod |
|---|---|
| `npm ci` i `npm run build` u čistoj kopiji | prolazi, 0 poznatih ranjivosti |
| `npm run test` | 51 od 51 |
| e2e igra | sve prolazi |
| e2e oružje | sve prolazi |
| e2e sučelje | sve prolazi |
| e2e rubni slučajevi | sve prolazi |
| Deset minuta u pregledniku | 0 pogrešaka u konzoli, memorija 35 MB i oko 97 elemenata od početka do kraja |

**Što znači „domena“ u tablici:** pravila igre odigrana su bez preglednika. Automatski igrač hoda, jaše, puca i razgovara kroz iste radnje koje poziva sučelje. „Preglednik“ znači produkcijski build u Chromiumu sa stvarnim tipkama i mišem.

**Cijela kampanja nije odigrana u pregledniku.** Sve četiri rute M01–M09 odigrane su u domeni, a u pregledniku početak igre do razgovora s Miriam.

## Acceptance testovi

| ID | Status | Dokaz |
|---|---|---|
| A01 | Pass | Čista kopija, `npm ci`, `npm run build` |
| A02 | Pass | Preglednik: prazna pohrana, uvod, HUD, upute |
| A03 | Pass | Domena: osam šetnji i jahanja po 60 s; preglednik: hod i galop do grada. Kamera je pregledana na snimkama, ne tijekom 60 s igranja |
| A04 | Pass | Preglednik: ulazak u salon, E, razgovor s Miriam do kraja |
| A05 | Pass | Preglednik: F i galop; domena: izdržljivost i sigurno sjahivanje |
| A06 | Pass | Preglednik: H blizu; domena: daleki konj i zabrana u borbi |
| A07 | Pass | Domena: jedan pogodak i jedan metak; preglednik: hitac troši jedan metak |
| A08 | Pass | Domena |
| A09 | Pass | Domena i preglednik |
| A10 | Pass | Domena |
| A11 | Pass | Domena |
| A12 | Pass | Domena |
| A13 | Pass | Domena |
| A14 | Pass | Domena: ponovljeni događaji daju jednu nagradu |
| A15 | Pass | Domena: svjedok, prijava, potjera |
| A16 | Pass | Domena |
| A17 | Pass | Domena: predaja i plaćanje |
| A18 | Pass | Domena; u pregledniku do etape s kuvertom |
| A19 | Pass | Domena: rano pronađen E1 |
| A20 | Pass | Domena: skupina stiže u sve četiri kampanje. Nije odigrano u pregledniku |
| A21 | Pass | Domena: sva četiri završetka. Nije odigrano u pregledniku |
| A22 | Pass | Domena: različiti ishodi; neovisna mjesta spremanja provjerena su zasebno |
| A23 | Pass | Domena: svijet i razgovori rade nakon kraja, nagrada se ne ponavlja |
| A24 | Pass | Domena: svih pet sporednih poslova i ponovljiva pošta |
| A25 | Pass | Domena: Crane razgovorom, Mabel borbom |
| A26 | Pass | Domena |
| A27 | Pass | Preglednik: spremanje, osvježavanje, Nastavi (etapa i novac); domena: cijelo stanje |
| A28 | Pass | Preglednik: potvrda prije prepisivanja, odustajanje čuva mjesto |
| A29 | Pass | Domena i preglednik |
| A30 | Pass | Domena i preglednik |
| A31 | Pass | Preglednik i domena: ponovljena učitavanja ne umnažaju sučelje ni likove |
| A32 | Pass | Preglednik: simulirani događaj gubitka fokusa pauzira igru i otpušta tipke |
| A33 | Pass | Preglednik: 1024×640, 1366×768, 1920×1080; Esc zatvara gornji zaslon |
| A34 | Pass | Preglednik: niska kvaliteta smanjuje razlučivost i broj poziva crtanja, izbor preživi osvježavanje |
| A35 | Pass | Domena |
| A36 | Pass | Domena: poraz i povratak u ambulantu ne diraju misiju |
| A37 | Pass | Preglednik: odredište s karte i udaljenost u HUD-u |
| A38 | Pass | Preglednik: bez WebGL-a, izgubljen kontekst, nedostupna pohrana |
| A39 | Pass | Preglednik: statični poslužitelj na podputanji `/igra/`, bez vanjskih zahtjeva |
| A40 | Pass | Preglednik: 10 stvarnih minuta automatskog kretanja i otvaranja zaslona; domena: 10 minuta mirovanja bez dvostrukih likova. Čovjek nije igrao |

## Nije provjereno (Not run)

- Broj sličica u sekundi na stvarnoj grafičkoj kartici. Izmjereno je samo oko 0,05 ms po koraku simulacije te do 193, 384 i 433 poziva crtanja (117k–175k, 292k i 430k trokuta) na pet lokacija za nisku, srednju i visoku kvalitetu.
- Dodirne kontrole na stvarnom uređaju; raspored je pregledan u emulaciji.
- Firefox, Safari i čitači zaslona.
- Zvuk sluhom; provjereno je samo da ne izaziva pogreške.

## Poznata ograničenja

- Zaključavanje pokazivača ne radi u `iframe`-u sa `sandbox` bez dopuštenja. Igra to javlja i prelazi na povlačenje mišem.
- Bez trajne pohrane spremanja nestaju pri zatvaranju stranice. Igra upozorava na to i nudi izvoz.
- Skripta ima oko 867 kB (251 kB nakon gzipa), pa prvo učitavanje na sporoj vezi traje dulje.
