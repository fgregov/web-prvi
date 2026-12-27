import type { Sim } from '../systems/Sim';
import { SERVICES } from './items';
import { NPC } from './npcs';
import { ROUTE_TARGETS } from './quests';

export interface Choice { t: string; to?: string; fx?: (g: Sim) => void; if?: (g: Sim) => boolean; /** Razlog zašto izbor trenutačno nije dostupan. */ need?: (g: Sim) => string | undefined }
export interface Node { who: string; text: string | ((g: Sim) => string); choices: Choice[]; onEnter?: (g: Sim) => void }
export interface Topic { npc: string; t: string | ((g: Sim) => string); if: (g: Sim) => boolean; to: string; main?: boolean }

const D: Record<string, Node> = {};
const T: Topic[] = [];
const n = (id: string, who: string, text: Node['text'], choices: Choice[] = [{ t: 'Nastavi.' }], onEnter?: Node['onEnter']) => { D[id] = { who, text, choices, ...(onEnter ? { onEnter } : {}) }; };
const topic = (npc: string, t: Topic['t'], cond: Topic['if'], to: string, main = false) => T.push({ npc, t, if: cond, to, main });
const talk = (id: string) => (g: Sim) => g.emit('talk:' + id);

/* ── M01 ─────────────────────────────────────────── */
topic('miriam', 'Eleanor je rekla da te potražim.', (g) => g.stage('m01', 's2'), 'm01_1', true);
n('m01_1', 'miriam', 'Imaš njezine oči. I isto kasniš na sve osim na nevolju. Sjedi, Elias.', [{ t: 'Gdje je?', to: 'm01_2' }, { t: 'Nisam došao sjediti.', to: 'm01_2b' }]);
n('m01_2', 'miriam', 'Ne znam. Zadnji put bila je ovdje prije devet dana, s crnim prstima od tinte. Nosila je prijepis neke knjige.', [{ t: 'Kakve knjige?', to: 'm01_3' }]);
n('m01_2b', 'miriam', 'Nije ni ona. Zato je i nestala. Ali barem je prvo popila kavu.', [{ t: 'Reci mi što znaš.', to: 'm01_3' }]);
n('m01_3', 'miriam', 'Ugljen možeš oprati s ruku. Ono što je pisalo u toj knjizi, teže. Ostavila ti je kuvertu. Na stolu do klavira je. Nitko je nije dirao, pobrinula sam se.', [{ t: 'Hvala, Miriam.', fx: talk('miriam:m01') }]);
n('o_envelope', 'Eleanorina kuverta', '„Elias, ako ovo čitaš, nisam stigla do zvona. U Copper Bendu radi Clara Moss. Prepisuje dugove ljudi koji nikad ništa nisu posudili. Budi pažljiv s njezinim imenom. Neki brojevi u toj knjizi prešli su put u tvojoj torbi. Znam da nisi znao. Sad znaš. — E.”', [{ t: 'Spremi pismo.', fx: (g) => g.emit('obj:envelope') }]);

/* ── M02 ─────────────────────────────────────────── */
topic('clara', 'Eleanor Reed mi je spomenula tvoje ime.', (g) => g.stage('m02', 's1'), 'm02_1', true);
n('m02_1', 'clara', 'Tiše. Zidovi su ovdje tanki, a Rusk ima uši i na dasci. Što hoćeš?', [{ t: 'Istinu o dugovima. Samo ako ti pristaješ.', to: 'm02_2' }, { t: 'Trebam dokaz, i to brzo.', to: 'm02_2b' }]);
n('m02_2', 'clara', 'Prvi si koji je pitao. Isti dug upisuju tri puta. Čovjek radi godinu dana i duguje više nego prvog jutra. Knjiga je na stolu iza mene.', [
  { t: 'Uz tvoju dozvolu, prepisat ću je.', fx: (g) => { g.setFlag('m02_a'); g.log('m02', 'Surađivao si s Clarom uz njezinu dozvolu.'); talk('clara:m02')(g); }, to: 'm02_a' },
  { t: 'Ne želim te uvlačiti. Postoji li drugi zapis?', fx: (g) => { g.setFlag('m02_b'); g.log('m02', 'Potražio si javni teretni zapis umjesto Clarine knjige.'); talk('clara:m02')(g); }, to: 'm02_b' }]);
n('m02_2b', 'clara', 'Brzo je riječ koju koriste oni. Ali Eleanor ti je vjerovala, pa ću i ja, do prve laži.', [{ t: 'Pošteno.', to: 'm02_2' }]);
n('m02_a', 'clara', 'Onda prepiši. Ja ću u međuvremenu glasno brojati sanduke.', [{ t: 'Hvala ti.' }]);
n('m02_b', 'clara', 'U pomoćnom skladištu na zapadnom rubu grada vise teretni listovi. Javni su, ali nadzornik se pravi da nisu.', [{ t: 'Provjerit ću.' }]);
n('o_ledger', 'Dužnička knjiga', 'Stupci su uredni. Previše uredni. Isti radnik, isti dug, tri rukopisa. Prepisuješ stranice koje je Eleanor označila točkom u kutu.', [{ t: 'Spremi prijepis.', fx: (g) => g.evidence('E1') }]);
n('o_freight', 'Javni teretni zapis', 'Zapis bilježi „radnu snagu” istim stupcem kao brašno i čavle. Uz svako ime dug, uz svaki dug kamata. Prepisuješ ga i vraćaš na čavao.', [{ t: 'Spremi prijepis.', fx: (g) => g.evidence('E1') }]);
n('guard_shed', 'Nadzornik skladišta', 'Ovo je kompanijsko. Okreni se dok smo još pristojni.', [
  { t: 'Zapisi su javni. Piše na vratima.', to: 'guard_shed2' },
  { t: 'Ostavljam $5 za tvoj trud.', need: (g) => (g.s.player.moneyCents < 500 ? 'Nemaš $5.' : undefined), fx: (g) => { g.money(-500, 'Nadzornik'); g.clearEncounter('m02_guard'); } },
  { t: 'Makni se.', fx: (g) => g.provoke('m02_guard') }]);
n('guard_shed2', 'Nadzornik skladišta', 'Piše… stvarno piše. Prokleti slikar slova. Dobro, čitaj. Ja te nisam vidio.', [{ t: 'Ni ja tebe.', fx: (g) => g.clearEncounter('m02_guard') }]);
topic('clara', 'Imam prijepis.', (g) => g.stage('m02', 's3'), 'm02_4', true);
n('m02_4', 'clara', 'Onda je gotovo s onim lakšim dijelom. Moje ime… ako netko pita odakle ti ovo?', [
  { t: 'Nitko neće saznati dok ti ne odlučiš.', to: 'm02_5', fx: (g) => { g.s.campaign.protectedWitness = true; g.rep('community', 10, 'Zaštita svjedokinje'); g.log('m02', 'Zaštitio si Clarin identitet.'); } },
  { t: 'Morat ću reći istinu, i tko je svjedok.', to: 'm02_5b', fx: (g) => { g.s.campaign.protectedWitness = false; g.rep('law', 3, 'Imenovan svjedok'); g.rep('community', -4, 'Clara nije zaštićena'); g.log('m02', 'Nisi obećao zaštitu Clarina identiteta.'); } }]);
