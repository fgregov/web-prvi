# Prah i prisega: Dolina vranaca

Izvorna 3D pustolovina otvorenog svijeta za jednog igrača, u pregledniku. Elias Reed, nekadašnji kurir, traži nestalu sestru i otkriva kompaniju koja ljude drži u izmišljenom dugu. Radnja, mjesta i likovi su izmišljeni. Sučelje i tekst su na hrvatskom.

## Pokretanje

Potreban je Node.js 22 ili noviji.

```bash
npm ci
npm run dev       # razvojni poslužitelj
npm run build     # provjera tipova i produkcijski build u dist/
npm run preview   # lokalni pregled builda
npm run test      # testovi domene (Vitest)
npm run e2e       # provjera builda u Chromiumu (treba Playwright)
```

`npm run build:single` dodatno stvara `dist-single/index.html`, cijelu igru u jednoj datoteci.

## Što radi

- Jedinstven svijet 1600 × 1600 m, bez učitavanja između zona: četiri naselja i pet drugih lokacija, ceste, rijeka, mostovi i zgrade s interijerom.
- Glavna priča od devet misija (M01–M09), šest dokaza i četiri završetka. Nakon kraja svijet ostaje otvoren.
- Sedam sporednih poslova i potjernica te ponovljiva poštanska ruta.
- Tri konja s različitim svojstvima, tri oružja, zakloni, izbjegavanje, predaja protivnika.
- Trgovine sa zalihom i radnim vremenom, ucjena i potjera, reputacija kod zajednice, zakona i kompanije.
- Lov, branje kadulje, susreti na cesti, kartaška igra Tri zvona, vrijeme i izmjena dana i noći.
- Automatsko spremanje, tri ručna mjesta, izvoz i uvoz.

## Što je odgođeno

- Pratnja karavane kao zaseban posao, podrška za gamepad i instalacija kao PWA.
- Glazbe nema; svi zvukovi se sintetiziraju u pregledniku.

## Kontrole

| Radnja | Tipka |
|---|---|
| Kretanje | WASD ili strelice |
| Kamera | miš (zaključan pokazivač ili povlačenje) |
| Trk, galop | Shift |
| Izbjegavanje | razmaknica |
| Interakcija | E |
| Uzjaši, sjaši / pozovi konja | F / H |
| Nišanjenje / pucanj | desni gumb ili Q / lijevi gumb |
| Punjenje, izvuci oružje | R, K |
| Oružja 1–3, obrok, tonik, zavoj | 1–3, 4, 5, Z |
| Inventar, karta, dnevnik | I ili Tab, M, J |
| Predaja zakonu | G, kad je ponuđena |
| Pauza | Esc |

Sve tipke osim Esc i Tab mogu se promijeniti u izborniku Kontrole.

**Mobiteli:** osnovne dodirne kontrole (palica, povlačenje kamere, gumbi) postoje, ali su provjerene samo emulacijom dodira. Na stvarnom uređaju nisu isprobane. Računalo je glavna platforma.

## Spremanje

Igra se sprema samo u ovom pregledniku (IndexedDB, uz LocalStorage kao zamjenu). Brisanje podataka preglednika briše i spremanja. Za kopiju otvori **Pauza → Učitaj igru → Izvoz** i preuzmi datoteku ili kopiraj tekst. **Uvezi spremanje** provjerava sadržaj prije zapisivanja i pita prije prepisivanja.

## Objava

Rezultat je statička mapa `dist/`. Nema poslužiteljskog dijela, računa ni ključeva, a sve su putanje relativne, pa radi i na podputanji.

- **Git hosting statičnih stranica:** naredba za build `npm ci && npm run build`, mapa za objavu `dist`.
- **Ručno:** pokreni build i prenesi sadržaj mape `dist/`.

Pojedinosti su u [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Postojeći `.github/workflows/main.yml` pripada drugom (.NET) projektu i ne objavljuje ovu igru.

## Verzije i licence

Three.js 0.188 (MIT), Vite 8.4, TypeScript 7.1, Vitest 5.1; točne verzije su u `package-lock.json`. Fontovi Zilla Slab i Alegreya Sans (SIL OFL 1.1) isporučuju se lokalno. Modeli, teksture, zvukovi i tekst nastaju u kodu ovog projekta. Tekstovi licenci su u `public/licence.txt`.

## Poznata ograničenja

- Potreban je preglednik s WebGL 2. Automatski je provjeren samo Chromium; Firefox i Safari nisu.
- Performanse nisu mjerene na stvarnoj grafičkoj kartici. Za sporija računala služi niska kvaliteta.
- Prikaz je low-poly, a krov zgrade skriva se kad je lik unutra.

Rezultati provjera: [docs/QA.md](docs/QA.md). Dizajn: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).
