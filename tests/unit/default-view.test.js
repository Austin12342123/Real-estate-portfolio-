/* DV1: the default chart view on the Planned page is Timeline; the Settings row is wired in source, has a glossary entry, and the view list is the same three as the page toggle. */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const read = (f) => fs.readFileSync(V4 + f, 'utf8');
describe('DV1 default view', () => {
  const app = read('app.js');
  it('defaults to Timeline and accepts only timeline | nw | hide', () => {
    expect(app).toMatch(/startView: 'timeline'/);
    expect(app).toMatch(/STARTVIEWS = \['timeline', 'nw', 'hide'\]/);
    expect(app).toMatch(/STARTVIEWS\.indexOf\(UI\.startView\) < 0\) UI\.startView = 'timeline'/);
  });
  it('the chart is opened from the choice at start and whenever the page opens', () => {
    expect(app).toMatch(/UI\.open = UI\.startView !== 'hide'/);
    expect(app.match(/applyStartView\(\)/g).length).toBeGreaterThanOrEqual(3);
  });
  it('the open/closed state is still never saved (OPENKEYS keeps open)', () => {
    expect(app).toMatch(/OPENKEYS = \['coll', 'open'/);
  });
  it('Settings row has the three buttons and an (i) with a glossary entry', () => {
    for (const k of ['timeline', 'nw', 'hide']) expect(app).toContain("['" + k + "', ");
    expect(app).toContain("infoBtn('startview')");
    expect(read('info.js')).toMatch(/startview: \{ t: 'Planned page opens with'/);
  });
});