n('m02_5', 'clara', 'Onda ću možda i odlučiti. Miriam kaže da odeš u Mercy Station. Pitaj za Amosa Freemana. On vodi drukčiji popis.', [{ t: 'Čuvaj se, Clara.', fx: talk('clara:m02b') }]);
n('m02_5b', 'clara', 'Barem si iskren. Dat ću si koji dan da nestanem na svoj način. Potraži Amosa Freemana u Mercy Stationu.', [{ t: 'Žao mi je.', fx: talk('clara:m02b') }]);

/* ── M03 ─────────────────────────────────────────── */
topic('amos', 'Clara i Miriam su me poslale.', (g) => g.stage('m03', 's1'), 'm03_1', true);
n('m03_1', 'amos', 'Elias Reed. Kurir. Tvoje ime stoji na jedanaest otpremnica u mom popisu.', [{ t: 'Nisam znao što prevozim.', to: 'm03_2' }, { t: 'Znam. Zato sam ovdje.', to: 'm03_2', fx: (g) => g.rep('community', 2, 'Preuzeta odgovornost') }]);
n('m03_2', 'amos', 'Vjerujem ti. To te ne briše s papira, ali te može dopisati na drugu stranu. Lottie Hayes izašla je iz Gray Lanterna vlastitim nogama. Razgovaraj s njom, a ne o njoj.', [{ t: 'Razumijem.', fx: (g) => { g.rep('community', 5, 'Amosovo povjerenje'); talk('amos:m03')(g); } }]);
topic('lottie', 'Amos kaže da ti odlučuješ hoćemo li razgovarati.', (g) => g.stage('m03', 's2'), 'm03_3', true);
n('m03_3', 'lottie', 'I odlučila sam: hoćemo. Ali nisam priča za novine. Imam osmero ljudi vani i još više unutra. Pripremam im mjesto. S tim mi možeš pomoći, ili samo pitati.', [
  { t: 'Reci što treba. Pitanja mogu čekati.', to: 'm03_4', fx: (g) => { g.rep('community', 12, 'Pomoć bez odgode'); g.log('m03', 'Ponudio si Lottie pomoć prije pitanja.'); g.setFlag('m03_help'); } },
  { t: 'Najprije moram znati više.', to: 'm03_4b', fx: (g) => g.log('m03', 'Tražio si više informacija prije pomoći.') }]);
n('m03_4', 'lottie', 'Dobro. Deke su u dvorani, ulje kraj bunara, lijekovi u ambulanti. Donesi ih ovamo, pa ćemo razgovarati kako treba.', [{ t: 'Vraćam se brzo.', fx: talk('lottie:m03') }]);
n('m03_4b', 'lottie', 'Pošteno pitanje. Barake na sjeveru, ured na jugoistoku, dvjesto dvanaest koraka do ograde. Ostatak dobivaš kad donesem odluku. Dotad: deke, ulje, lijekovi.', [{ t: 'Donijet ću ih.', fx: talk('lottie:m03') }]);
for (const [id, name, txt] of [['sup_blanket', 'Složene deke', 'Osam deka, svaka s izvezenim početnim slovom. Netko je mislio na sve.'], ['sup_oil', 'Ulje za svjetiljke', 'Dvije limenke. Na čepu piše „za prozore, ne za straže”.'], ['sup_med', 'Lijekovi', 'Ruthina uredna torba. Popis s unutarnje strane poklopca, sve na broju.']] as const) n('o_' + id, name, txt, [{ t: 'Uzmi.', fx: (g) => g.emit('obj:' + id) }]);
topic('lottie', 'Donio sam sve s popisa.', (g) => g.stage('m03', 's4'), 'm03_6', true);
n('m03_6', 'lottie', 'Sve na broju. Onda evo i moje strane. Govorim svojom voljom, i zadržavam pravo stati kad želim. Piši.', [{ t: 'Pišem samo ono što kažeš.', to: 'm03_7' }]);
n('m03_7', 'lottie', 'Zovem se Lottie Hayes. Dug mi je upisan dok sam spavala. Kad bude trebalo, reći ću to i naglas. Ti samo pazi da soba bude puna.', [{ t: 'Bit će puna.', fx: (g) => { g.evidence('E2'); talk('lottie:m03b')(g); } }]);

/* ── M04 ─────────────────────────────────────────── */
topic('ben', 'Amos kaže da imaš konje, ali jedan nedostaje.', (g) => g.stage('m04', 's1'), 'm04_1', true);
n('m04_1', 'ben', 'Juniper. Najbolja vučna kobila u dolini. Pobjegla je iz Willow Crossinga kad je netko pucao uz ogradu. Bez nje nema zaprege, bez zaprege nema prijevoza.', [{ t: 'Naći ću je.', to: 'm04_2' }]);
n('m04_2', 'ben', 'Priđi pješice i polako. Ako ti treba konj za put, Cinder jede ovdje besplatno dok to traje.', [{ t: 'Idem u Willow Crossing.', fx: (g) => { g.healHorse(); talk('ben:m04')(g); } }]);
n('o_track1', 'Tragovi kopita', 'Duboki otisci, dug korak. Bježala je na zapad, a zatim usporila.', [{ t: 'Slijedi trag.', fx: (g) => g.emit('obj:track1') }]);
n('o_track2', 'Slomljena ograda', 'Dlaka na gredi, bez krvi. U blizini se čuje frktanje.', [{ t: 'Priđi polako.', fx: (g) => g.emit('obj:track2') }]);
n('juniper_calm', 'Juniper', 'Kobila striže ušima. Mirno joj pružaš otvoreni dlan. Nakon duge minute spušta glavu.', [{ t: 'Idemo kući.', fx: (g) => { g.s.escort['juniper'] = 'follow'; g.emit('talk:juniper:calm'); } }]);
topic('ruth', 'Juniper je u staji. Kakav je plan?', (g) => g.stage('m04', 's4'), 'm04_4', true);
n('m04_4', 'ruth', 'Dvoja kola, jedna zaprega, bez svjetla. Vodila sam teže rute s manje konja. Kad dođe vrijeme, čekat ću zapadno od ograde.', [{ t: 'A ako nas primijete?', to: 'm04_5' }, { t: 'Vjerujem ti.', to: 'm04_5' }]);
n('m04_5', 'ruth', 'Onda ćemo biti spori i glasni i dosadni, kao da imamo pravo biti ondje. Jer imamo. Prije toga: krijumčari u Ashfallu drže sanduk sa srebrnim pečatom. Nora bi to htjela vidjeti.', [{ t: 'Ashfall Canyon. Idem.', fx: talk('ruth:m04') }]);

