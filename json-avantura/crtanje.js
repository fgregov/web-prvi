// Sve što se crta: Json, njegov prijatelj, krajolik i prepreke. Funkcije vraćaju SVG kao tekst.

const BOJE = {
  tirkizna: '#17c3b5', plava: '#3d8bfd', ljubičasta: '#9b5de5', roza: '#ff7ab8',
  crvena: '#f0383f', narančasta: '#ff8a1f', zelena: '#4cb944', bijela: '#fff6e6',
  žuta: '#ffe14d', crna: '#3b3340', siva: '#9b98a6', smeđa: '#9a5b34', zlatna: '#e0a526',
};
const KAPE = ['cilindar', 'kruna', 'šilterica', 'čarobnjak'];

// "Kišobran " i "kisobran" računamo kao istu riječ
const pojednostavi = v => String(v).trim().toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}/gu, '');
const siguran = v => String(v).replace(/[&<>"']/g, z => `&#${z.charCodeAt(0)};`);
const uGranicama = (v, min, max, inace) => typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : inace;
const jeObjekt = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const uTorbi = (d, stvar) => Array.isArray(d.torba) && d.torba.some(s => pojednostavi(s) === pojednostavi(stvar));

function bojaOd(ime) {
  if (typeof ime !== 'string') return BOJE.tirkizna;
  const nasa = Object.keys(BOJE).find(b => pojednostavi(b) === pojednostavi(ime));
  if (nasa) return BOJE[nasa];
  // prihvati i "#ff0000" i engleska imena poput "tomato"
  return /^(#[0-9a-f]{3,8}|[a-z]+)$/i.test(ime) && CSS.supports('color', ime) ? ime : BOJE.tirkizna;
}

function kapaSvg(ime) {
  switch (pojednostavi(ime ?? '')) {
    case 'cilindar': return `<path d="M-25-162h50l-4 44h-42z" fill="#2b0d31"/><path d="M-22-132h44l-1 11h-42z" fill="#ff4f79"/><path d="M12-162h13l-4 44h-9z" fill="#fff" opacity=".14"/><rect x="-42" y="-122" width="84" height="10" rx="5" fill="#2b0d31"/>`;
    case 'kruna': return `<path d="M-30-112l-6-40 18 16 18-26 18 26 18-16-6 40z" fill="#ffc21a" stroke="#a86400" stroke-width="3" stroke-linejoin="round"/><circle cy="-126" r="5" fill="#f0383f"/><circle cx="-18" cy="-122" r="3.5" fill="#3d8bfd"/><circle cx="18" cy="-122" r="3.5" fill="#3d8bfd"/>`;
    case 'silterica': return `<path d="M-34-108q0-34 34-34t34 34z" fill="#f0383f"/><path d="M8-141q26 5 26 33h-14q0-22-12-33z" fill="#000" opacity=".15"/><path d="M20-116q34-2 44 12-30-4-60 0z" fill="#b81f2b"/><circle cy="-143" r="4" fill="#b81f2b"/>`;
    case 'carobnjak': return `<path d="M-32-112Q-8-150 10-184q0 40 24 72z" fill="#5b36c9"/><path d="M10-184q0 40 24 72H16Q6-150 10-184z" fill="#000" opacity=".18"/><path d="M-4-140l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffe14d"/><ellipse cy="-112" rx="48" ry="8" fill="#43259c"/>`;
    default: return '';
  }
}

// Json: glava i tijelo u jednom, a ruke su mu vitičaste zagrade.
function jsonSvg(d, { raspolozenje = 'dobro', kisobran = false } = {}) {
  const boja = bojaOd(d.boja);
  const spava = d.budan === false;
  const tijelo = jeObjekt(d.tijelo) ? d.tijelo : {};
  const s = 'visina' in tijelo ? .3 + .16 * uGranicama(tijelo.visina, .5, 9, 4.4) : 1;
  const n = Math.round(uGranicama(tijelo.noge, 0, 8, 2));
  const cizme = uTorbi(d, 'čizme');

  const noge = Array.from({ length: n }, (_, k) => {
    const x = n === 1 ? 0 : -24 + 48 * k / (n - 1);
    const stopalo = cizme
      ? `<path d="M${x - 8}-20h15v9q11 0 11 11h-26z" fill="#ffd23f" stroke="#a86400" stroke-width="2"/>`
      : `<path d="M${x - 6} 0q0-10 10-10 11 0 11 10z" fill="var(--crta)"/>`;
    return `<g class="noga ${k % 2 ? 'par' : ''}"><path d="M${x}-32V-6" stroke="var(--crta)" stroke-width="8"/>${stopalo}</g>`;
  }).join('');

  const zagrada = 'M-46-108q-15 0-15 16v11q0 12-11 14 11 2 11 14v11q0 16 15 16';
  const oci = spava
    ? '<path d="M-24-82q8 8 16 0M8-82q8 8 16 0" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/>'
    : [-15, 17].map(x => `<g class="oko"><ellipse cx="${x}" cy="-84" rx="11" ry="13" fill="#fff"/><circle cx="${x + (raspolozenje === 'lose' ? 0 : 3)}" cy="${raspolozenje === 'lose' ? -80 : -84}" r="6" fill="#2b0d31"/><circle cx="${x + 5}" cy="-87" r="2" fill="#fff"/></g>`).join('');
  const usta = spava ? '<circle cx="1" cy="-62" r="4" fill="#2b0d31"/>'
    : raspolozenje === 'lose' ? '<path d="M-8-58q9-9 18 0" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/>'
    : raspolozenje === 'super' ? '<path d="M-12-67h26q-2 15-13 15t-13-15z" fill="#2b0d31"/><path d="M-6-55q7-6 14 0-7 5-14 0z" fill="#ff6f91"/>'
    : '<path d="M-9-65q10 10 20 0" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/>';

  return `<g transform="scale(${s})">
    <ellipse cy="1" rx="50" ry="6" fill="#000" opacity=".25"/>
    ${kisobran ? '<path d="M66-52V-206" stroke="#2b0d31" stroke-width="5"/><path d="M-62-168Q-46-232 28-232t90 64q-15-13-30 0-15-13-30 0-15-13-30 0-15-13-30 0-15-13-30 0-15-13-30 0z" fill="#ff4f79"/><path d="M28-232q74 0 90 64-15-13-30 0-8-44-60-64z" fill="#000" opacity=".15"/>' : ''}
    <g class="dio d-noge">${noge}</g>
    <g class="disi">
      <g class="dio d-lijevo"><path d="${zagrada}" fill="none" stroke="var(--crta)" stroke-width="10" stroke-linecap="round"/></g>
      <g class="dio d-desno"><path d="${zagrada}" transform="scale(-1 1)" fill="none" stroke="var(--crta)" stroke-width="10" stroke-linecap="round"/></g>
      <g class="dio d-tijelo">
        <path d="M-40-78q0-40 40-40t40 40v28q0 28-28 28h-24q-28 0-28-28z" fill="${boja}"/>
        <path d="M-40-66q8 32 42 33 28 0 38-22v5q0 28-28 28h-24q-28 0-28-28z" fill="#2b0d31" opacity=".18"/>
        <path d="M-30-92q6-17 22-19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>
        <path d="M-32-66h9M25-66h9" stroke="#ff4f79" stroke-width="7" stroke-linecap="round" opacity=".55"/>
        ${oci}${usta}
        <rect x="-29" y="-47" width="58" height="17" rx="6" fill="#fffaf0"/>
        <text class="mono" y="-34" text-anchor="middle" font-size="12" fill="#2b0d31">${siguran(String(d.ime ?? '?').slice(0, 7))}</text>
      </g>
      <g class="dio d-kapa">${kapaSvg(d.kapa)}</g>
    </g>
    ${spava ? [0, 1, 2].map(k => `<text class="zzz mono" style="--d:${k * .8}s" x="${44 + k * 16}" y="${-118 - k * 20}" font-size="${18 + k * 6}" fill="var(--crta)">z</text>`).join('') : ''}
  </g>`;
}

function prijateljSvg(p) {
  const vrsta = pojednostavi(p.vrsta ?? '');
  const oci = '<circle cx="24" cy="-58" r="4" fill="#2b0d31"/><circle cx="42" cy="-58" r="4" fill="#2b0d31"/>';
  const noge = b => [-24, -10, 10, 22].map((x, k) => `<g class="noga ${k % 2 ? 'par' : ''}"><path d="M${x}-20V-3" stroke="${b}" stroke-width="9" stroke-linecap="round"/></g>`).join('');
  const crtezi = {
    pas: `<path class="rep" d="M-34-36q-20-6-18-28" fill="none" stroke="#9a5b34" stroke-width="9" stroke-linecap="round"/>${noge('#9a5b34')}<rect x="-38" y="-48" width="70" height="34" rx="17" fill="#c9824c"/><circle cx="32" cy="-58" r="23" fill="#c9824c"/><path d="M12-76q-14 4-10 32 12 2 16-22zM50-76q14 4 11 32-11 2-15-22z" fill="#9a5b34"/><ellipse cx="34" cy="-48" rx="12" ry="9" fill="#ffe9cf"/><ellipse cx="35" cy="-52" rx="5" ry="3.5" fill="#2b0d31"/>${oci}`,
    macka: `<path class="rep" d="M-34-30q-26-8-16-46" fill="none" stroke="#6f6a80" stroke-width="7" stroke-linecap="round"/>${noge('#6f6a80')}<rect x="-38" y="-46" width="68" height="32" rx="16" fill="#8e89a3"/><path d="M12-70l2-24 16 12h6l16-12 2 24z" fill="#8e89a3"/><circle cx="33" cy="-58" r="22" fill="#8e89a3"/><path d="M30-50h6l-3 4z" fill="#ff7ab8"/><path d="M8-52l14 3M8-44l14-1M58-52l-14 3M58-44l-14-1" stroke="#fffaf0" stroke-width="2"/>${oci}`,
    robot: `<path d="M33-84v-12" stroke="#5a6b7b" stroke-width="4"/><circle cx="33" cy="-98" r="5" fill="#f0383f"/>${noge('#5a6b7b')}<rect x="-34" y="-50" width="66" height="34" rx="5" fill="#a9bccb"/><rect x="10" y="-84" width="46" height="42" rx="6" fill="#c9d8e3"/><rect x="16" y="-68" width="34" height="18" rx="4" fill="#fffaf0"/><path d="M-24-34h34" stroke="#5a6b7b" stroke-width="4" stroke-dasharray="6 5"/>${oci}`,
  };
  const cudo = `${noge('#7a2fa0')}<path d="M-34-14q-10-70 34-74t48 40q4 34-10 34z" fill="#b455e0"/><path d="M-8-86l-8-18 18 14zM28-82l14-16-2 22z" fill="#ffe14d"/><path d="M16-40q14 10 26 0" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/>${oci}`;
  const ime = String(p.ime ?? p.vrsta ?? '').slice(0, 10);
  return `<ellipse cx="4" cy="1" rx="46" ry="5" fill="#000" opacity=".25"/><g class="disi">${crtezi[vrsta] ?? cudo}</g>
    ${ime ? `<g transform="translate(6 -118)"><rect x="${-ime.length * 5 - 8}" y="-15" width="${ime.length * 10 + 16}" height="22" rx="8" fill="#fffaf0"/><text class="mono" y="2" text-anchor="middle" font-size="15" fill="#2b0d31">${siguran(ime)}</text></g>` : ''}`;
}

// Krajolik je širi od slike da popuni i široke ekrane.
const TLO = 372;
function brda(y, visina, korak, pomak, boja) {
  let put = `M-1400 600V${y}`;
  for (let x = -1400 + pomak, k = 0; x < 2200; x += korak, k++) put += `Q${x + korak / 2} ${y - visina * (k % 3 === 1 ? 1.5 : k % 3 === 2 ? .7 : 1)} ${x + korak} ${y}`;
  return `<path d="${put}V600z" fill="${boja}"/>`;
}
const oblak = (x, y, s, o = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-60 20q-26 0-26-20t26-20q4-30 36-30 24 0 32 20 10-8 24-4 16 4 16 18 22 2 22 18t-22 18z" fill="var(--oblak)" opacity="${o}"/>`;
const pozadinaSvg = () => `
  <circle cx="560" cy="120" r="52" fill="var(--sunce)"/>
  ${oblak(-240, 90, 1)}${oblak(400, 62, .7, .9)}${oblak(860, 110, 1.2)}
  ${brda(318, 120, 420, -90, 'var(--brdo1)')}
  ${brda(342, 90, 310, 40, 'var(--brdo2)')}
  ${brda(366, 56, 230, -30, 'var(--brdo3)')}
  <rect x="-1400" y="${TLO}" width="3600" height="400" fill="var(--tlo)"/>
  <rect x="-1400" y="${TLO}" width="3600" height="9" fill="var(--rub)"/>
  ${[-380, -150, 70, 250, 540, 700, 900, 1080].map((x, k) => `<path d="M${x} ${TLO + 2}q-3-14-11-19 11 1 14 11 1-16 10-23-3 13-1 22 5-8 13-8-9 6-11 17z" fill="${k % 2 ? 'var(--brdo3)' : 'var(--rub)'}"/>`).join('')}
  ${[[-90, 420, 9], [120, 440, 12], [330, 452, 7], [610, 430, 10], [820, 446, 8]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.6}" ry="${r}" fill="var(--rub)" opacity=".6"/>`).join('')}`;

const zastava = `<path d="M668 ${TLO}V232" stroke="var(--crta)" stroke-width="7" stroke-linecap="round"/><path d="M668 236q-22-12-40 0t-36 0v44q18 12 36 0t40 0z" fill="#ff4f79"/><text class="mono" x="630" y="267" text-anchor="middle" font-size="24" fill="#fffaf0">{ }</text>`;

const planina = `<path d="M336 ${TLO}V280q-14-60 30-96 30-52 84-50 40-34 66 8 46 10 50 62 20 30 10 76v92H432v-72q0-42-34-42t-38 42v72z" fill="#8a5a78"/><path d="M516 142q46 10 50 62 20 30 10 76v92h-34q20-130-26-230z" fill="#2b0d31" opacity=".2"/><path d="M378 206q20-32 46-36M462 160q18-8 30 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".3"/><text class="mono" x="474" y="222" text-anchor="middle" font-size="20" fill="#fffaf0">visina ≤ 2</text>`;

const PREPREKE = {
  livada: { iza: zastava },
  igraonica: { iza: zastava },
  krevet: {
    iza: `${zastava}<rect x="148" y="236" width="16" height="136" rx="6" fill="#7b3b1d"/><rect x="156" y="318" width="220" height="34" fill="#a5562c"/><rect x="164" y="272" width="86" height="52" rx="22" fill="#fffaf0"/>`,
    ispred: `<path d="M190 312q50-18 100-6t84 0v38H164q0-24 26-32z" fill="#3d8bfd"/><path d="M190 312q50-18 100-6t84 0v11q-34 10-84 2t-116 8q4-10 16-15z" fill="#bfe0ff"/><rect x="156" y="340" width="222" height="15" fill="#7b3b1d"/><rect x="368" y="290" width="16" height="82" rx="6" fill="#7b3b1d"/>`,
  },
  provalija: {
    iza: `${zastava}<path d="M318 ${TLO}h144q-8 40 4 74-8 26-76 26t-76-26q12-34 4-74z" fill="var(--jama)"/><path d="M196 ${TLO}v-46" stroke="#7b3b1d" stroke-width="7"/><rect x="164" y="298" width="64" height="34" rx="5" fill="#c9824c"/><text class="mono" x="196" y="322" text-anchor="middle" font-size="20" fill="#2b0d31">3 m</text>`,
  },
  vrata: {
    iza: `${zastava}<path d="M300 ${TLO}v-60" stroke="#7b3b1d" stroke-width="7"/><rect x="244" y="272" width="112" height="46" rx="6" fill="#c9824c"/><text class="mono" x="300" y="291" text-anchor="middle" font-size="13" fill="#2b0d31">lozinka je</text><text class="mono" x="300" y="309" text-anchor="middle" font-size="17" fill="#2b0d31">sezam</text>
      <path d="M384 ${TLO}V178h28v-22h28v22h28v-22h28v22h28v-22h28v22h22v194z" fill="#8a7f9c"/><path d="M540 178h34v194h-34z" fill="#2b0d31" opacity=".2"/><path d="M400 210h34M490 200h34M396 262h22M536 246h26M530 312h34" stroke="#6b617d" stroke-width="5" stroke-linecap="round"/>
      <path d="M430 ${TLO}V262q0-46 46-46t46 46v110z" fill="#1f0724"/>
      <g id="krilo"><path d="M430 ${TLO}V262q0-46 46-46t46 46v110z" fill="#a5562c"/><path d="M454 222v150M476 217v155M498 222v150" stroke="#7b3b1d" stroke-width="4"/><circle cx="460" cy="272" r="11" fill="#fff"/><circle cx="492" cy="272" r="11" fill="#fff"/><circle cx="456" cy="275" r="5" fill="#2b0d31"/><circle cx="488" cy="275" r="5" fill="#2b0d31"/><path d="M446 254l20 6M506 254l-20 6" stroke="#2b0d31" stroke-width="5" stroke-linecap="round"/><path d="M462 306q14-9 28 0" fill="none" stroke="#2b0d31" stroke-width="5" stroke-linecap="round"/><circle cx="508" cy="318" r="6" fill="#ffc21a"/></g>`,
  },
  pljusak: {
    iza: `${zastava}<ellipse cx="430" cy="${TLO + 5}" rx="130" ry="9" fill="#3d8bfd" opacity=".8"/>`,
    ispred: `${Array.from({ length: 22 }, (_, k) => `<path class="kap" style="--d:${-(k * .37 % .7).toFixed(2)}s" d="M${330 + k * 10} ${150 + k * 53 % 40}l-3 20" stroke="#3d8bfd" stroke-width="5" stroke-linecap="round"/>`).join('')}<path d="M320 160q-34-2-34-30t36-30q6-44 54-44 34 0 48 30 16-14 38-6 24 8 24 28 38 0 38 27t-36 25z" fill="#5d5474"/><path d="M288 142q8 18 32 18h168q28-1 34-16-20 6-60 2t-90 2-84-6z" fill="#2b0d31" opacity=".25"/><path d="M372 112l16 6M428 112l-16 6" stroke="#fffaf0" stroke-width="5" stroke-linecap="round"/><path d="M388 138q12-8 24 0" fill="none" stroke="#fffaf0" stroke-width="5" stroke-linecap="round"/>`,
  },
  tunel: {
    iza: `${zastava}<path d="M352 ${TLO}v-74q0-58 58-58h60v132z" fill="#1f0724"/>${planina}`,
    // desna polovica stijene još jednom ispred: Json uđe u otvor i nestane iza nje
    ispred: `<clipPath id="desno"><rect x="432" width="300" height="470"/></clipPath><g clip-path="url(#desno)">${planina}</g>`,
  },
  kamen: {
    iza: zastava,
    ispred: `<g id="kamen"><path d="M-78 6q-4-50 34-74 42-22 80 6 44 26 40 72-6 46-46 62-46 14-80-10-26-22-28-56z" fill="#8f86a3"/><path d="M36-62q44 26 40 72-6 46-46 62-34 10-62-2 66-40 68-132z" fill="#2b0d31" opacity=".22"/><path d="M-46-32q12-20 32-24M-30 18l16 12 4 20M20-20l14 14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".35"/></g>`,
  },
  zmaj: {
    iza: `<g id="zmaj"><path class="rep" d="M636 356q70 10 66-60-2-20 14-30" fill="none" stroke="#d63b1f" stroke-width="20" stroke-linecap="round"/>
      <path d="M596 236q26-96 104-100-26 24-20 50-24-6-32 20-24-2-28 34z" fill="#b32a4b"/>
      <path d="M466 ${TLO}q-10-84 44-112 70-30 120 18 40 42 22 94z" fill="#ff6a3d"/><path d="M640 292q20 34 12 80h-60q46-20 48-80z" fill="#2b0d31" opacity=".18"/><path d="M482 ${TLO}q-6-62 38-82 34 20 30 82z" fill="#ffe0b0"/><path d="M486 330h58M484 350h64" stroke="#ff6a3d" stroke-width="4" opacity=".5"/>
      <path d="M424 226q-10-62 56-72 70-6 72 58 0 50-46 62-70 8-82-48z" fill="#ff6a3d"/><path d="M414 222q0-20 30-22 28 0 28 26t-28 26q-28 0-30-30z" fill="#ff8a5c"/><circle cx="430" cy="216" r="4" fill="#2b0d31"/><circle cx="446" cy="214" r="4" fill="#2b0d31"/>
      <text class="mono" x="470" y="166" font-size="56" fill="#b32a4b">&lt;</text><text class="mono" x="512" y="172" font-size="56" fill="#b32a4b">&gt;</text>
      <g id="ljut"><circle cx="482" cy="194" r="13" fill="#fff"/><circle cx="477" cy="197" r="6" fill="#2b0d31"/><path d="M464 174l30 12" stroke="#2b0d31" stroke-width="6" stroke-linecap="round"/><path d="M424 240q18-8 40 2" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/></g>
      <g id="sretan" opacity="0"><path d="M470 196q12-14 24 0" fill="none" stroke="#2b0d31" stroke-width="6" stroke-linecap="round"/><path d="M424 236q20 16 40 0" fill="none" stroke="#2b0d31" stroke-width="4" stroke-linecap="round"/><path d="M392 150q-18-24-32-6-8 14 14 32l22 16 14-24q12-26-6-28-10 0-12 10z" fill="#ff4f79"/></g>
      <g transform="translate(518 334)"><rect x="-44" y="-17" width="88" height="25" rx="7" fill="#2b0d31"/><text id="oznaka" class="mono" y="1" text-anchor="middle" font-size="17" fill="#ffe14d">&lt;zmaj&gt;</text></g></g>`,
    ispred: `<g id="plamen" opacity="0"><path d="M412 238q-60-46-130-30 34 12 26 26-50-6-86 24 50-4 66 16-26 12-30 32 84-6 154-52z" fill="#ff8a1f"/><path d="M408 240q-46-22-90-10 24 14 10 26-28 2-40 16 66 2 118-24z" fill="#ffe14d"/></g><g id="dar" opacity="0"><rect x="-46" y="-16" width="92" height="28" rx="8" fill="#ffe14d"/><text class="mono" y="4" text-anchor="middle" font-size="17" fill="#2b0d31">&lt;/zmaj&gt;</text></g>`,
  },
};
