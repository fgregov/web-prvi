import type { Sim } from '../systems/Sim';
import { L } from '../world/layout';

export type Marker = { npc: string } | { obj: string } | { poi: string } | { pos: [number, number] } | { enc: string };
export interface Objective {
  id: string; on: string; n?: number; desc: string; marker?: Marker; optional?: boolean;
  /** Provjera trajnog stanja: priznaje ono što je pronađeno prije etape. */
  done?: (g: Sim) => boolean;
}
export interface Stage { id: string; text: string; objectives: Objective[]; next?: string | ((g: Sim) => string); onEnter?: (g: Sim) => void; onComplete?: (g: Sim) => void; checkpoint?: boolean }
export interface QuestDef {
  id: string; title: string; main: boolean; desc: string; giver: string; prereq: string[]; auto?: boolean; stages: Stage[];
  reward: { money: number; text: string; fx?: (g: Sim) => void }; repeatable?: boolean; cooldown?: number;
}
const o = (id: string, on: string, desc: string, marker?: Marker, x: Partial<Objective> = {}): Objective => ({ id, on, desc, ...(marker ? { marker } : {}), ...x });
const ev = (id: string, desc: string, marker: Marker): Objective => o('ev' + id, 'ev:' + id, desc, marker, { done: (g) => g.has(id) });
export const ESCORT = ['eleanor', 'josiah', 'hannah', 'daniel', 'pearl'];

