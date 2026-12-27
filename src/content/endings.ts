import type { CampaignFlags, EndingId, RepScale } from '../state';

export interface EndingDef { id: EndingId; title: string; scene: string[]; world: string }
export const ENDINGS: Record<EndingId, EndingDef> = {
  zora: { id: 'zora', title: 'Zora nad dolinom', scene: ['Neovisna istraga otvara se u školskoj učionici, jer sudnica ima Vaneovo ime iznad vrata. Lottie govori prva. Nitko je ne prekida.', 'Nora skida kompanijske bočne kopče sa svoje opreme i vješa novi popis dežurstava. Polovica imena na njemu nekoć je bila u Vaneovoj knjizi.', 'Eleanor tiska posljednju stranicu i ostavlja prazan stupac. „Za ono što ćemo tek saznati”, kaže.'], world: 'Gray Lantern Company gubi utjecaj. Gradovi biraju zajednički odbor.' },
  zakon: { id: 'zakon', title: 'Zakon i pepeo', scene: ['Vane i Rusk putuju istočno pod pratnjom. Sudac traži izvornike, pečate, datume. Sve postoji.', 'Postupak traje mjesecima. Amos svaki tjedan jaše u grad i pita isto pitanje: „A jamstva?”', 'Nora mu jednog jutra umjesto odgovora pruži ključ arhive.'], world: 'Kompanija je pod sudskom upravom. Promjena je spora, ali zapisana.' },
  bez_mira: { id: 'bez_mira', title: 'Pobjeda bez mira', scene: ['Vaneovo ime nestaje s ploče. Do zime se pojavi drugo, s istim prezimenom na ugovorima.', 'Ljudi su slobodni i to je istina. Ali polovica knjige nikad nije izašla na svjetlo, a neki te u salonu više ne pozdravljaju.', 'Eleanor zatvara bilježnicu. „Htjela sam da završi priča, Elias. Završio je samo čovjek.”'], world: 'Osobni sukob je gotov. Korupcija je promijenila potpis.' },
  vlastiti_put: { id: 'vlastiti_put', title: 'Dolina bira vlastiti put', scene: ['Kopije ostaju na dugom stolu u Mercyju. Svako ime ima glas o tome što će se objaviti.', 'Neki odluče govoriti, neki ne. Ruth zapisuje oba odgovora jednako pažljivo.', 'Amos dopisuje novi naslov preko staroga popisa: „Dužni smo jedni drugima.”'], world: 'Uzajamna pomoć jača. Budućnost doline ostaje otvorena, ali njezina.' },
};
export interface EndingInput { campaign: CampaignFlags; reputation: Record<RepScale, number>; allies: number }
/** Međusobno isključivi uvjeti s fiksnim prioritetom; poziva se isključivo u M09. */
export function computeEnding(i: EndingInput): EndingId {
  const c = i.campaign;
  if (!c.safeGroup) throw new Error('Kampanja se ne može završiti bez oslobađanja skupine.');
  if (c.confrontationOutcome === 'revenge') return 'bez_mira';
  if (c.finalEvidenceRecipient === 'public' && c.evidenceIds.length === 6 && i.reputation.community >= 30 && i.allies >= 3) return 'zora';
  if (c.finalEvidenceRecipient === 'law' && c.evidenceIds.length >= 4) return 'zakon';
  if (c.finalEvidenceRecipient === 'community') return 'vlastiti_put';
  return 'bez_mira';
}
