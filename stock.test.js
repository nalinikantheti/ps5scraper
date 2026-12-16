import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, openBrowser, notify } from './stock.js';

test('rendered purchase controls and ambiguous pages', async t => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const title = '<h1>Certified Refurbished PS5 Digital Slim + Cosmic Red</h1>';
  const buy = '<button>Add to Cart</button>';
  await page.setContent(title + buy);
  assert.equal(await classify(page), true);
  await page.setContent(title + 'Currently Unavailable<button disabled>Add to Cart</button>');
  assert.equal(await classify(page), false);
  for (const html of [title, title + 'Sold out' + buy, '<h1>Other</h1>' + buy]) {
    await page.setContent(html);
    await assert.rejects(classify(page));
  }
});

test('retry only failed channel and reset on sellout', async () => {
  let state = [], emails = 0, texts = 0;
  const channels = {
    email() { emails++; },
    sms() { if (!texts++) throw Error(); }
  };
  const run = available => notify(available, [...state], channels, s => state = [...s]);
  await assert.rejects(run(true), /sms/);
  await run(true);
  await run(true);
  assert.deepEqual([emails, texts], [1, 2]);
  await run(false);
  await run(true);
  assert.deepEqual([emails, texts], [2, 3]);
});
