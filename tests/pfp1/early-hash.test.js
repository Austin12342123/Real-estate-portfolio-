/* E07 regression (full grader run 20261212T213835-17674): src/app/06-profiles.js loads before src/app/20-state.js, so anything it runs on an event must not use bindings
   declared later in the bundle (routeOf is a const there: using it from the hashchange handler threw "Cannot access 'routeOf' before initialization"). */
import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const src = fs.readFileSync(path.resolve(__dirname, '../../prototype/v4/src/app/06-profiles.js'), 'utf8');
it('its hashchange handler reads location.hash and does not call routeOf', () => {
  const i = src.indexOf("addEventListener('hashchange'");
  expect(i).toBeGreaterThan(0);
  const h = src.slice(i, src.indexOf('});', i));
  expect(h).toContain('location.hash');
  expect(/\brouteOf\s*\(/.test(h)).toBe(false);
});
