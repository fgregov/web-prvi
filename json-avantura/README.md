# Jsonova avantura

Igra u kojoj je glavni lik Json. Igrač uređuje njegov JSON zapis, a Json se na sceni odmah mijenja.
Osam razina prolazi kroz sve što JSON ima: tekst, brojeve, `true`/`false`, `null`, liste i objekte.

## Pokretanje

Otvori `index.html` u pregledniku. Ne treba ništa instalirati.

## Datoteke

| Datoteka | Što je u njoj |
| --- | --- |
| `index.html` | stranica i **sve razine u JSON-u** (`<script type="application/json" id="podaci">`) |
| `json-citac.js` | čita JSON i objašnjava greške na hrvatskom |
| `crtanje.js` | crta Jsona, prijatelje i prepreke (SVG) |
| `app.js` | tijek igre, uređivač i animacije |
| `style.css` | izgled, svijetla i tamna tema |

## Kako dodati razinu

U `index.html` dopiši objekt u listu razina, prije Igraonice (ona mora ostati zadnja):

```json
{
  "scena": "livada",
  "naslov": "Gladni Json",
  "opis": "Json je gladan.",
  "zadatak": "Dodaj `\"burek\"` u `torba`.",
  "savjet": "Tekst u listi ide u navodnike.",
  "govori": "Kruli mi u zagradama.",
  "uspjeh": "Njam!",
  "nauci": "Lista može biti i prazna: `[]`.",
  "pocetak": ["{", "  \"ime\": \"Json\",", "  \"torba\": []", "}"],
  "uvjeti": [
    { "put": "torba", "tip": "lista", "pravilo": "sadrzi", "vrijednost": "burek", "krivo": "Još sam gladan." }
  ]
}
```

- `scena`: `livada`, `krevet`, `provalija`, `vrata`, `pljusak`, `tunel`, `kamen` ili `zmaj`
- `tip`: `tekst`, `broj`, `boolean`, `lista` ili `objekt`
- `pravilo` (nije obavezno): `jednako`, `min`, `max` ili `sadrzi`
- `put` može ići u dubinu, na primjer `tijelo.visina`