/* ── M05 ─────────────────────────────────────────── */
topic('jonah', 'Što ti radiš u Ashfallu?', (g) => (g.stage('m05', 's1') || g.stage('m05', 's2')) && !g.flag('jonah_distract'), 'm05_1', true);
n('m05_1', 'jonah', 'Gledam trojicu ljudi kako čuvaju rupu u zemlji. Rudnik ima i stražnji ulaz, sa sjevera. A ima i mene, za prave novce.', [
  { t: 'Odvuci ih. Evo $8.', need: (g) => (g.s.player.moneyCents < 800 ? 'Nemaš $8.' : undefined), fx: (g) => { g.money(-800, 'Jonah Pike'); g.setFlag('jonah_distract'); g.clearEncounter('m05_smugglers', true); g.log('m05', 'Jonah je odvukao krijumčare.'); }, to: 'm05_2' },
  { t: 'Učini to zbog doline.', need: (g) => (g.s.reputation.community < 15 ? 'Potrebno povjerenje zajednice 15.' : undefined), fx: (g) => { g.setFlag('jonah_distract'); g.setFlag('jonah_ally'); g.clearEncounter('m05_smugglers', true); g.log('m05', 'Jonah je pomogao bez naplate.'); }, to: 'm05_2' },
  { t: 'Snaći ću se sam.' }]);
n('m05_2', 'jonah', 'Trojica pohlepnih, jedna izmišljena zlatna žila. Dajte mi šešir i dvije minute. Eto, već trče.', [{ t: 'Nikad te neću igrati karte.' }]);
n('o_order', 'Sanduk sa srebrnim pečatom', 'Pod slojem čarapa leži svežanj naloga. Sudac je potpisao zadnji tri mjeseca nakon vlastitog sprovoda.', [{ t: 'Uzmi nalog.', fx: (g) => g.evidence('E3') }]);
topic('nora', 'Pogledaj ovaj pečat.', (g) => g.stage('m05', 's3'), 'm05_4', true);
n('m05_4', 'nora', 'Srebrni pečat. Nosila sam deset ovakvih naloga ljudima na vrata. Deset. Što namjeravaš s tim?', [
  { t: 'Dajem ti ga sada. Radi svoj posao.', to: 'm05_5', fx: (g) => { g.rep('law', 12, 'Predan dokaz'); g.setFlag('law_copy'); g.log('m05', 'Pokazao si Nori nalog odmah.'); } },
  { t: 'Zasad zadržavam primjerak. Ima previše ušiju.', to: 'm05_5b', fx: (g) => { g.rep('law', 2, 'Iskrenost'); g.log('m05', 'Zadržao si nalog do sigurnijeg trenutka.'); } }]);
n('m05_5', 'nora', 'Onda ću ga raditi. Polako, na papiru, da se ne može spaliti jednom šibicom. Kad kreneš na Gray Lantern, možda ću stajati uz tebe.', [{ t: 'Držat ću te za riječ.', fx: talk('nora:m05') }]);
n('m05_5b', 'nora', 'Pametno. Uvredljivo, ali pametno. Vrati se kad budeš imao više. I pitaj Miriam za greben i groblje, tvoja sestra je pitala za oboje.', [{ t: 'Hoću.', fx: talk('nora:m05') }]);

/* ── M06 ─────────────────────────────────────────── */
n('o_msg_ridge', 'Limena kutija', '„Prva polovica: 18 – 7 – … Druga leži kod onoga koji nema tko čistiti. Vidim svjetla kompleksa. Ima ih previše za prazne barake. — E.”', [{ t: 'Zapamti brojeve.', fx: (g) => { g.setFlag('found_msg_ridge'); g.emit('obj:msg_ridge'); } }]);
n('o_msg_grave', 'Papir pod kamenom', '„Druga polovica: … – 4 – 31. Sef u postaji. Ako me uhvate, pustit ću ih da misle da su me utišali. Iznutra se bolje čuje. — E.”', [{ t: 'Zapamti brojeve.', fx: (g) => { g.setFlag('found_msg_grave'); g.emit('obj:msg_grave'); } }]);
n('o_station_locked', 'Sef postaje', 'Zaključan brojčanik s četiri broja. Netko ga je nedavno podmazao. Bez kombinacije ne ide.', [{ t: 'Ostavi.' }]);
n('o_station_box', 'Sef postaje', '18 – 7 – 4 – 31. Unutra: ugovor s potpisima Vanea i Ruska, i Eleanorina bilješka: „Barake, Gray Lantern. Dobro sam. Skupljam imena.”', [{ t: 'Uzmi ugovor.', fx: (g) => g.evidence('E4') }]);
topic('june', 'Tražim svoju sestru. Pisala je.', (g) => g.stage('m06', 's1') && !g.flag('found_msg_ridge'), 'm06_june', true);
n('m06_june', 'june', 'Novinarka. Sjedila je uz moju vatru i brojila lampe. Ostavila je limenu kutiju kraj trupca. Rekla je da ćeš doći, i da ćeš izgledati krivo.', [{ t: 'Bila je u pravu.' }]);
topic('ezra', 'Je li ovuda prošla Eleanor Reed?', (g) => g.stage('m06', 's1') && !g.flag('found_msg_grave'), 'm06_ezra', true);
n('m06_ezra', 'ezra', 'Pitala je koji grob nitko ne posjećuje. Srednji red, srednji kamen. Ljudi obično pitaju suprotno.', [{ t: 'Hvala.' }]);
topic('miriam', 'Eleanor je u Gray Lanternu.', (g) => g.stage('m06', 's3'), 'm06_4', true);
n('m06_4', 'miriam', 'Naravno da jest. Zašto bi istražila zatvor izvana. Slušaj: Amos već ima plan. Ja ću svirati te noći, glasno, da kompanijski ljudi ostanu ovdje.', [{ t: 'Znači, ipak ima razloga za klavir.', to: 'm06_5' }]);
n('m06_5', 'miriam', 'Ima. Idi u Mercy. I razmisli želiš li Norinu značku uza se ili samo naše ruke. Oboje može uspjeti.', [{ t: 'Razmislit ću.', fx: talk('miriam:m06') }]);

