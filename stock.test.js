import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, openBrowser, notify } from './stock.js';

test('rendered purchase controls and ambiguous pages', async t => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const title = '<h1>Certified Refurbished PS5 Digital Slim + Cosmic Red</h1>';
  const buy = '<button>Add to Cart</button>';
  const bundle = '<button data-product-code="1000057264" class="add-to-cart">Add to Cart</button>';
  const other = bundle.replace('1000057264', 'other');
  await page.setContent(title + bundle + bundle + other + 'Currently unavailable');
  assert.equal(await classify(page), true);
  await page.setContent(title + '<div class="button-placeholder"><div class="out-stock-wrpr">Currently Unavailable</div>' +
    bundle.replace('<button', '<button hidden') + '</div>' + other);
  assert.equal(await classify(page), false);
  await page.setContent(title + buy);
  assert.equal(await classify(page), true);
  await page.setContent(title + 'Currently Unavailable<button disabled>Add to Cart</button>');
  assert.equal(await classify(page), false);
  for (const html of [title, title + 'Sold out' + buy, '<h1>Other</h1>' + buy]) {
    await page.setContent(html);
    await assert.rejects(classify(page));
  }
});

test('six-hour reminders, immediate restock and reset', async () => {
  const hour = 3600000;
  let state = {};
  const messages = [];
  async function run(stock, hours) {
    state = await notify(stock, state, kind => messages.push(kind), hours * hour);
  }
  await run(false, 0);
  await run(false, 5.99);
  assert.deepEqual(messages, []);
  await run(false, 6);
  await run(false, 7);
  await run(false, 12);
  await assert.rejects(run(null, 18));
  await run(true, 18);
  await run(true, 25);
  await run(false, 26);
  await run(true, 27);
  assert.deepEqual(messages, ['reminder', 'reminder', 'restock', 'restock']);
});

test('failed sends leave both types of alert eligible for retry', async () => {
  for (const stock of [true, false]) {
    const state = { due: 0 };
    await assert.rejects(notify(stock, state, () => { throw Error(); }));
    let sent = 0;
    await notify(stock, state, () => sent++);
    assert.equal(sent, 1);
  }
});

test('restock email button opens the exact bundle page', async t => {
  const { restockHtml } = await import('./email.js');
  const { url } = await import('./stock.js');
  const browser = await openBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const simulation of [true, false]) {
    await page.setContent(restockHtml(simulation, '12:00 UTC'));
    const button = page.getByRole('link', { name: 'BUY IT NOW', exact: true });
    assert.ok(await button.isVisible());
    assert.equal(await button.getAttribute('href'), url);
    assert.equal((await page.innerText('body')).includes('Simulation only'), simulation);
  }
});
