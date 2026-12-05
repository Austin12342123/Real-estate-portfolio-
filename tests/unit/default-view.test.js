/* DV1 + TT1: the timeline and the net worth chart show together; the only saved choice is both | hide; an old saved timeline | nw becomes both. */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const read = (f) => fs.readFileSync(V4 + f, 'utf8');
describe('TT1 default view', () => {
  const app = read('app.js');
  it('defaults to both and accepts only both | hide; old timeline | nw migrate to both', () => {
    expect(app).toMatch(/startView: 'both'/);
    expect(app).toMatch(/STARTVIEWS = \['both', 'hide'\]/);
    expect(app).toMatch(/UI\.startView === 'timeline' \|\| UI\.startView === 'nw'[^\n]*UI\.startView = 'both'/);
  });
  it('the chart is opened from the choice at start and whenever the page opens; Hide never leaves a stale tab', () => {
    expect(app).toMatch(/UI\.open = UI\.startView !== 'hide'/);
    expect(app).toMatch(/UI\.tab = 'timeline'/);
    expect(app.match(/applyStartView\(\)/g).length).toBeGreaterThanOrEqual(3);
  });
  it('the open/closed state is still never saved (OPENKEYS keeps open)', () => {
    expect(app).toMatch(/OPENKEYS = \['coll', 'open'/);
  });
  it('the Planned page renders timeline and net worth together, and the Timeline page has the net worth card', () => {
    expect(app).toMatch(/\$\{timeline\(pl\)\}<div class="sec" data-testid="pl-nw-h">Net worth<\/div>\$\{nwChart\(pl\)\}/);
    expect(app).not.toContain('data-testid="timeline-toggle"');
    expect(app).not.toContain('data-testid="networth-toggle"');
    expect(app).toContain('data-testid="tl-networth"');
  });
  it('Settings row has two buttons and an (i) with a glossary entry', () => {
    expect(app).toContain("['both', 'Timeline and net worth']");
    expect(app).toContain("['hide', 'Hidden']");
    expect(app).toContain("infoBtn('startview')");
    expect(read('info.js')).toMatch(/startview: \{ t: 'Planned page opens with'/);
  });
});