/* ── M07 ─────────────────────────────────────────── */
topic('amos', 'Spreman sam za Gray Lantern.', (g) => g.stage('m07', 's1'), 'm07_1', true);
n('m07_1', 'amos', 'Oni su spremni duže od nas. Josiah je popustio šarke sjeverne kapije, Hannah je izbrojila smjene. Mi samo držimo vrata. Kako ulaziš?', [
  { t: 'Sa šerificom, kroz glavnu kapiju.', need: (g) => (g.s.reputation.law < 10 ? 'Potrebno povjerenje zakona 10 (sada ' + g.s.reputation.law + ').' : undefined), fx: (g) => { g.s.campaign.lawSupport = true; g.setFlag('nora_gl'); g.log('m07', 'Odabrao si podršku zakona.'); }, to: 'm07_2' },
  { t: 'Tiho, uz zajednicu, kroz sjevernu kapiju.', fx: (g) => { g.s.campaign.lawSupport = false; g.log('m07', 'Odabrao si diskretan dogovor sa zajednicom.'); }, to: 'm07_2b' }]);
n('m07_2', 'amos', 'Dobro. Nora će te čekati pred zapadnom kapijom. Ruth i ja smo kod kola, malo izvan ograde. Nitko ne ostaje zadnji.', [{ t: 'Nitko.', fx: talk('amos:m07') }]);
n('m07_2b', 'amos', 'Onda sjeverna strana. Ruth i ja čekamo kod kola, zapadno od ograde. Ako zapucaju, neka gledaju u tebe, ne u njih.', [{ t: 'To znam raditi.', fx: talk('amos:m07') }]);
n('o_side_gate', 'Sjeverna kapija', 'Šarke popuštaju bez zvuka. S druge strane netko je kredom napisao: „Barake. Čekamo.”', [{ t: 'Otvori kapiju.', fx: (g) => { g.openGate('gate_side'); g.emit('obj:gate_open'); } }]);
n('o_main_gate', 'Glavna kapija', 'Teška kapija s kompanijskim grbom, zaključana iznutra. Bez šerifice ili dogovora iznutra ne otvara se.', [{ t: 'Odmakni se.' }]);
topic('nora', 'Vrijeme je. Otvorimo kapiju.', (g) => g.stage('m07', 's2') && g.s.campaign.lawSupport, 'm07_3', true);
n('m07_3', 'nora', 'U ime okruga Ravenwash! Otvorite kapiju ili ću je zapisati kao prvu optužbu! … Vidiš, i papir zna lupati.', [{ t: 'Držite ulaz.', fx: (g) => { g.openGate('gate_main'); g.emit('obj:gate_open'); } }]);
topic('eleanor', 'Eleanor.', (g) => g.stage('m07', 's3'), 'm07_4', true);
n('m07_4', 'eleanor', 'Elias. Kasniš devet dana i dvadeset minuta. Josiah vodi, Pearl broji, Daniel nosi popis. Ja nosim ono što su zapisali. Znamo put.', [{ t: 'Što trebate od mene?', to: 'm07_5' }, { t: 'Trebao sam doći prije.', to: 'm07_5b' }]);
n('m07_5b', 'eleanor', 'Jesi. Krivnju ponesi kasnije, sad su ti potrebne obje ruke.', [{ t: 'Što trebate od mene?', to: 'm07_5' }]);
n('m07_5', 'eleanor', 'Stani između nas i stražara. Mi idemo prema Ruthinim kolima. Ne žurimo i ne stajemo.', [{ t: 'Krenite.', fx: talk('eleanor:m07') }]);
topic('amos', 'Jesu li svi?', (g) => g.stage('m07', 's5'), 'm07_6', true);
n('m07_6', 'amos', 'Josiah. Hannah. Daniel. Pearl. Eleanor. Svi. Prvi put zatvaram ovu stranicu bez praznog mjesta. Uzmi prijepis, uz svako ime stoji što smiješ reći.', [{ t: 'Držat ću se toga.', fx: talk('amos:m07b') }]);

/* ── M08 ─────────────────────────────────────────── */
n('o_ledger6', 'Glavna knjiga', 'Peć je vruća, ali knjiga je bila predebela da izgori. Kroz prozor vidiš Vanea i Ruska kako čekaju u dvorištu.', [{ t: 'Uzmi knjigu.', fx: (g) => g.evidence('E6') }]);
topic('silas', 'Gotovo je, Vane.', (g) => g.stage('m08', 's2'), 'm08_1', true);
topic('abel', 'Makni se, Rusk.', (g) => g.stage('m08', 's2'), 'm08_1', true);
n('m08_1', 'silas', 'Kurir. Znaš li koliko je pošiljki prošlo s tvojim potpisom? Ako ja padam, pada i tvoje ime. Dolina je bila prašina prije mene.', [
  { t: 'Uhićen si. Šerifica ima dovoljno za sud.', need: (g) => (g.s.campaign.lawSupport || g.s.reputation.law >= 20 ? undefined : 'Potrebna podrška zakona ili povjerenje zakona 20.'), to: 'm08_arrest' },
  { t: 'Moje ime je već u knjizi. Sad će svi čitati i tvoje.', need: (g) => (g.s.reputation.community >= 20 && g.s.campaign.evidenceIds.length >= 5 ? undefined : 'Potrebno povjerenje zajednice 20 i pet dokaza.'), to: 'm08_expose' },
  { t: 'Ovo je za Eleanor. (Obračun)', to: 'm08_revenge' },
  { t: 'Povuci se za sada.' }]);
n('m08_arrest', 'abel', 'Imam ugovor na kojem piše „bez zapisa”, i njegov potpis iznad mojega. Ne idem na dno sam, gospodine Vane. (Rusk polaže oružje na tlo.)', [{ t: 'Pametno. Obojica, prema kapiji.', fx: (g) => g.resolveConfrontation('arrest') }]);
n('m08_expose', 'silas', 'Čitaju? Tko će im… (Iza tebe stoje ljudi iz baraka, Eleanor otvara bilježnicu. Stražari jedan za drugim skidaju kompanijske trake.)', [{ t: 'Oni. Oni će čitati.', fx: (g) => g.resolveConfrontation('exposed') }]);
n('m08_revenge', 'silas', 'Znao sam da si na kraju ipak samo brat s pištoljem. Rusk!', [{ t: 'Neka bude.', fx: (g) => { g.setFlag('silas_fight'); g.log('m08', 'Odabrao si osobni obračun.'); } }, { t: 'Ne. Neću ti dati tu priču.', to: 'm08_1' }]);
topic('nora', 'Izvornici su tvoji. Neka radi zakon.', (g) => g.stage('m08', 's3'), 'm08_law', true);
topic('eleanor', 'Izvornici pripadaju javnosti. Ti ih čuvaj.', (g) => g.stage('m08', 's3'), 'm08_public', true);
topic('amos', 'Izvornici pripadaju ljudima s popisa.', (g) => g.stage('m08', 's3'), 'm08_comm', true);
const partner = (p: 'law' | 'public' | 'community', txt: string) => (g: Sim) => { g.s.campaign.partner = p; if (p === 'law') g.rep('law', 12, 'Dokazi predani zakonu'); if (p === 'community') g.rep('community', 6, 'Dokazi zajednici'); g.log('m08', txt); g.emit('custom:partner'); };
n('m08_law', 'nora', 'Svaka stranica dobiva broj, svaki broj dobiva svjedoka. Vidimo se pod zvonom. Kopije ostaju vama, inzistiram.', [{ t: 'Pod zvonom.', fx: partner('law', 'Izvornike si predao šerifici Flint.') }]);
n('m08_public', 'eleanor', 'Tiskara u tri grada, tri različita urednika. Jednog mogu kupiti. Tri teško. Vidimo se pod zvonom, svi.', [{ t: 'Pod zvonom.', fx: partner('public', 'Izvornike si predao Eleanor za javnu istragu.') }]);
n('m08_comm', 'amos', 'Onda će svako ime odlučiti za sebe. To je sporije. I ispravno. Sastajemo se pod zvonom.', [{ t: 'Pod zvonom.', fx: partner('community', 'Izvornike si predao zajednici.') }]);

