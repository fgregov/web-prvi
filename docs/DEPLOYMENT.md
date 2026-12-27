# Objava

## Build

```bash
npm ci
npm run build
```

Rezultat je `dist/`: `index.html`, jedna skripta, jedan stil, fontovi i `licence.txt`. Ukupno oko 1,1 MB nekomprimirano, od toga skripta oko 250 kB nakon gzipa.

## Hosting

Dovoljan je bilo koji poslužitelj statičkih datoteka.

- **Putanje su relativne** (`base: './'`), pa igra radi u korijenu domene i na podputanji. Provjera `npm run e2e` poslužuje je na `/igra/`.
- Nema usmjeravanja na klijentu, pa pravila za preusmjeravanje na `index.html` nisu potrebna.
- Datoteke s ekstenzijama `.js`, `.css` i `.woff2` trebaju uobičajene MIME tipove.
- Otvaranje `index.html` izravno s diska (`file://`) nije podržano jer preglednik blokira module.

### Objava iz Gita

Većina usluga traži tri podatka: granu, naredbu za build (`npm ci && npm run build`) i mapu za objavu (`dist`). Node.js mora biti verzije 22 ili novije. Varijable okruženja nisu potrebne.

### Ručni prijenos

Pokreni build i prenesi sadržaj mape `dist/`, ne samu mapu, u korijen stranice.

### Jedna datoteka

`npm run build:single` stvara `dist-single/index.html` s ugrađenom skriptom, stilom i fontovima.

## HTTPS i cache

- Koristi HTTPS. Kopiranje izvoza u međuspremnik traži siguran kontekst; bez njega ostaje ručno označavanje teksta.
- Datoteke u `assets/` imaju sažetak u nazivu i mogu se trajno keširati. `index.html` neka se uvijek provjerava (`no-cache`).
- Ako stranica igru ugrađuje u `iframe` sa `sandbox`, potreban je barem `allow-scripts`. Bez `allow-pointer-lock` kamera radi povlačenjem miša, a bez `allow-same-origin` spremanja traju samo dok je stranica otvorena.

## Spremanja

Spremanja su vezana uz domenu i preglednik. Promjena domene ostavlja stara spremanja na staroj adresi, pa ih igrači prije selidbe trebaju izvesti. Sinkronizacije u oblaku nema; sučelje `SaveRepository` u `src/systems/SaveSystem.ts` predviđeno je mjesto za nju.
