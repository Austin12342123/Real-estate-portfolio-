/* B3 (bug report part 2): the Add screen no longer makes an asset from grey placeholder numbers; Address, Price and Rent (or Owner profit) must be typed (or an example picked).
   The older graders tap Add without typing anything and only care about the asset that comes out; this helper types exactly what the placeholders showed (and the old default name), so what they
   assert (default price, rent, name, loan) is unchanged. A picked example needs nothing typed, so nothing is filled then. */
async function fill(page) {
  await page.waitForSelector('[data-testid=confirm-add]').catch(() => {}); /* the Add screen may still be drawing right after the tap that opened it */
  if (await page.$('[data-testid=ex-using]')) return;
  const nm = await page.$('[data-testid=add-name]');
  if (!nm) return;
  const btn = ((await page.textContent('[data-testid=confirm-add]').catch(() => '')) || '').trim().replace(/^Add\s+/, '');
  const def = { home: 'New home', 'commercial property': 'New commercial property', business: 'New business' }[btn] || 'New ' + btn;
  const type = async (sel, txt) => { const l = page.locator(sel).first(); if ((await l.inputValue().catch(() => 'x')) !== '') return; await l.click(); await page.keyboard.insertText(txt); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(40); };
  await type('[data-testid=add-name]', def);
  for (const t of ['add-price', 'add-rent']) { const ph = await page.getAttribute('[data-testid=' + t + ']', 'placeholder').catch(() => null); if (ph) await type('[data-testid=' + t + ']', ph); }
}
async function click(page, sel) { await fill(page); await page.click(sel || '[data-testid=confirm-add]'); }
module.exports = { fill, click };