/* ── M09 ─────────────────────────────────────────── */
topic('eleanor', 'Svi su ovdje. Počnimo.', (g) => g.stage('m09', 's2'), 'm09_1', true);
n('m09_1', 'eleanor', 'Šest svežnjeva na jednom stolu. Prije tri tjedna bili su to samo glasovi iza vrata. Lottie je tražila riječ.', [{ t: 'Slušamo.', to: 'm09_2' }]);
n('m09_2', 'lottie', (g) => (g.s.campaign.protectedWitness ? 'Zovem se Lottie Hayes i ovo govorim naglas. Clara Moss stoji kraj mene, jer je sama odlučila doći. To je razlika.' : 'Zovem se Lottie Hayes i ovo govorim naglas. Clara Moss nije ovdje. Netko je njezino ime izgovorio prije nje.'), [{ t: 'Nastavi.', to: 'm09_3' }]);
n('m09_3', 'miriam', (g) => (g.s.campaign.confrontationOutcome === 'revenge' ? 'Vane više ne prijeti. Ali način na koji je to završilo… ljudi su šutjeli cijelim putem ovamo, Elias.' : 'Vane je završio bez ijednog nepotrebnog metka. Ljudi su to primijetili. I pjevali su putem.'), [{ t: 'Ostaje odluka o kopijama.', to: 'm09_4' }]);
const final = (r: 'law' | 'public' | 'community', txt: string) => (g: Sim) => { g.s.campaign.finalEvidenceRecipient = r; g.log('m09', txt); };
n('m09_4', 'eleanor', 'Kopije su spremne. Tko ih dobiva? Tvoj je glas jedan od mnogih, ali nosio si ih najdulje.', [
  { t: 'Neovisna javna istraga i novine.', fx: final('public', 'Kopije idu neovisnoj javnoj istrazi.'), to: 'm09_5' },
  { t: 'Sud, preko šerifice Flint.', fx: final('law', 'Kopije idu sudu.'), to: 'm09_5' },
  { t: 'Mercy Station. Neka zajednica odluči.', fx: final('community', 'Kopije idu zajednici u Mercyju.'), to: 'm09_5' }]);
n('m09_5', 'eleanor', (g) => ({ public: 'Onda pišem do jutra. Ovaj put s potpisima.', law: 'Onda Nori treba veći ormar. I netko tko će je podsjećati svaki tjedan.', community: 'Onda ja danas samo slušam. Neobično. Dobro.', none: '' })[g.s.campaign.finalEvidenceRecipient], [{ t: 'Tako neka bude.', fx: talk('eleanor:m09') }]);
topic('amos', 'Htio si razgovarati.', (g) => g.stage('m09', 's3'), 'm09_6', true);
n('m09_6', 'amos', 'Prekrižio sam tvoje ime na onih jedanaest otpremnica. Ne zato što je dug plaćen. Zato što si prestao računati.', [{ t: 'A sada?', to: 'm09_7' }]);
n('m09_7', 'amos', 'Sada? Bunar u Mercyju treba novi vitao, most treba dvije daske. Prisega nije ono što kažeš pod zvonom, Elias. Ono je što radiš sutra.', [{ t: 'Onda, do sutra.', fx: talk('amos:m09') }]);

/* ── Sporedne ────────────────────────────────────── */
const avail = (q: string) => (g: Sim) => g.available(q);
topic('ben', 'Imaš li posla?', avail('s1'), 's1_1');
n('s1_1', 'ben', 'Očevo sedlo ispalo mi je s kola negdje oko Willow Crossinga. Ne vrijedi mnogo novca, zato ga nitko i ne traži kako treba.', [{ t: 'Potražit ću ga.', fx: (g) => g.startQuest('s1') }, { t: 'Možda poslije.' }]);
n('o_sad1', 'Trag kola', 'Kotač je poskočio na dasci mosta. Prema dubini traga, kola su tu bila puna, a dalje lakša.', [{ t: 'Dalje.', fx: (g) => g.emit('obj:sad1') }]);
n('o_sad2', 'Poderani remen', 'Stara koža, uredno šivana. Inicijali „J. C.” Netko je sedlo vukao prema istoku ograde.', [{ t: 'Dalje.', fx: (g) => g.emit('obj:sad2') }]);
n('o_sad3', 'Staro sedlo', 'Ležalo je u travi, suho i cijelo. S donje strane urezano: „Za Bena, kad naraste.”', [{ t: 'Ponesi sedlo.', fx: (g) => { g.setFlag('qi_saddle'); g.emit('obj:sad3'); } }]);
topic('ben', 'Našao sam sedlo.', (g) => g.stage('s1', 's2'), 's1_2');
n('s1_2', 'ben', '„Kad naraste.” Četrdeset i tri mi je, valjda sam dovoljno narastao. Hvala ti, Elias.', [{ t: 'Čuvaj ga.', fx: (g) => { g.setFlag('qi_saddle', false); talk('ben:s1')(g); } }]);
topic('samuel', 'Treba li ti kurir?', avail('s2'), 's2_1');
n('s2_1', 'samuel', 'Jednom kurir… Evo paketa za ambulantu u Mercyju. Zavoji. Roka nema, ali Ruth cijeni brzinu.', [{ t: 'Preuzimam.', fx: (g) => { g.startQuest('s2'); g.setFlag('qi_package'); g.s.cooldowns['s2_start'] = g.now(); } }, { t: 'Ne sada.' }]);
topic('ruth', 'Paket iz Last Embera.', (g) => g.stage('s2', 's1'), 's2_2');
n('s2_2', 'ruth', (g) => (g.now() - (g.s.cooldowns['s2_start'] ?? 0) <= 300 ? 'Već? Uzmi i ovo povrh dogovora. Brzina ovdje nekad znači više od lijeka.' : 'Stigao je cijel, to je najvažnije. Hvala, Elias.'), [{ t: 'Drago mi je.', fx: (g) => { if (g.now() - (g.s.cooldowns['s2_start'] ?? 0) <= 300) g.moneyOnce('s2_bonus', 400, 'Napojnica za brzinu'); g.setFlag('qi_package', false); talk('ruth:s2')(g); } }]);
topic('ines', 'Djeluješ zabrinuto.', avail('s3'), 's3_1');
n('s3_1', 'ines', 'Putnik Isaac trebao je prijeći jučer. Našla sam mu lulu na kamenu, još toplu. Pogledaj čamac i ono ognjište južno. Ne sviđa mi se tišina.', [{ t: 'Pogledat ću.', fx: (g) => g.startQuest('s3') }, { t: 'Nemam vremena.' }]);
n('o_riv1', 'Prevrnuti čamac', 'Netko ga je namjerno okrenuo i sakrio vesla. Otisci vode dalje od ceste, bez trčanja.', [{ t: 'Zapamti.', fx: (g) => g.emit('obj:riv1') }]);
n('o_riv2', 'Ugašeno ognjište', 'Pepeo zatrpan pijeskom. Uz njega komad kompanijske obavijesti: „ODBJEGLI DUŽNIK”.', [{ t: 'Zapamti.', fx: (g) => g.emit('obj:riv2') }]);
topic('isaac', 'Ti si Isaac?', (g) => g.stage('s3', 's2'), 's3_2');
n('s3_2', 'isaac', 'Ovisi tko pita. Ako si od kompanije, nisam. Ako si od Ines, reci joj da sam dobro i da mi nedostaje lula.', [
  { t: 'Mercy Station prima ljude bez pitanja.', fx: (g) => { g.log('s3', 'Uputio si Isaaca u Mercy Station.'); g.rep('community', 3, 'Siguran savjet'); talk('isaac:s3')(g); } },
  { t: 'Reći ću joj samo da si živ.', fx: (g) => { g.log('s3', 'Čuvao si Isaacovo skrovište.'); talk('isaac:s3')(g); } }]);
