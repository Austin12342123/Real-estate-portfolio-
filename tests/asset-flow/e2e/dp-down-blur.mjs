// Regression (J62 root cause): leaving the down payment $ or % box updates its sibling at once (no sleep).
// PW_DIR=<dir with node_modules/playwright> node tests/asset-flow/e2e/dp-down-blur.mjs   (exit 1 on failure)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire((process.env.PW_DIR || path.dirname(fileURLToPath(import.meta.url))) + '/');
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../prototype/v4');
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 390, height: 844 } });
const c = await page.context().newCDPSession(page);
if (process.env.THROTTLE) await c.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE });
let bad = 0;
const val = (k) => page.inputValue('#app input[data-p="h.maple.' + k + '"]');
const edit = async (k, s) => { await page.locator('#app input[data-p="h.maple.' + k + '"]').first().click(); await page.keyboard.press('Control+A'); await page.keyboard.insertText(s); await page.keyboard.press('Tab'); };
const expect = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + ': ' + got + (ok ? '' : ' (wanted ' + want + ')')); };
for (let i = 0; i < 5; i++) {
  await page.goto('file://' + root + '/index.html#house-maple');
  await page.reload();
  await page.waitForTimeout(700);
  for (let n = 0; n < 30; n++) { const x = await page.$('#app [data-coll][aria-expanded=false]'); if (!x) break; await x.click(); await page.waitForTimeout(30); }
  await edit('price', '190000'); await page.waitForTimeout(450);
  await edit('down', '20000'); /* no sleep: read right after Tab */
  expect('down -> dp #' + i, await val('dp'), '10.53');
  await edit('dp', '10'); /* no sleep */
  expect('dp -> down #' + i, await val('down'), '19,000');
}
await b.close();
process.exit(bad ? 1 : 0);
