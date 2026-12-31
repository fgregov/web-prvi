// Tijek igre: razine, uređivač, provjera zapisa i pokretanje scene.
{
  const $ = id => document.getElementById(id);
  const RAZINE = JSON.parse($('podaci').textContent);
  const IGRAONICA = RAZINE.length - 1;
  const SPREMNIK = 'jsonova-avantura';
  const zapis = $('zapis');

  // ---------- stanje igre ----------
  let stanje = { razina: 0, gotove: [], tekstovi: {} };
  let podaci = {};              // zadnji valjani zapis
  let jeLiObjekt = true;        // je li cijeli zapis objekt, a ne npr. lista ili broj
  let greska = null;            // { greska, redak } ili null
  let raspolozenje = 'dobro';
  let mjesto = { x: 0, y: 0, s: 1, o: 1 };
  let prijateljX = 60;
  let voznja = 0;               // broj pokretanja; promjena prekida staru animaciju
  let zadnjiCrtez = '';

  const razina = () => RAZINE[stanje.razina];
  const spremi = () => { try { localStorage.setItem(SPREMNIK, JSON.stringify(stanje)); } catch { /* bez spremanja igra i dalje radi */ } };

  // Priprema teksta iz podataka: `ovo` postaje <code>ovo</code>
  const oznaci = t => siguran(t).replace(/`([^`]+)`/g, '<code>$1</code>');

  // ---------- provjera uvjeta razine ----------
  const tipOd = v => v === null ? 'null' : Array.isArray(v) ? 'lista' : { number: 'broj', string: 'tekst', boolean: 'boolean', object: 'objekt' }[typeof v];
  const NAZIV = { broj: 'broj', tekst: 'tekst', boolean: 'true ili false', lista: 'lista', objekt: 'objekt', null: 'null' };
  const KAKO = {
    broj: 'Broj se piše bez navodnika.',
    boolean: 'Napiši true ili false, bez navodnika.',
    tekst: 'Tekst ide u dvostruke navodnike.',
    lista: 'Lista ide u uglate zagrade [ ].',
    objekt: 'Objekt ide u vitičaste zagrade { }.',
  };
  const PRAVILA = {
    jednako: (v, cilj) => typeof v === 'string' ? pojednostavi(v) === pojednostavi(cilj) : v === cilj,
    min: (v, cilj) => v >= cilj,
    max: (v, cilj) => v <= cilj,
    sadrzi: (v, cilj) => v.some(c => typeof c === 'string' && pojednostavi(c) === pojednostavi(cilj)),
  };

  function provjeri(uvjeti, d) {
    if (!jeLiObjekt) return 'Ja sam objekt! Počni s { i završi s }';
    for (const u of uvjeti) {
      let v = d;
      for (const k of u.put.split('.')) {
        if (!jeObjekt(v) || !Object.hasOwn(v, k)) return `U zapisu nema ključa "${k}".`;
        v = v[k];
      }
      if (tipOd(v) !== u.tip) return `"${u.put.split('.').pop()}" je sada ${NAZIV[tipOd(v)]}. ${KAKO[u.tip]}`;
      if (u.pravilo && !PRAVILA[u.pravilo](v, u.vrijednost)) return u.krivo;
    }
    return null;
  }

  // ---------- crtanje ----------
  function nacrtaj() {
    const scena = razina().scena;
    const crtez = jsonSvg(podaci, { raspolozenje: greska ? 'lose' : raspolozenje, kisobran: ['pljusak', 'igraonica'].includes(scena) && uTorbi(podaci, 'kišobran') });
    if (crtez !== zadnjiCrtez) {
      $('lik').innerHTML = zadnjiCrtez = crtez;
      $('lik').getBoundingClientRect();   // da se dijelovi glatko slože, a ne skoče na mjesto
    }
    $('lik').classList.toggle('raspad', !!greska);
    $('lik').setAttribute('transform', `translate(${mjesto.x} ${mjesto.y}) scale(${mjesto.s})`);
    $('lik').setAttribute('opacity', mjesto.o);
    const p = podaci.prijatelj;
    $('prijatelj').innerHTML = jeObjekt(p) ? `<g transform="translate(${prijateljX} ${TLO})">${prijateljSvg(p)}</g>` : '';
  }
  const pomakni = promjena => {
    Object.assign(mjesto, promjena);
    $('lik').setAttribute('transform', `translate(${mjesto.x} ${mjesto.y}) scale(${mjesto.s})`);
    $('lik').setAttribute('opacity', mjesto.o);
  };

  function reci(tekst) {
    const o = $('oblacic');
    o.textContent = tekst;
    if (!tekst) return;
    const okvir = $('scena').getBoundingClientRect(), lik = $('lik').getBoundingClientRect();
    const sredina = lik.left + lik.width / 2 - okvir.left;
    const x = Math.max(12, Math.min(okvir.width - o.offsetWidth - 12, sredina - 40));
    const dno = Math.min(okvir.height - o.offsetHeight - 4, okvir.bottom - lik.top + 10);
    o.style.left = x + 'px';
    o.style.bottom = dno + 'px';
    o.style.setProperty('--rep', Math.max(18, Math.min(o.offsetWidth - 18, sredina - x)) + 'px');
  }

  // ---------- pokret ----------
  const mirno = matchMedia('(prefers-reduced-motion: reduce)');
  function kreci(ms, korak) {
    const moja = voznja;
    return new Promise(gotovo => {
      let pocetak;
      const slika = t => {
        if (moja !== voznja) return;            // razina je promijenjena, odustani
        pocetak ??= t;
        const p = mirno.matches ? 1 : Math.min(1, (t - pocetak) / ms);
        korak(p);
        p < 1 ? requestAnimationFrame(slika) : gotovo();
      };
      requestAnimationFrame(slika);
    });
  }
  const cekaj = ms => kreci(ms, () => {});
  const izmedu = (a, b, p) => a + (b - a) * p;
  async function hodaj(x, prijatelj = false) {
    const od = mjesto.x, pOd = prijateljX;
    $('lik').classList.add('hoda');
    if (prijatelj) $('prijatelj').classList.add('hoda');
    await kreci(Math.abs(x - od) * 4.2, p => {
      pomakni({ x: izmedu(od, x, p) });
      if (prijatelj) { prijateljX = izmedu(pOd, pOd + x - od, p); $('prijatelj').firstElementChild?.setAttribute('transform', `translate(${prijateljX} ${TLO})`); }
    });
    $('lik').classList.remove('hoda');
    $('prijatelj').classList.remove('hoda');
  }
  function skoci(x, visina, y = TLO, ms = 750) {
    const od = { ...mjesto };
    return kreci(ms, p => pomakni({ x: izmedu(od.x, x, p), y: izmedu(od.y, y, p) - visina * 4 * p * (1 - p) }));
  }
  const osjecaj = r => { raspolozenje = r; nacrtaj(); };
  const veselje = async () => { osjecaj('super'); await skoci(mjesto.x, 46, TLO, 380); await skoci(mjesto.x, 30, TLO, 320); };
  const vidi = (id, da) => $(id).setAttribute('opacity', da ? 1 : 0);

  // Svaka scena: gdje Json stoji, što se dogodi kad uspije i kad ne uspije.
  const SCENE = {
    livada: { x: 130, async uspjeh() { await hodaj(545); } },
    igraonica: {
      x: 170,
      async uspjeh() {
        if (podaci.budan === false) return;
        await hodaj(340, true);
        await skoci(400, uGranicama(podaci.skok, 0, 9, 1) * 26, TLO, 850);
        await hodaj(540, true);
      },
    },
    krevet: {
      x: 268, y: 350,
      async uspjeh() { await skoci(450, 120); await hodaj(545); },
      async neuspjeh() { await cekaj(500); },
    },
    provalija: {
      x: 100,
      async uspjeh() { await hodaj(262); await skoci(515, Math.min(210, 60 + 24 * podaci.skok), TLO, 900); await hodaj(545); },
      async neuspjeh() {
        const n = uGranicama(podaci.skok, 0, 2.9, 0);
        await hodaj(262);
        await skoci(350 + n * 26, 30 + n * 24, TLO + 82, 800);
        osjecaj('lose');
      },
    },
    vrata: {
      x: 130,
      async uspjeh() {
        await hodaj(400);
        await kreci(500, p => $('krilo').setAttribute('transform', `translate(${430 * p} 0) scale(${1 - p} 1)`));
        const od = mjesto.x;
        await kreci(500, p => pomakni({ x: izmedu(od, 476, p), s: izmedu(1, .72, p), o: 1 - p * p }));
        pomakni({ x: 600, s: 1, o: 0 });
        await kreci(300, p => pomakni({ x: 600 + 10 * p, o: p }));
      },
      async neuspjeh() { await hodaj(372); osjecaj('lose'); await kreci(400, p => $('krilo').setAttribute('transform', `translate(${Math.sin(p * 25) * 4 * (1 - p)} 0)`)); },
    },
    pljusak: {
      x: 130,
      async uspjeh() { await hodaj(570); },
      async neuspjeh() { await hodaj(400); osjecaj('lose'); await cekaj(400); await hodaj(130); },
    },
    tunel: {
      x: 130,
      async uspjeh() { await hodaj(650); },
      async neuspjeh() { await hodaj(285); osjecaj('lose'); const od = mjesto.x; await kreci(420, p => pomakni({ x: od - 60 * p, y: TLO - 90 * p * (1 - p) })); },
    },
    kamen: {
      x: 255,
      async uspjeh() {
        await hodaj(312, true);
        $('lik').classList.add('hoda'); $('prijatelj').classList.add('hoda');
        await kreci(1500, p => {
          const q = p * p;
          pomakni({ x: 312 + 90 * Math.min(1, q * 2) });
          $('kamen').setAttribute('transform', `translate(${460 + 1200 * q} 295) rotate(${900 * q})`);
        });
        $('lik').classList.remove('hoda');
        await hodaj(545, true);
      },
      async neuspjeh() { await hodaj(312); osjecaj('lose'); await kreci(500, p => $('kamen').setAttribute('transform', `translate(460 295) rotate(${Math.sin(p * 20) * 2 * (1 - p)})`)); },
    },
    zmaj: {
      x: 110,
      async uspjeh() {
        await hodaj(230);
        vidi('dar', true);
        await kreci(1000, p => $('dar').setAttribute('transform', `translate(${izmedu(250, 518, p)} ${izmedu(270, 334, p) - 420 * p * (1 - p)}) rotate(${360 * p})`));
        vidi('dar', false); vidi('ljut', false); vidi('sretan', true);
        $('oznaka').textContent = '</zmaj>';
        await hodaj(120);
      },
      async neuspjeh() { await hodaj(250); vidi('plamen', true); osjecaj('lose'); await cekaj(500); await skoci(110, 60); vidi('plamen', false); },
    },
  };

  function postaviScenu() {
    voznja++;
    const { scena } = razina();
    raspolozenje = 'dobro';
    prijateljX = scena === 'kamen' ? 130 : 60;
    mjesto = { x: SCENE[scena].x, y: SCENE[scena].y ?? TLO, s: 1, o: 1 };
    $('iza').innerHTML = PREPREKE[scena].iza ?? '';
    $('ispred').innerHTML = PREPREKE[scena].ispred ?? '';
    if (scena === 'kamen') $('kamen').setAttribute('transform', 'translate(460 295)');
    for (const id of ['lik', 'prijatelj']) $(id).classList.remove('hoda');
    $('kreni').disabled = false;
    nacrtaj();
  }

  async function kreni() {
    if ($('kreni').disabled) return;
    if ($('scena').getBoundingClientRect().top < 0) $('scena').scrollIntoView({ behavior: mirno.matches ? 'auto' : 'smooth', block: 'start' });
    postaviScenu();
    if (greska) return reci(`Ovako se ne mogu sastaviti. Pogledaj redak ${greska.redak}.`);

    const sad = stanje.razina, r = razina(), problem = provjeri(r.uvjeti, podaci), scena = SCENE[r.scena];
    reci('');
    $('kreni').disabled = true;
    if (problem) {
      await (scena.neuspjeh ?? cekaj.bind(null, 300))();
      osjecaj('lose');
      reci(problem);
    } else {
      await scena.uspjeh();
      if (podaci.budan !== false) await veselje();
      reci(podaci.budan === false ? 'Zzz...' : r.uspjeh);
      if (sad !== IGRAONICA) {
        if (!stanje.gotove.includes(sad)) stanje.gotove.push(sad);
        $('nauci').innerHTML = oznaci(r.nauci);
        $('nauci').hidden = $('dalje').hidden = false;
        spremi();
        prikaziRazine();
      }
    }
    $('kreni').disabled = false;
  }

  // ---------- uređivač ----------
  const DIJELOVI = /("(?:\\.|[^"\\\n])*"?)(\s*:)?|(-?\d[\d.eE+-]*)|\b(true|false|null)\b|[^"\d\w-]+|./g;
  const obojiRedak = t => t.replace(DIJELOVI, (sve, tekst, dvotocka, broj, rijec) =>
    tekst ? `<span class="${dvotocka ? 'k' : 't'}">${siguran(tekst)}</span>${dvotocka ?? ''}`
      : broj ? `<span class="b">${siguran(broj)}</span>`
      : rijec ? `<span class="l">${rijec}</span>` : siguran(sve));

  const vrijednostKljuca = (t, kljuc) => new RegExp(`("${kljuc}"\\s*:\\s*)"([^"\\n]*)"`).exec(t);

  function promjena() {
    // mobiteli rado podmeću „pametne” navodnike
    if (/[“”„]/.test(zapis.value)) {
      const { selectionStart: a, selectionEnd: b } = zapis;
      zapis.value = zapis.value.replace(/[“”„]/g, '"');
      zapis.setSelectionRange(a, b);
    }
    const t = zapis.value, r = procitajJson(t);
    greska = r.greska ? r : null;
    if (!greska) {
      jeLiObjekt = jeObjekt(r.vrijednost);
      podaci = jeLiObjekt ? r.vrijednost : {};
    }
    $('obojeno').innerHTML = t.split('\n').map((red, k) => `<span class="red${greska?.redak === k + 1 ? ' greska' : ''}">${obojiRedak(red)}</span>`).join('');
    zapis.rows = t.split('\n').length;
    $('obojeno').scrollLeft = zapis.scrollLeft;
    $('stanje').className = greska ? 'lose' : '';
    $('stanje').textContent = greska ? `Redak ${greska.redak}: ${greska.greska}` : 'Zapis je valjan JSON.';
    $('uredi').disabled = !!greska;
    for (const [grupa, kljuc] of [['boje', 'boja'], ['kape', 'kapa']]) {
      const sad = pojednostavi(vrijednostKljuca(t, kljuc)?.[2] ?? '');
      for (const g of $(grupa).children) g.setAttribute('aria-pressed', pojednostavi(g.value) === sad);
    }
    nacrtaj();
    stanje.tekstovi[stanje.razina] = t;
    spremi();
  }

  // insertText čuva Ctrl+Z; ako ga preglednik ne podržava, upiši izravno
  function upisi(tekst, od = zapis.selectionStart, doKraja = zapis.selectionEnd) {
    zapis.focus({ preventScroll: true });
    zapis.setSelectionRange(od, doKraja);
    if (!document.execCommand('insertText', false, tekst)) { zapis.setRangeText(tekst, od, doKraja, 'end'); promjena(); }
  }

  function odjeni(kljuc, vrijednost) {
    const m = vrijednostKljuca(zapis.value, kljuc);
    if (m) {
      const od = m.index + m[1].length;
      zapis.setRangeText(`"${vrijednost}"`, od, m.index + m[0].length, 'end');
    } else {
      const zagrada = zapis.value.indexOf('{');
      if (zagrada < 0) return;
      const prazan = /^\s*\}/.test(zapis.value.slice(zagrada + 1));
      zapis.setRangeText(`\n  "${kljuc}": "${vrijednost}"${prazan ? '\n' : ','}`, zagrada + 1, zagrada + 1, 'end');
    }
    promjena();
  }

  // ---------- razine ----------
  // Boju i kapu Json nosi sa sobom iz razine u razinu.
  function pocetniTekst(broj) {
    let t = RAZINE[broj].pocetak.join('\n');
    for (const kljuc of ['boja', 'kapa']) {
      if (typeof podaci[kljuc] === 'string') t = t.replace(new RegExp(`("${kljuc}": )"[^"]*"`), (_, k) => k + JSON.stringify(podaci[kljuc]));
    }
    return t;
  }

  function prikaziRazine() {
    $('razine').innerHTML = RAZINE.map((r, k) => {
      const gotova = stanje.gotove.includes(k);
      return `<button type="button" value="${k}" class="${gotova ? 'gotova' : ''}" ${k === stanje.razina ? 'aria-current="step"' : ''} ${k === IGRAONICA ? '' : `aria-label="Razina ${k + 1}: ${siguran(r.naslov)}${gotova ? ', riješena' : ''}"`}>${k === IGRAONICA ? 'Igraonica' : k + 1}</button>`;
    }).join('');
  }

  function otvori(broj, ispocetka = false) {
    const tekst = !ispocetka && stanje.tekstovi[broj] || pocetniTekst(broj);
    stanje.razina = broj;
    const r = razina();
    $('naslov').textContent = r.naslov;
    for (const id of ['opis', 'zadatak', 'savjet']) $(id).innerHTML = oznaci(r[id]);
    $('pomoc').open = false;
    $('nauci').hidden = $('dalje').hidden = true;
    $('dalje').textContent = broj === IGRAONICA - 1 ? 'Igraonica' : 'Dalje';

    // Ako je zapis neispravan, Jsona ipak treba nacrtati: uzmi ono što se da pročitati.
    podaci = Object.fromEntries(['ime', 'boja', 'kapa'].map(k => [k, vrijednostKljuca(tekst, k)?.[2]]).filter(([, v]) => v));
    podaci.ime ??= 'Json';
    zapis.value = tekst;
    promjena();
    postaviScenu();
    prikaziRazine();
    reci(r.govori);
  }

  // ---------- događaji ----------
  $('boje').innerHTML = Object.entries(BOJE).slice(0, 7).map(([ime, b]) => `<button type="button" value="${ime}" style="--b:${b}" aria-label="${ime}" title="${ime}"></button>`).join('');
  $('kape').innerHTML = KAPE.map(k => `<button type="button" value="${k}">${k}</button>`).join('');
  $('znakovi').innerHTML = ['"', ':', ',', '{', '}', '[', ']'].map(z => `<button type="button" value="${siguran(z)}" aria-label="Umetni ${siguran(z)}">${siguran(z)}</button>`).join('');
  const naKlik = (id, radnja) => $(id).addEventListener('click', e => { const g = e.target.closest('button'); if (g) radnja(g); });

  naKlik('boje', g => odjeni('boja', g.value));
  naKlik('kape', g => odjeni('kapa', g.getAttribute('aria-pressed') === 'true' ? '' : g.value));
  naKlik('znakovi', g => upisi(g.value));
  $('znakovi').addEventListener('mousedown', e => e.preventDefault());   // tipkovnica na mobitelu ostaje otvorena
  naKlik('razine', g => otvori(+g.value));
  $('kreni').addEventListener('click', kreni);
  $('dalje').addEventListener('click', () => { otvori(stanje.razina + 1); scrollTo({ top: 0 }); });
  $('ispocetka').addEventListener('click', () => otvori(stanje.razina, true));
  $('uredi').addEventListener('click', () => { zapis.value = JSON.stringify(JSON.parse(zapis.value), null, 2); promjena(); });

  zapis.addEventListener('input', promjena);
  zapis.addEventListener('scroll', () => { $('obojeno').scrollLeft = zapis.scrollLeft; });
  zapis.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return kreni();
    const redak = zapis.value.slice(0, zapis.selectionStart).split('\n').pop();
    upisi('\n' + redak.match(/^ */)[0] + (/[{[]\s*$/.test(redak) ? '  ' : ''));
  });
  addEventListener('resize', () => reci($('oblacic').textContent));
  $('lik').addEventListener('transitionend', () => reci($('oblacic').textContent));   // dijelovi su se pomaknuli

  // ---------- početak ----------
  function pokreni(staro) {
    if (!jeObjekt(staro) || !RAZINE[staro.razina]) { try { staro = JSON.parse(localStorage.getItem(SPREMNIK)); } catch { staro = null; } }
    if (jeObjekt(staro) && RAZINE[staro.razina] && Array.isArray(staro.gotove) && jeObjekt(staro.tekstovi)) stanje = staro;
    $('pozadina').innerHTML = pozadinaSvg();
    otvori(stanje.razina);
    document.fonts?.ready.then(() => reci($('oblacic').textContent));
  }
  // claude.hot postoji samo kad je igra objavljena kao artefakt; inače se kreće odmah
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => stanje);
  if (hot?.ready) hot.ready(pokreni); else pokreni(hot?.data);
}