topic('ines', 'Isaac je živ.', (g) => g.stage('s3', 's3'), 's3_3');
n('s3_3', 'ines', 'Živ! Onda mu čuvam lulu, a tebi dugujem više od ovoga. Ali zasad imam samo ovo.', [{ t: 'Dovoljno je.', fx: talk('ines:s3') }]);
topic('hollis', 'Treba li što prevesti?', avail('s5'), 's5_1');
n('s5_1', 'hollis', 'Bakar za Adu Miller. Plaćen, popisan, moj. Kompanijska kola tražila bi pola. Ti tražiš $20, i to ti dajem na riječ.', [{ t: 'Natovari.', fx: (g) => { g.startQuest('s5'); g.setFlag('qi_copper'); } }, { t: 'Drugi put.' }]);
n('o_traveler', 'Putnik kraj kola', 'Žena podupire kola leđima. „Kotač. Samo ga trebam držati pet minuta, a imam dvije ruke.”', [{ t: 'Pridrži kola.', fx: (g) => { g.setFlag('s5_help'); g.advance(20); g.rep('community', 4, 'Pomoć na cesti'); g.emit('custom:traveler'); } }, { t: 'Žurim. Oprostite.' }]);
topic('ada', 'Hollisov bakar.', (g) => g.stage('s5', 's1'), 's5_2');
n('s5_2', 'ada', 'Točna mjera. Vidiš kako to izgleda kad nitko ne krade usput? Evo.', [{ t: 'Pozdravit ću Hollisa.', fx: (g) => { g.setFlag('qi_copper', false); talk('ada:s5')(g); } }]);
topic('samuel', 'Što je s pismom bez adrese?', avail('s6'), 's6_1');
n('s6_1', 'samuel', 'Piše samo: „Onome koji čisti imena.” Lijep rukopis, dvadeset godina star papir. Nemam srca baciti ga.', [{ t: 'Naći ću ga.', fx: (g) => { g.startQuest('s6'); g.setFlag('qi_letter'); } }, { t: 'Neka još malo čeka.' }]);
n('o_grave1', 'Očišćen kamen', '„Anna Holt, 1829–1851.” Slova su iznova uklesana, pažljivo, više puta.', [{ t: 'Dalje.', fx: (g) => g.emit('obj:grave1') }]);
n('o_grave2', 'Drugi natpis', '„Nepoznat putnik. Netko ga je čekao.” Ista ruka, isti nagib slova.', [{ t: 'Dalje.', fx: (g) => g.emit('obj:grave2') }]);
topic('ezra', 'Imam pismo za onoga koji čisti imena.', (g) => g.stage('s6', 's2'), 's6_2');
n('s6_2', 'ezra', 'Annin rukopis. Napisala ga je prije nego… Dvadeset godina klešem njezino ime, a ona je sve to vrijeme pisala meni. Pročitat ću ga večeras. Polako.', [{ t: 'Uzmi si vremena.', fx: (g) => { g.setFlag('qi_letter', false); talk('ezra:s6')(g); } }]);
for (const [b, t, r] of [['b1', 'Crane je priveden.', 'Crane? Onda će cesta za Ashfall biti dosadna. Volim dosadne ceste. Evo nagrade.'], ['b2', 'Mabel je privedena.', 'Mabel je već tražila papir i pero za žalbu. S dva pravopisno besprijekorna izgovora. Evo nagrade.']] as const) {
  topic('nora', t, (g) => g.stage(b, 's2'), b + '_t');
  n(b + '_t', 'nora', r, [{ t: 'Hvala, šerifice.', fx: talk('nora:' + b) }]);
}
n('crane', 'Dusty Crane', 'Ruke daleko od pojasa i čuj me: gladan sam, umoran i imam ortaka koji loše gađa. Što hoćeš?', [
  { t: 'Nora obećava pošteno suđenje i topli obrok.', need: (g) => (g.s.reputation.law >= 5 || g.s.reputation.community >= 15 ? undefined : 'Potrebno povjerenje zakona 5 ili zajednice 15.'), fx: (g) => { g.clearEncounter('bounty_crane'); g.log('b1', 'Nagovorio si Cranea na predaju.'); }, to: 'crane2' },
  { t: 'Evo $10 za put do ureda. Hodaj ispred mene.', need: (g) => (g.s.player.moneyCents < 1000 ? 'Nemaš $10.' : undefined), fx: (g) => { g.money(-1000, 'Crane'); g.clearEncounter('bounty_crane'); g.log('b1', 'Platio si Craneu da se preda.'); }, to: 'crane2' },
  { t: 'Tebe, živog.', fx: (g) => g.provoke('bounty_crane') }, { t: 'Samo prolazim.' }]);
