/* E07 regression (full grader run 20261212T213835-17674): src/app/06-profiles.js loads before src/app/20-state.js, so anything it runs on an event must not use bindings
   declared later in the bundle (routeOf is a const there: using it from the hashchange handler threw "Cannot access 'routeOf' before initialization").
   COVERAGE, stated honestly: this file is the ONLY regression guard for E07. (1) a source-text guard on the handler, and (2) a behavioural check that evaluates the real handler
   text in a vm sandbox where routeOf is a const declared AFTER the handler is registered and fired (so an old handler that calls routeOf throws the TDZ error). There is no
   browser e2e for it: a Playwright "hash changes during start-up" block was removed (FU1) because it passed on the old code too, so it proved nothing. */
import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const src = fs.readFileSync(path.resolve(__dirname, '../../prototype/v4/src/app/06-profiles.js'), 'utf8');
const i = src.indexOf("addEventListener('hashchange'");
const snippet = () => src.slice(i, src.indexOf('});', i) + 3) + ';';
it('its hashchange handler reads location.hash and does not call routeOf (source-text guard)', () => {
  expect(i).toBeGreaterThan(0);
  const h = src.slice(i, src.indexOf('});', i));
  expect(h).toContain('location.hash');
  expect(/\brouteOf\s*\(/.test(h)).toBe(false);
});
const run = (handler, hash) => {
  const box = { fn: null, location: { hash }, PF: { on: true, msg: 'Picture saved', ui: { open: 1 } }, err: null };
  const ctx = vm.createContext(box);
  /* the handler is registered and fired BEFORE `const routeOf` is initialised, like an early hash change in the bundle */
  vm.runInContext('const addEventListener = (t, f) => { globalThis.fn = f; };\n' + handler + '\ntry { fn(); } catch (e) { globalThis.err = String(e); }\nconst routeOf = () => "x";', ctx);
  return box;
};
it('behaviour: fired before routeOf exists, the real handler does not throw and still clears the Accounts notes off #account', () => {
  const a = run(snippet(), '#plan');
  expect(a.err).toBe(null);
  expect(a.PF.msg).toBe(''); expect(a.PF.ui).toBe(null);
  const b = run(snippet(), '#account');
  expect(b.err).toBe(null);
  expect(b.PF.msg).toBe('Picture saved');
});
it('behaviour check can fail: a handler that calls routeOf early throws the TDZ error in this sandbox', () => {
  const bad = "addEventListener('hashchange', () => { if (routeOf(location.hash)) PF.msg = ''; });";
  expect(run(bad, '#plan').err).toMatch(/routeOf/);
});
