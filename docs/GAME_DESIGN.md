# Dizajn igre

## Priča

Eleanor Reed istraživala je knjige kompanije Gray Lantern i nestala. Brat Elias, nekadašnji kurir, prati njezine poruke i otkriva da se izmišljenim dugom ljudi drže u prisilnom radu, i da je neke od tih spisa sam prenosio. Ljudi iz baraka, Mercy Stationa i Copper Benda nositelji su otpora; Elias im pomaže, ne spašava ih umjesto njih. Svjedočanstva se uzimaju samo uz pristanak. Nasilje je bez grafičkih prikaza.

## Glavne misije

| Misija | Sažetak | Izbor |
|---|---|---|
| M01 Pismo pod zvonom | Dolazak u Last Ember, Miriam, Eleanorina kuverta | |
| M02 Računi od pepela | Clara Moss i dužnička knjiga (E1) | prijepis uz njezinu dozvolu ili javni zapis; zaštita svjedokinje |
| M03 Ljudi bez broja | Amos, Lottie, zalihe za sklonište (E2) | kako pristupiti svjedočenju |
| M04 Konji preko rijeke | Trag, umirivanje i povratak kobile Juniper | |
| M05 Srebrni pečat | Krijumčari u rudniku (E3) | borba ili Jonahova pomoć; suradnja sa šerificom |
| M06 Glas iza vrata | Dvije poruke i sef postaje (E4) | |
| M07 Svjetiljke pred zoru | Izvlačenje petero ljudi iz kompleksa (E5) | javni nalog ili noćni ulaz |
| M08 Dug krvi, dug istine | Glavna knjiga (E6) i Silas Vane | uhićenje, razotkrivanje ili obračun |
| M09 Prisega doline | Sastanak u salonu | kome pripadaju dokazi |

Dokaz pronađen prije pripadne etape priznaje se kad etapa počne. Nagrade se isplaćuju jednom po ključu instance.

## Završeci

Računaju se jednom, u M09, ovim redom:

1. **Pobjeda bez mira** ako je sukob završio osvetom.
2. **Zora nad dolinom** ako dokazi idu neovisnoj istrazi, svih je šest, zajednica je barem 30 i ima barem tri saveznika.
3. **Zakon i pepeo** ako dokazi idu sudu i ima ih barem četiri.
4. **Dolina bira vlastiti put** ako dokazi ostaju zajednici.
5. Inače **Pobjeda bez mira**.

## Svijet

Last Ember, Copper Bend, Willow Crossing i Mercy Station su naselja. Ashfall Canyon, Pineglass Ridge, Gray Lantern Yards, Widow's Ford i Crow's Rest su ostale lokacije. Jedna stvarna sekunda je jedna minuta igre, dan traje 24 minute. Vrijeme je vedro, prašnjavo, oblačno ili kišno.

## Sporedni sadržaj

Izgubljeno sedlo, Paket za Mercy, Tragovi uz rijeku, Rudarska pošiljka, Pismo bez adrese, potjernice za Dustyja Cranea i Mabel Quick (razgovor ili borba) i ponovljiva Poštanska ruta. Uz to lov, branje kadulje, šest otkrića, Tri zvona, krađa s posljedicama i pet vrsta susreta na cesti.

## Ekonomija

Novac je cijeli broj centi. Početak je $25.

| Stavka | Kupnja | Prodaja |
|---|---|---|
| Municija (6) | $3 | $1 |
| Zavoj | $5 | $2 |
| Obrok | $3 | $1 |
| Tonik | $7 | $3 |
| Hrana za konja | $3 | $1 |
| Jelenja / zečja koža | | $10 / $6 |
| Copper Carbine / Dust Twin | $75 / $60 | |
| Dustrunner / Ironhoof | $85 / $110 | |

Reputacija zajednice mijenja kupovne cijene od −15 % do +20 %, ali kupnja je uvijek skuplja od prodaje. Zaliha se obnavlja svakog dana igre. Liječenje je $8, soba $5, najveći ulog u kartama $2. Glavna priča nagrađuje s ukupno $307.

## Zakon

Prekršaj postaje potjera tek kad ga svjedok prijavi (2,5 s). Razine su 1 do 3, s najviše 1, 3 ili 5 zamjenika. Nakon 20 s bez kontakta počinje traženje, a zatim razina pada svakih 12 s. Ucjena ostaje i nakon bijega; plaća se šerifici ili predajom.

## AI

- Stanovnici imaju dnevni raspored, idu po mreži putova i bježe od pucnjave. Ključni likovi ne mogu trajno nestati.
- Protivnici prolaze kroz stanja mirovanje, uzbuna, borba, zaklon, potraga, predaja i poraz. Vide unutar vidnog polja i samo bez prepreke.
- Pratnja slijedi igrača putovima, a zapelog člana sustav vraća na prohodno mjesto.
- Put unutar naselja računa A* na mreži od 1 m, između naselja graf cesta.

## Arhitektura

`src/systems` i `src/world` ne ovise o pregledniku i mogu se odigrati u testu. `src/render` samo čita stanje. `src/ui` poziva radnje domene. Simulacija radi u fiksnom koraku od 1/60 s, a prikaz interpolira.