n('crane2', 'Dusty Crane', 'Topli obrok. Prodajem slobodu za grah. Pa dobro, bio je i gori tečaj.', [{ t: 'Idemo.' }]);
n('mabel', 'Mabel Quick', 'Prije nego što pročitaš potjernicu: moje krivotvorene karte bile su jeftinije od pravih. Tko je tu zapravo lopov?', [
  { t: 'Reci to sucu. Uvjerljiva si.', fx: (g) => { g.clearEncounter('bounty_mabel'); g.log('b2', 'Mabel se predala nakon razgovora.'); }, to: 'mabel2' },
  { t: 'Dosta priče.', fx: (g) => g.provoke('bounty_mabel') }, { t: 'Razmislit ću.' }]);
n('mabel2', 'Mabel Quick', 'Misliš? Dobro. Ali ja biram kojim ću konjem jahati.', [{ t: 'Pošteno.' }]);

/* ── Ploča i ponovljiva ruta ─────────────────────── */
n('board', 'Oglasna ploča', (g) => (g.s.campaign.campaignCompleted ? 'Preko starih kompanijskih oglasa zalijepljen je novi papir: „Sastanak odbora, svi su pozvani.”' : 'Papiri lepršaju na čavlima. Ponuda „Gray Lantern traži radnike” prekrižena je ugljenom.'), [
  { t: 'Potjernica: Dusty Crane, $40', if: avail('b1'), fx: (g) => g.startQuest('b1'), to: 'board' },
  { t: 'Potjernica: Mabel Quick, $25', if: avail('b2'), fx: (g) => g.startQuest('b2'), to: 'board' },
  { t: 'Poštanska ruta, $9', if: avail('r1'), fx: (g) => { g.startQuest('r1'); g.setFlag('qi_mail'); }, to: 'board' },
  { t: 'Odmakni se.' }]);
for (const id of ROUTE_TARGETS) topic(id, 'Dnevna pošta za tebe.', (g) => g.stage('r1', 's1') && g.routeTarget() === id, 'r1_' + id);
for (const id of ROUTE_TARGETS) n('r1_' + id, id, 'Pošta, i to danas? Samuel napreduje. Hvala ti.', [{ t: 'Do sljedeće.', fx: (g) => { g.setFlag('qi_mail', false); g.emit('talk:route:any'); } }]);

/* ── Usluge ──────────────────────────────────────── */
const shop = (npc: string, id: string, label = 'Pokaži mi robu.') => topic(npc, label, (g) => g.shopRefusal(id) === undefined, 'shop_' + id);
for (const [npc, id] of [['ada', 'miller'], ['hollis', 'hollis'], ['vale', 'vale'], ['ruth', 'mercy']] as const) { shop(npc, id); }
for (const id of ['miller', 'hollis', 'vale', 'mercy', 'bar', 'peddler']) n('shop_' + id, 'x', '', [], (g) => g.ui('shop', id));
for (const [npc, id] of [['ada', 'miller'], ['hollis', 'hollis']] as const) {
  topic(npc, (g) => 'Trguješ li? (' + (g.shopRefusal(id) ?? '') + ')', (g) => g.shopRefusal(id) !== undefined, 'closed_' + id);
  n('closed_' + id, npc, (g) => (g.s.law.wantedLevel >= 2 ? 'Ne dok te traže. Riješi to s Norom, pa dođi.' : 'Zatvoreno je. Radim od 7 ujutro. Možeš pričekati na trijemu.'), [{ t: 'Pričekaj do otvaranja.', if: (g) => g.s.law.wantedLevel < 2, fx: (g) => g.waitUntil(7) }, { t: 'Vratit ću se.' }]);
}
topic('miriam', 'Što nudiš za šankom?', () => true, 'bar');
n('bar', 'miriam', 'Gulaš, limunada od divlje kadulje i nešto jače za one koji paze. Nitko ovdje ne mora naručiti da bi sjedio.', [
  { t: 'Obrok ($3)', to: 'shop_bar' },
  { t: 'Limunada ($1, +20 izdržljivosti)', need: (g) => (g.s.player.moneyCents < 100 ? 'Nemaš $1.' : undefined), fx: (g) => { g.money(-100, 'Limunada'); g.s.player.stamina = Math.min(100, g.s.player.stamina + 20); }, to: 'bar' },
  { t: 'Soba za odmor ($5)', to: 'rest_room' }, { t: 'Ništa, hvala.' }]);
const restCh = (h: number, room: boolean): Choice => ({ t: `${h === 99 ? 'Do jutra (8:00)' : h + ' sati'}${room ? ' ($5)' : ''}`, ...(room ? { need: (g: Sim) => (g.s.player.moneyCents < SERVICES.room ? 'Nemaš $5.' : undefined) } : {}), fx: (g) => g.rest(h === 99 ? g.hoursUntil(8) : h, room) });
n('rest_room', 'Soba u salonu', 'Čista posteljina, prozor prema zvonu. Odmor vraća zdravlje, izdržljivost i konja.', [restCh(6, true), restCh(12, true), restCh(99, true), { t: 'Ne sada.' }]);
n('rest_camp', 'Logorska vatra', 'Uz vatru se možeš odmoriti besplatno, ali vraća se samo dio zdravlja.', [restCh(6, false), restCh(12, false), restCh(99, false), { t: 'Ne sada.' }]);
for (const [npc, id] of [['vale', 'heal_vale'], ['ruth', 'heal_ruth']] as const) {
  topic(npc, 'Treba mi liječenje ($8).', (g) => g.s.player.hp < 100, id);
  n(id, npc, 'Sjedni. Ovo će peckati, a onda neće.', [{ t: 'Plati $8.', need: (g) => (g.s.player.moneyCents < SERVICES.heal ? 'Nemaš $8.' : undefined), fx: (g) => { g.money(-SERVICES.heal, 'Liječenje'); g.s.player.hp = 100; g.sfx('heal'); } }, { t: 'Ipak ne.' }]);
}
topic('ben', 'Pokaži mi konje.', (g) => g.s.law.wantedLevel < 2, 'stable');
topic('wade', 'Mogu li u staju?', (g) => g.s.law.wantedLevel < 2, 'stable');
n('stable', 'x', '', [], (g) => g.ui('stable', ''));
topic('otis', 'Tri zvona?', () => true, 'cards');
topic('jonah', 'Partija Tri zvona?', (g) => !g.active('m05'), 'cards');
n('cards', 'x', '', [], (g) => g.ui('cards', ''));
topic('nora', 'Želim platiti kaznu.', (g) => g.s.law.bountyCents > 0, 'fine');
n('fine', 'nora', (g) => (g.s.law.wantedLevel > 1 ? 'Ne dok te moji ljudi još traže. Predaj se (G) ili se smiri, pa razgovaramo.' : `Na tebi stoji ${g.fmt(g.s.law.bountyCents)}. Novac rješava potjernicu, ne i sjećanje ljudi.`), [
  { t: 'Platit ću.', if: (g) => g.s.law.wantedLevel <= 1, need: (g) => (g.s.player.moneyCents < 1 ? 'Nemaš novca.' : undefined), fx: (g) => g.payFine() }, { t: 'Poslije.' }]);
