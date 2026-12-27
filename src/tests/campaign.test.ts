import { describe, expect, it } from 'vitest';
import { Bot, playCampaign, type Route } from './bot';
import { ENDINGS } from '../content/endings';
import { validateSave, serialize } from '../systems/SaveSystem';

const base: Route = { law: false, m02: 'a', protect: true, jonah: true, confront: 'exposed', final: 'public' };
const cases: [keyof typeof ENDINGS, Partial<Route>][] = [
  ['zora', {}],
  ['zakon', { law: true, m02: 'b', confront: 'arrest', final: 'law', jonah: false }],
  ['bez_mira', { confront: 'revenge', final: 'public', protect: false, jonah: false }],
  ['vlastiti_put', { final: 'community', law: true }],
];
describe('kampanja M01–M09 odigrana kroz stvarne događaje', () => {
  for (const [end, o] of cases) it('završetak: ' + end, () => {
    const b = new Bot();
    let shown = '';
    b.g.bus.on('ending', (e) => { shown = e.id; });
    playCampaign(b, { ...base, ...o });
    const c = b.g.s.campaign;
    expect(c.endingId).toBe(end); expect(shown).toBe(end); expect(c.campaignCompleted).toBe(true);
    expect([...c.evidenceIds].sort()).toEqual(['E1', 'E2', 'E3', 'E4', 'E5', 'E6']);
    expect(new Set(b.g.s.completedRewardKeys).size).toBe(b.g.s.completedRewardKeys.length);
    expect(new Set(b.g.actors.map((a) => a.id)).size).toBe(b.g.actors.length);
    validateSave(serialize(b.g.s, 'slot1'));
    // Nakon kampanje svijet nastavlja raditi
    const m = b.g.s.player.moneyCents;
    b.wait(5); b.g.finishCampaign();
    expect(b.g.s.player.moneyCents).toBe(m);
    b.talk('ada', []);
    if (process.env.BOTLOG) console.log(end, 'padova', b.downs, 'vrijeme', b.g.time.toFixed(0), 's novac', m, JSON.stringify(b.g.s.reputation), b.g.debug.length);
  });
});
