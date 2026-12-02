import { describe, it, expect } from 'vitest';
import fs from 'fs';
/* L1: the bundled app.js carries data/learn.json (offline) and the Learn module; no portfolio-replacing code was added */
const app = fs.readFileSync(new URL('../../prototype/v4/app.js', import.meta.url), 'utf8');
const real = JSON.parse(fs.readFileSync(new URL('../../data/learn.json', import.meta.url), 'utf8'));
describe('L1 bundle', () => {
  it('app.js embeds learn.json exactly', () => {
    const m = /\.raw = (\{.*\});\n/.exec(app);
    expect(m).not.toBeNull();
    expect(JSON.parse(m[1])).toEqual(real);
  });
  it('Learn route and Settings row exist; no Home card or tab', () => {
    expect(app).toContain("data-go=\"learn\" data-testid=\"learn-row\"");
    expect(app).toContain("route === 'learn'");
    expect(/data-pg-tab[^\n]*learn/i.test(app)).toBe(false);
  });
});