export const QUESTS: Record<string, QuestDef> = Object.fromEntries(([
  {
    id: 'm01', title: 'Pismo pod zvonom', main: true, giver: 'miriam', prereq: [], auto: true,
    desc: 'Eleanor je nestala. Njezina poruka spominje zvono i ženu po imenu Miriam.',
    stages: [
      { id: 's1', text: 'Cesta vodi ravno do Last Embera.', objectives: [o('go', 'loc:last_ember', 'Stigni u Last Ember', { poi: 'last_ember' })], next: 's2' },
      { id: 's2', text: 'Salon The Hollow Bell nalazi se na sjevernoj strani glavne ulice.', objectives: [o('miriam', 'talk:miriam:m01', 'Razgovaraj s Miriam Bell u salonu', { npc: 'miriam' })], next: 's3' },
      { id: 's3', text: 'Eleanor je ostavila kuvertu na stolu do klavira.', objectives: [o('env', 'obj:envelope', 'Pregledaj Eleanorinu kuvertu', { obj: 'envelope' })] },
    ],
    reward: { money: 1200, text: 'Dnevnik dokaza otključan' },
  },
  {
    id: 'm02', title: 'Računi od pepela', main: true, giver: 'clara', prereq: ['m01'], auto: true,
    desc: 'Kopistkinja Clara Moss u Copper Bendu prepisuje dugove koji se ne slažu.',
    stages: [
      { id: 's1', text: 'Clara radi u skladištu na zapadnoj strani Copper Benda.', objectives: [o('clara', 'talk:clara:m02', 'Razgovaraj s Clarom Moss', { npc: 'clara' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Pronađi zapis o dugovima: knjigu u skladištu uz Clarinu dozvolu ili teretni zapis u pomoćnom skladištu.', objectives: [o('evE1', 'ev:E1', 'Pribavi dokaz o lažnim dugovima', undefined, { done: (g) => g.has('E1') })], next: 's3' },
      { id: 's3', text: 'Clara treba znati što ćeš učiniti s njezinim imenom.', objectives: [o('back', 'talk:clara:m02b', 'Vrati se Clari', { npc: 'clara' })] },
    ],
    reward: { money: 1800, text: 'Dokaz E1' },
  },
  {
    id: 'm03', title: 'Ljudi bez broja', main: true, giver: 'amos', prereq: ['m02'], auto: true,
    desc: 'Amos Freeman u Mercy Stationu vodi popis ljudi koje kompanija vodi kao dug.',
    stages: [
      { id: 's1', text: 'Mercy Station leži jugozapadno, preko rijeke.', objectives: [o('amos', 'talk:amos:m03', 'Upoznaj Amosa Freemana', { npc: 'amos' })], next: 's2' },
      { id: 's2', text: 'Lottie odlučuje sama kada i kome govori.', objectives: [o('lottie', 'talk:lottie:m03', 'Saslušaj Lottie Hayes', { npc: 'lottie' })], next: 's3' },
      { id: 's3', text: 'Lottie priprema sklonište za ostale. Treba joj oprema.', objectives: [o('bl', 'obj:sup_blanket', 'Pokupi deke iz zajedničke dvorane', { obj: 'sup_blanket' }), o('oil', 'obj:sup_oil', 'Pokupi ulje za svjetiljke uz bunar', { obj: 'sup_oil' }), o('med', 'obj:sup_med', 'Preuzmi lijekove u ambulanti', { obj: 'sup_med' })], next: 's4' },
      { id: 's4', text: 'Plan je Lottien. Vrati joj se.', objectives: [o('lottie2', 'talk:lottie:m03b', 'Vrati se Lottie', { npc: 'lottie' })] },
    ],
    reward: { money: 1500, text: 'Dokaz E2 uz pristanak svjedokinje' },
  },
  {
    id: 'm04', title: 'Konji preko rijeke', main: true, giver: 'ben', prereq: ['m03'], auto: true,
    desc: 'Za prijevoz ljudi trebaju konji. Benova kobila Juniper nestala je kod Willow Crossinga.',
    stages: [
      { id: 's1', text: 'Ben Cole vodi staju Flint & Hoof u Last Emberu.', objectives: [o('ben', 'talk:ben:m04', 'Razgovaraj s Benom Coleom', { npc: 'ben' })], next: 's2' },
      { id: 's2', text: 'Tragovi vode zapadno od rančerske staje.', objectives: [o('tr1', 'obj:track1', 'Pregledaj tragove kopita', { obj: 'track1' }), o('tr2', 'obj:track2', 'Pregledaj slomljenu ogradu', { obj: 'track2' })], next: 's3' },
      { id: 's3', text: 'Juniper je uplašena. Priđi joj pješice, pa je otprati do staje. Slijedi te sama.', objectives: [o('calm', 'talk:juniper:calm', 'Umiri Juniper', { npc: 'juniper' }), o('barn', 'safe:juniper', 'Dovedi Juniper do rančerske staje', { pos: L('wc_barn', 0, 10) })], next: 's4' },
      { id: 's4', text: 'Ruth te čeka pred stajom.', objectives: [o('ruth', 'talk:ruth:m04', 'Dogovori prijevoz s Ruth Carter', { npc: 'ruth' })] },
    ],
    reward: { money: 2200, text: 'Oporavak konja', fx: (g) => { g.healHorse(); g.rep('community', 8, 'Povratak konja'); } },
  },
  {
    id: 'm05', title: 'Srebrni pečat', main: true, giver: 'nora', prereq: ['m04'], auto: true,
    desc: 'Ruthine rute prolaze kraj Ashfall Canyona. Krijumčari ondje čuvaju kompanijski sanduk.',
    stages: [
      { id: 's1', text: 'Rudnik ima prednji ulaz kod kampa i stražnji sa sjevera. Jonah Pike vreba kraj ceste.', objectives: [o('go', 'loc:ashfall', 'Dođi do Ashfall Canyona', { poi: 'ashfall' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Sanduk je u rudniku. Borba nije nužna: stražnji ulaz je na sjevernoj strani, a Jonah nudi skretanje pozornosti.', objectives: [ev('E3', 'Pronađi krivotvoreni nalog u rudniku', { obj: 'order' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'Šerifica mora vidjeti pečat, ili barem čuti za njega.', objectives: [o('nora', 'talk:nora:m05', 'Razgovaraj sa šerificom Flint', { npc: 'nora' })] },
    ],
    reward: { money: 3000, text: 'Dokaz E3' },
  },
  {
    id: 'm06', title: 'Glas iza vrata', main: true, giver: 'miriam', prereq: ['m05'], auto: true,
    desc: 'Eleanor je ostavila još poruka: jednu na grebenu, drugu među grobovima.',
    stages: [
      { id: 's1', text: 'June Alder na Pineglass Ridgeu i Ezra Holt u Crow’s Restu možda su je vidjeli. Redoslijed nije važan.', objectives: [o('ridge', 'obj:msg_ridge', 'Pretraži kamp na Pineglass Ridgeu', { obj: 'msg_ridge' }, { done: (g) => g.flag('found_msg_ridge') }), o('grave', 'obj:msg_grave', 'Pronađi poruku na groblju Crow’s Rest', { obj: 'msg_grave' }, { done: (g) => g.flag('found_msg_grave') })], next: 's2' },
      { id: 's2', text: 'Dvije polovice poruke daju kombinaciju sefa u napuštenoj postaji.', objectives: [ev('E4', 'Otvori sef u postaji Crow’s Rest', { obj: 'station_box' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'Eleanor je u Gray Lanternu. Miriam zna kako dogovoriti sastanak sa saveznicima.', objectives: [o('miriam', 'talk:miriam:m06', 'Javi Miriam gdje je Eleanor', { npc: 'miriam' })] },
    ],
    reward: { money: 2500, text: 'Lokacija kompleksa' },
  },
  {
    id: 'm07', title: 'Svjetiljke pred zoru', main: true, giver: 'amos', prereq: ['m06'], auto: true,
    desc: 'Amos, Ruth i Lottie imaju plan. Ljudi u Gray Lanternu već znaju za njega.',
    stages: [
      { id: 's1', text: 'Plan se dogovara u zajedničkoj dvorani u Mercy Stationu.', objectives: [o('amos', 'talk:amos:m07', 'Dogovori plan s Amosom', { npc: 'amos' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Uz zakon: Nora čeka pred glavnom kapijom na zapadu. Uz zajednicu: Josiah je popustio šarke sjeverne kapije.', objectives: [o('gate', 'obj:gate_open', 'Otvori put u kompleks', undefined)], next: 's3', checkpoint: true },
      { id: 's3', text: 'Eleanor i ostali čekaju u radničkim barakama uz sjevernu ogradu.', objectives: [o('eleanor', 'talk:eleanor:m07', 'Razgovaraj s Eleanor u barakama', { npc: 'eleanor' })], next: 's4', checkpoint: true },
      { id: 's4', text: 'Skupina se kreće sama prema Ruthinim kolima. Ostani između njih i stražara.', objectives: [o('safe', 'safe:gl_group', 'Skupina na sigurnom', { pos: [526, -44] }, { n: 5 })], next: 's5', onEnter: (g) => g.startEscort() },
      { id: 's5', text: 'Svi su na broju.', objectives: [o('amos2', 'talk:amos:m07b', 'Razgovaraj s Amosom kod kola', { npc: 'amos' })], onEnter: (g) => { g.s.campaign.safeGroup = true; } },
    ],
    reward: { money: 3500, text: 'Dokaz E5', fx: (g) => { g.evidence('E5'); g.rep('community', 12, 'Skupina je sigurna'); g.rep('company', -20, 'Izbavljenje iz Gray Lanterna'); } },
  },
  {
    id: 'm08', title: 'Dug krvi, dug istine', main: true, giver: 'eleanor', prereq: ['m07'], auto: true,
    desc: 'Silas Vane spaljuje spise. Glavna knjiga još je u uredu nadzornika.',
    stages: [
      { id: 's1', text: 'Ured nadzornika nalazi se na jugoistoku kompleksa.', objectives: [ev('E6', 'Osiguraj glavnu knjigu u uredu nadzornika', { obj: 'ledger6' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Vane i Rusk čekaju u dvorištu. Možeš tražiti uhićenje, javno ih razotkriti ili birati obračun.', objectives: [o('silas', 'custom:confrontation', 'Suoči se sa Silasom Vaneom', { npc: 'silas' }, { done: (g) => g.s.campaign.confrontationOutcome !== 'none' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'Predaj izvornike osobi kojoj vjeruješ: Nori (zakon), Eleanor (javnost) ili Amosu (zajednica).', objectives: [o('partner', 'custom:partner', 'Predaj izvornike partneru', { npc: 'eleanor' }, { done: (g) => g.s.campaign.partner !== 'none' })] },
    ],
    reward: { money: 5000, text: 'Dokaz E6, sukob razriješen' },
  },
  {
    id: 'm09', title: 'Prisega doline', main: true, giver: 'eleanor', prereq: ['m08'], auto: true,
    desc: 'Svi koji su preživjeli dolaze pod zvono. Odluka više nije samo tvoja.',
    stages: [
      { id: 's1', text: 'Sastanak je u salonu The Hollow Bell.', objectives: [o('go', 'loc:last_ember', 'Vrati se u Last Ember', { poi: 'last_ember' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Eleanor vodi sastanak. Kopije dokaza su na stolu.', objectives: [o('meet', 'talk:eleanor:m09', 'Sudjeluj u sastanku i odluči o kopijama', { npc: 'eleanor' })], next: 's3' },
      { id: 's3', text: 'Amos želi kratku riječ prije nego što se ljudi raziđu.', objectives: [o('amos', 'talk:amos:m09', 'Razgovaraj s Amosom', { npc: 'amos' })] },
    ],
    reward: { money: 10000, text: 'Kraj kampanje', fx: (g) => g.finishCampaign() },
  },
  // Sporedne
  {
    id: 's1', title: 'Izgubljeno sedlo', main: false, giver: 'ben', prereq: [], desc: 'Benovo očevo sedlo ispalo je s kola negdje oko Willow Crossinga.',
    stages: [
      { id: 's1', text: 'Tri traga oko Willow Crossinga.', objectives: [o('a', 'obj:sad1', 'Trag kola kraj mosta', { obj: 'sad1' }), o('b', 'obj:sad2', 'Poderani remen uz ogradu', { obj: 'sad2' }), o('c', 'obj:sad3', 'Sedlo u visokoj travi', { obj: 'sad3' })], next: 's2' },
      { id: 's2', text: 'Ben čeka u staji.', objectives: [o('ben', 'talk:ben:s1', 'Vrati sedlo Benu', { npc: 'ben' })] },
    ],
    reward: { money: 1400, text: '+5 zajednica', fx: (g) => g.rep('community', 5, 'Vraćeno sedlo') },
  },
  {
    id: 's2', title: 'Paket za Mercy', main: false, giver: 'samuel', prereq: [], desc: 'Paket sa zavojima za ambulantu u Mercy Stationu.',
    stages: [{ id: 's1', text: 'Bez roka. Ako stigneš u pet sati igre, Ruth dodaje napojnicu.', objectives: [o('ruth', 'talk:ruth:s2', 'Predaj paket Ruth Carter', { npc: 'ruth' })] }],
    reward: { money: 1600, text: '+3 zajednica', fx: (g) => g.rep('community', 3, 'Dostava') },
  },
  {
    id: 's3', title: 'Tragovi uz rijeku', main: false, giver: 'ines', prereq: [], desc: 'Putnik je nestao kod plitkog prijelaza. Ines je pronašla samo njegovu lulu.',
    stages: [
      { id: 's1', text: 'Potraži tragove uz obalu Widow’s Forda.', objectives: [o('a', 'obj:riv1', 'Pregledaj prevrnuti čamac', { obj: 'riv1' }), o('b', 'obj:riv2', 'Pregledaj ugašeno ognjište', { obj: 'riv2' })], next: 's2' },
      { id: 's2', text: 'Tragovi vode južno, do osamljenog kampa.', objectives: [o('isaac', 'talk:isaac:s3', 'Razgovaraj s Isaacom', { npc: 'isaac' })], next: 's3' },
      { id: 's3', text: 'Ines treba odgovor.', objectives: [o('ines', 'talk:ines:s3', 'Vrati se Ines', { npc: 'ines' })] },
    ],
    reward: { money: 1800, text: '+4 zajednica', fx: (g) => g.rep('community', 4, 'Pronađen putnik') },
  },
  {
    id: 'b1', title: 'Potjernica: Dusty Crane', main: false, giver: 'nora', prereq: [], desc: 'Traži se zbog pljački na cesti. Viđen južno od Ashfall Canyona. Živ.',
    stages: [
      { id: 's1', text: 'Priđi s oružjem u koricama i možeš razgovarati, ili ga onesposobi.', objectives: [o('def', 'enc:bounty_crane', 'Privedi Dustyja Cranea (razgovor ili borba)', { enc: 'bounty_crane' })], next: 's2' },
      { id: 's2', text: 'Nagrada čeka u Uredu zakona.', objectives: [o('nora', 'talk:nora:b1', 'Prijavi privođenje šerifici', { npc: 'nora' })] },
    ],
    reward: { money: 4000, text: '+5 zakon', fx: (g) => g.rep('law', 5, 'Potjernica') },
  },
  {
    id: 'b2', title: 'Potjernica: Mabel Quick', main: false, giver: 'nora', prereq: [], desc: 'Traži se zbog krivotvorenja vozarina. Kampira uz Pineglass Ridge.',
    stages: [
      { id: 's1', text: 'Mabel radije govori nego puca.', objectives: [o('def', 'enc:bounty_mabel', 'Privedi Mabel Quick (razgovor ili borba)', { enc: 'bounty_mabel' })], next: 's2' },
      { id: 's2', text: 'Nagrada čeka u Uredu zakona.', objectives: [o('nora', 'talk:nora:b2', 'Prijavi privođenje šerifici', { npc: 'nora' })] },
    ],
    reward: { money: 2500, text: '+4 zakon', fx: (g) => g.rep('law', 4, 'Potjernica') },
  },
  {
    id: 's5', title: 'Rudarska pošiljka', main: false, giver: 'hollis', prereq: [], desc: 'Hollis šalje legalan bakar Adi Miller, mimo kompanijskih kola.',
    stages: [{ id: 's1', text: 'Na cesti možeš naići na putnika kojem treba pomoć. Izbor je tvoj.', objectives: [o('ada', 'talk:ada:s5', 'Predaj pošiljku Adi Miller', { npc: 'ada' }), o('trav', 'custom:traveler', 'Pomozi putniku kraj ceste', { pos: [247, -112] }, { optional: true })] }],
    reward: { money: 2000, text: '+2 zajednica', fx: (g) => g.rep('community', 2, 'Poštena trgovina') },
  },
  {
    id: 's6', title: 'Pismo bez adrese', main: false, giver: 'samuel', prereq: [], desc: 'Pismo za „onoga koji čisti imena”. Samuel ne zna komu pripada.',
    stages: [
      { id: 's1', text: 'Imena se čiste na grobljima. Potraži natpise u Crow’s Restu.', objectives: [o('a', 'obj:grave1', 'Pročitaj očišćeni nadgrobni kamen', { obj: 'grave1' }), o('b', 'obj:grave2', 'Pročitaj drugi natpis', { obj: 'grave2' })], next: 's2' },
      { id: 's2', text: 'Oba kamena održava ista ruka.', objectives: [o('ezra', 'talk:ezra:s6', 'Predaj pismo', { npc: 'ezra' })] },
    ],
    reward: { money: 1200, text: '+3 zajednica', fx: (g) => g.rep('community', 3, 'Pismo je stiglo') },
  },
  {
    id: 'r1', title: 'Poštanska ruta', main: false, giver: 'board', prereq: [], repeatable: true, cooldown: 360, desc: 'Ponovljiva dostava dnevne pošte.',
    stages: [{ id: 's1', text: 'Odnesi vreću pošte primatelju označenom na karti.', objectives: [o('del', 'talk:route:any', 'Predaj poštu primatelju', undefined)] }],
    reward: { money: 900, text: '+1 zajednica', fx: (g) => g.rep('community', 1, 'Pošta') },
  },
] satisfies QuestDef[]).map((q) => [q.id, q as QuestDef]));
export const MAIN_ORDER = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09'];
export const ROUTE_TARGETS = ['hollis', 'wade', 'ezra', 'june', 'ines', 'amos'];
