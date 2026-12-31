// Čita JSON i, ako nešto ne valja, objasni grešku na hrvatskom.
// Vraća { vrijednost } ili { greska, redak }.
// (Ugrađeni JSON.parse također javlja greške, ali na engleskom i drukčije u svakom pregledniku.)
function procitajJson(tekst) {
  let i = 0;

  const stani = (poruka, mjesto = i) => { throw { poruka, mjesto }; };
  const uzorak = re => { re.lastIndex = i; const m = re.exec(tekst); if (m) i = re.lastIndex; return m && m[0]; };

  function praznine() {
    uzorak(/[ \t\r\n]*/y);
    if (tekst.startsWith('//', i) || tekst.startsWith('/*', i)) stani('JSON ne dopušta komentare. Obriši ga.');
  }

  function tekstualna() {
    const pocetak = i++;
    while (true) {
      const z = tekst[i];
      if (z === undefined || z === '\n') stani('Nedostaje završni navodnik ".', pocetak);
      if (z === '"') { i++; return; }
      if (z === '\\') {
        if (!uzorak(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y)) stani('Iza znaka \\ ne može stajati bilo što. Ako želiš baš taj znak, napiši \\\\.');
      } else if (z < ' ') stani('U tekstu je nedopušten znak, na primjer tabulator.');
      else i++;
    }
  }

  // Zajedničko za objekt i listu: članovi odvojeni zarezom do završne zagrade.
  function nabrajanje(kraj, clan, sto) {
    const pocetak = i++;
    praznine();
    if (tekst[i] === kraj) { i++; return; }
    while (true) {
      clan();
      const izaClana = i;
      praznine();
      if (tekst[i] === kraj) { i++; return; }
      if (tekst[i] === undefined) stani(`${sto} nije zatvoren${sto === 'Lista' ? 'a' : ''}. Nedostaje ${kraj}`, pocetak);
      if (tekst[i] !== ',') {
        if (/[}\]]/.test(tekst[i])) stani(`Ovdje treba stajati ${kraj}, a ne ${tekst[i]}`);
        stani(tekst.slice(izaClana, i).includes('\n') ? 'Nedostaje zarez na kraju retka.' : 'Nedostaje zarez između dva člana.', izaClana);
      }
      const zarez = i++;
      praznine();
      if (tekst[i] === kraj) stani('Zarez viška: iza zadnjeg člana ne ide zarez.', zarez);
    }
  }

  function par() {
    if (tekst[i] === "'") stani('Umjesto jednostrukih navodnika \' upotrijebi dvostruke ".');
    if (tekst[i] === undefined) stani('Objekt nije zatvoren. Nedostaje }', tekst.trimEnd().length);
    if (tekst[i] !== '"') stani('Ovdje treba ključ u dvostrukim navodnicima.');
    tekstualna();
    const izaKljuca = i;
    praznine();
    if (tekst[i] !== ':') stani('Iza ključa nedostaje dvotočka.', izaKljuca);
    i++;
    praznine();
    if (tekst[i] === undefined || /[,}\]]/.test(tekst[i])) stani('Iza dvotočke nedostaje vrijednost.', izaKljuca);
    vrijednost();
  }

  function vrijednost() {
    const z = tekst[i];
    if (z === '{') return nabrajanje('}', par, 'Objekt');
    if (z === '[') return nabrajanje(']', vrijednost, 'Lista');
    if (z === '"') return tekstualna();
    if (z === "'") stani('Umjesto jednostrukih navodnika \' upotrijebi dvostruke ".');
    if (z === undefined) stani('Ovdje nedostaje vrijednost.', tekst.trimEnd().length);

    const pocetak = i;
    if (uzorak(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y)) {
      if (/[\d.]/.test(tekst[i] ?? '')) stani('Ovaj broj nije dobro napisan.', pocetak);
      return;
    }
    const rijec = uzorak(/[\p{L}_][\p{L}\p{N}_]*/uy);
    if (['true', 'false', 'null'].includes(rijec)) return;
    if (rijec && ['true', 'false', 'null'].includes(rijec.toLowerCase())) stani(`Piše se malim slovima: ${rijec.toLowerCase()}`, pocetak);
    if (rijec) stani(`Tekst mora biti u navodnicima: "${rijec}"`, pocetak);
    stani(`Ovdje ne može stajati znak ${z}`, pocetak);
  }

  try {
    praznine();
    if (i >= tekst.length) stani('Zapis je prazan. Počni s { i završi s }');
    vrijednost();
    praznine();
    if (i < tekst.length) stani('Iza završne zagrade ne smije biti ništa.');
    return { vrijednost: JSON.parse(tekst) };
  } catch (g) {
    if (g.poruka === undefined) return { greska: 'Zapis nije valjan JSON.', redak: 1 };
    return { greska: g.poruka, redak: tekst.slice(0, g.mjesto).split('\n').length };
  }
}

if (typeof module !== 'undefined') module.exports = { procitajJson };
