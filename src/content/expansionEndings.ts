import type { ExpansionEndingId, ExpansionState } from '../state';

export interface ExpansionEnding { id: ExpansionEndingId; title: string; scene: string[]; /** Lasting changes, each backed by props, prices or people in the world. */ changes: string[] }
export const EXPANSION_ENDINGS: Record<ExpansionEndingId, ExpansionEnding> = {
  fairer: { id: 'fairer', title: 'A Fairer Frontier', scene: ['The scales in seven towns are checked on the same morning, by seven people who have never met. Six are correct. The seventh is corrected before noon.', 'Helen Price loses her pencil and nobody can cheat her anyway.', 'In Rivermark a crate is opened, counted and closed again, and Bennett Vale writes: "As stated." He underlines it.'], changes: ['Provisions cost a little less in all seven towns.', 'New market stalls stand in Last Ember and Slatewater Junction.', 'The freight notices at Slatewater have been replaced by a public price board.'] },
  accord: { id: 'accord', title: "The People's Accord", scene: ['Seven copies, seven signatures, and one coffee ring that everyone agrees to call the seal.', 'On Mondays the books are open. The first Monday, forty people come. The second, four. "That is the point," says Vivian Locke. "They could."', 'Lydia Ross sends the text down the wire, word for word, and for once charges nothing.'], changes: ['The common council cuts stage fares to a quarter, for good.', 'A meeting place with benches stands beside the depot and by the River Exchange.', 'Notices of the common council hang in Slatewater and Rivermark.'] },
  costly: { id: 'costly', title: 'A Costly Victory', scene: ['The record stays incomplete. Arthur Crane goes on tipping his hat on Depot Avenue, and people go on not returning it.', 'Some of the money comes back. Some of the trust does not.', 'Eleanor prints what is certain and leaves the rest of the page white. "They can see the gap," she says. "It has a shape."'], changes: ['Arthur Crane keeps his warehouse, and the crates outside it.', 'Slate Row tenants have hung their own notice beside his.', 'A watch lamp and a bench for the night walkers stand on Slate Row.'] },
  long_road: { id: 'long_road', title: 'The Long Road', scene: ['The court sets a date, and then another date. The dossier travels in a locked case, and Silas Hartley travels with it.', 'Nothing is decided this year. Nothing is forgotten either.', 'Malcolm Ash opens a new route book. On the inside of the cover he signs his name, slightly larger than before.'], changes: ['Sealed crates wait outside the Slatewater warehouse.', 'A court notice hangs at the Junction Records Office.', 'A rest stop for witnesses and riders stands at Dry Creek.'] },
};
/** Fixed priority, no chance involved. Called once, at the end of M19. */
export function expansionEnding(x: ExpansionState): ExpansionEndingId {
  if (x.outcome === 'formalInquiry') return x.sharing === 'withheld' && x.witness !== 'public' && x.inquiry === 'quiet' ? 'long_road' : 'fairer';
  if (x.outcome === 'negotiatedAccord') return 'accord';
  if (x.outcome === 'publicExposure') return x.trade === 'collective' || x.inquiry === 'public' ? 'accord' : 'fairer';
  return 'costly';
}
