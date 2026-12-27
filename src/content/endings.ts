import type { CampaignFlags, EndingId, RepScale } from '../state';

export interface EndingDef { id: EndingId; title: string; scene: string[]; world: string }
export const ENDINGS: Record<EndingId, EndingDef> = {
  zora: { id: 'zora', title: 'Dawn over the Valley', scene: ["The independent inquiry opens in the schoolroom, because the courthouse has Vane's name above the door. Lottie speaks first. Nobody interrupts her.", "Nora takes the company buckles off her gear and hangs a new duty roster. Half the names on it were once in Vane's ledger.", 'Eleanor prints the last page and leaves one column blank. "For what we have yet to learn," she says.'], world: 'The Gray Lantern Company is losing its hold. The towns elect a joint committee.' },
  zakon: { id: 'zakon', title: 'Law and Ashes', scene: ['Vane and Rusk ride east under escort. The judge asks for originals, seals, dates. All of it exists.', 'The proceedings take months. Every week Amos rides into town and asks the same question: "And the guarantees?"', 'One morning, instead of an answer, Nora hands him the key to the archive.'], world: 'The company is in court receivership. Change is slow, but it is on the record.' },
  bez_mira: { id: 'bez_mira', title: 'Victory without Peace', scene: ["Vane's name comes down off the sign. By winter another goes up, with the same surname on the contracts.", 'The people are free, and that is the truth. But half the ledger never saw daylight, and some folks in the saloon no longer greet you.', 'Eleanor closes her notebook. "I wanted the story to end, Elias. Only a man did."'], world: 'The personal feud is over. The corruption changed its signature.' },
  vlastiti_put: { id: 'vlastiti_put', title: 'The Valley Chooses Its Own Road', scene: ['The copies stay on the long table at Mercy. Every name has a say in what is published.', 'Some decide to speak, some do not. Ruth writes down both answers with equal care.', 'Amos writes a new title over the old list: "What We Owe Each Other."'], world: "Mutual aid is growing. The valley's future is still open, but it is the valley's own." },
};
export interface EndingInput { campaign: CampaignFlags; reputation: Record<RepScale, number>; allies: number }
/** Međusobno isključivi uvjeti s fiksnim prioritetom; poziva se isključivo u M09. */
export function computeEnding(i: EndingInput): EndingId {
  const c = i.campaign;
  if (!c.safeGroup) throw new Error('The campaign cannot end before the group is freed.');
  if (c.confrontationOutcome === 'revenge') return 'bez_mira';
  if (c.finalEvidenceRecipient === 'public' && c.evidenceIds.length === 6 && i.reputation.community >= 30 && i.allies >= 3) return 'zora';
  if (c.finalEvidenceRecipient === 'law' && c.evidenceIds.length >= 4) return 'zakon';
  if (c.finalEvidenceRecipient === 'community') return 'vlastiti_put';
  return 'bez_mira';
}
