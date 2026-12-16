import { chromium } from 'playwright';

export const url = 'https://direct.playstation.com/en-us/buy-consoles/certified-refurbished-playstation5-digital-edition-console-model-group-slim-and-dualsense-controller-cosmic-red';

export async function openBrowser() {
  return chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
}

export async function classify(page) {
  const title = await page.locator('h1:visible').first().innerText({ timeout: 5000 });
  if (!['refurbished', 'digital', 'slim', 'cosmic red'].every(word =>
    title.toLowerCase().includes(word))) throw Error('Unexpected product title');

  // Sony repeats the bundle control in the hero and sticky purchase bar.
  const target = page.locator('button.add-to-cart[data-product-code="1000057264"]');
  if (await target.count()) {
    const buyable = await target.evaluateAll(buttons => buttons.some(button =>
      button.getClientRects().length && getComputedStyle(button).visibility === 'visible'
      && !button.matches(':disabled,[aria-disabled="true"]')));
    const sold = await page.locator('.button-placeholder')
      .filter({ has: target }).locator('.out-stock-wrpr:visible').count();
    if (buyable && !sold) return true;
    if (!buyable && sold) return false;
    if (buyable) throw Error('Conflicting bundle controls');
  }

  const main = page.locator('main:visible').first();
  const area = await main.count() ? main : page.locator('body');
  const text = (await area.innerText()).split(/you may also like|related products|frequently bought together/i)[0];
  const unavailable = /out of stock|currently unavailable|sold out|temporarily unavailable/i.test(text);
  const buttons = area.getByRole('button', { name: /^add to (cart|basket)$/i });
  const buy = await buttons.count() === 1 && await buttons.first().isVisible()
    && await buttons.first().isEnabled() && /add to (cart|basket)/i.test(text);
  if (buy && !unavailable && !(await target.count())) return true;
  if (unavailable && !buy) return false;
  throw Error('Missing or conflicting purchase controls');
}

export async function check() {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ locale: 'en-US' });
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (!response?.ok()) throw Error('Store HTTP status ' + response?.status());
    await page.waitForTimeout(6000);
    if (page.url().split(/[?#]/)[0].replace(/\/$/, '') !== url) throw Error('Store redirected');
    return await classify(page);
  } finally {
    await browser.close();
  }
}

export const interval = 6 * 60 * 60 * 1000;

export async function notify(available, state, send, now = Date.now()) {
  if (available === true) {
    if (!state.alerted) await send('restock');
    return { alerted: true };
  }
  if (available !== false) throw Error('Unknown stock status');
  if (state.due == null) return { due: now + interval };
  if (now < state.due) return state;
  await send('reminder');
  return { due: now + interval };
}