topic('nora', 'Ima li posla za mene?', (g) => g.available('b1') || g.available('b2'), 'nora_jobs');
n('nora_jobs', 'nora', 'Potjernice su na ploči vani. Žive ih želim. Mrtvi loše svjedoče.', [{ t: 'Potjernica: Dusty Crane, $40', if: avail('b1'), fx: (g) => g.startQuest('b1'), to: 'nora_jobs' }, { t: 'Potjernica: Mabel Quick, $25', if: avail('b2'), fx: (g) => g.startQuest('b2'), to: 'nora_jobs' }, { t: 'Hvala.' }]);

/* ── Otkrića ─────────────────────────────────────── */
const vista: [string, string, string][] = [
  ['vista_pg', 'Vidikovac', 'Cijela dolina u jednom pogledu: rijeka, zvono, i na istoku nepomična svjetla koja ne trepere kao ostala.'],
  ['vista_af', 'Uklesana imena', 'Rudari su uklesali imena u stijenu. Pokraj zadnjeg stoji datum i riječ „otišao”, dvaput podcrtana.'],
  ['vista_wf', 'Natpis na stijeni', '„Ovdje je udovica Marsh čekala sedam proljeća. Osmo je sagradila splav.”'],
  ['vista_cr', 'Kapelica', 'Vrata su zakucana, ali pod pragom netko redovito ostavlja svježe cvijeće.'],
  ['vista_wc', 'Ploča na mostu', '„Sagradili 1859. ljudi čija imena nisu stala na ploču.” Netko ih je ugljenom počeo dopisivati.'],
  ['vista_le', 'Zvono', 'Napuklo je, zato ga zovu Šuplje zvono. Kažu da puca svaki put kad grad prešuti nešto važno.'],
];
for (const [id, name, txt] of vista) n('o_' + id, name, txt, [{ t: 'Zapiši u dnevnik.', fx: (g) => g.discover(id) }]);

/* ── Dinamični susreti ───────────────────────────── */
const dynEnd = (g: Sim) => g.endDyn();
n('dyn_lost', 'Izgubljen putnik', 'Oprostite! Hodam u krug od jutra. Koja je ovo strana svijeta?', [{ t: 'Pokaži put do najbližeg grada.', fx: (g) => { g.rep('community', 3, 'Upućen putnik'); dynEnd(g); } }, { t: 'Podijeli obrok.', need: (g) => (g.count('meal') < 1 ? 'Nemaš obrok.' : undefined), fx: (g) => { g.take('meal', 1); g.rep('community', 5, 'Podijeljen obrok'); g.give('trinket', 1); dynEnd(g); } }, { t: 'Ne mogu pomoći.', fx: dynEnd }]);
n('dyn_cart', 'Vozač prevrnutih kola', 'Osovina drži, ali sam ih ne mogu podići. Jedna jaka ruka i gotovi smo.', [{ t: 'Podigni kola.', fx: (g) => { g.advance(10); g.rep('community', 3, 'Pomoć na cesti'); g.money(300, 'Zahvala vozača'); dynEnd(g); } }, { t: 'Žurim.', fx: dynEnd }]);
n('dyn_debt', 'Žena s papirom u ruci', 'Utjerivač traži četiri dolara za dug mog pokojnog oca. Papir ima današnji datum, a otac je umro lani.', [
  { t: 'Taj papir ne vrijedi ništa. Čuvaj ga kao dokaz.', fx: (g) => { g.rep('community', 4, 'Osporen lažni dug'); g.rep('company', -3, 'Osporen lažni dug'); dynEnd(g); } },
  { t: 'Plati $4 da se smire.', need: (g) => (g.s.player.moneyCents < 400 ? 'Nemaš $4.' : undefined), fx: (g) => { g.money(-400, 'Tuđi dug'); g.rep('community', 2, 'Plaćen tuđi dug'); dynEnd(g); } }, { t: 'Nije moja stvar.', fx: dynEnd }]);
n('dyn_peddler', 'Putujući trgovac', 'Sve što ti treba i ponešto što ti ne treba! Prašina je besplatna.', [{ t: 'Pokaži robu.', to: 'shop_peddler' }, { t: 'Sretan put.' }]);

export const NODES = D;
export const TOPICS = T;

/** Ulazni čvor razgovora: pozdrav ovisi o reputaciji, vremenu i fazi priče. */
export function hub(g: Sim, id: string): Node {
  const def = NPC[id];
  if (!def) return { who: id, text: '…', choices: [{ t: 'Doviđenja.' }] };
  const h = g.hour(), rep = g.s.reputation.community, visits = g.talkCount(id);
  let text: string;
  if (g.s.law.wantedLevel >= 2 && def.faction !== 'company') text = 'Ne ovdje. Traže te po cijeloj dolini.';
  else if (rep <= -25 && def.faction === 'civil') text = 'Priča se svašta o tebi. Reci što trebaš i idi.';
  else if (g.s.campaign.campaignCompleted && visits % 2 === 0 && POST[g.s.campaign.endingId]) text = POST[g.s.campaign.endingId]!;
  else if ((h >= 22 || h < 5) && def.night) text = def.night;
  else if (rep >= 30 && def.faction === 'civil' && visits % 3 === 0) text = 'Elias! Uvijek si dobrodošao. ' + def.lines[visits % def.lines.length];
  else text = def.lines[visits % def.lines.length]!;
  const list = TOPICS.filter((t) => t.npc === id && t.if(g)).sort((a, b) => Number(!!b.main) - Number(!!a.main));
  const choices: Choice[] = list.map((t) => ({ t: (t.main ? '◆ ' : '') + (typeof t.t === 'string' ? t.t : t.t(g)), to: t.to }));
  choices.push({ t: 'Doviđenja.' });
  return { who: id, text, choices };
}
const POST: Record<string, string> = {
  zora: 'Čitao si novine? Prvi put pišu o nama, a ne umjesto nas.',
  zakon: 'Kažu da suđenje traje. Neka. Prvi put imamo na što čekati.',
  bez_mira: 'Vanea nema. A opet, sinoć je netko obilazio s novim ugovorima.',
  vlastiti_put: 'Glasali smo sinoć. Tri sata prepirke. Bilo je divno.',
};
export const QUEST_ITEMS: Record<string, [string, string]> = { qi_saddle: ['Sedlo Bena Colea', 'Za povratak u staju Flint & Hoof.'], qi_package: ['Paket za Mercy', 'Zavoji za ambulantu.'], qi_copper: ['Hollisov bakar', 'Pošiljka za Adu Miller.'], qi_letter: ['Pismo bez adrese', '„Onome koji čisti imena.”'], qi_mail: ['Vreća pošte', 'Dnevna pošta za primatelja na karti.'] };
