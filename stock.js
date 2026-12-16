import { chromium } from 'playwright';

export const url = 'https://direct.playstation.com/en-us/buy-consoles/certified-refurbished-playstation5-digital-edition-console-model-group-slim-and-dualsense-controller-cosmic-red';

export async function openBrowser() {
  return chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
}

export async function classify(page) {
  const title = await page.locator('h1:visible').first().innerText({ timeout: 5000 });
  if (!['refurbished', 'digital', 'slim', 'cosmic red'].every(word =>
    title.toLowerCase().includes(word))) throw Error('Unexpected product title');

  const main = page.locator('main:visible').first();
  const area = await main.count() ? main : page.locator('body');
  const text = (await area.innerText()).split(/you may also like|related products|frequently bought together/i)[0];
  const unavailable = /out of stock|currently unavailable|sold out|temporarily unavailable/i.test(text);
  const buttons = area.getByRole('button', { name: /^add to (cart|basket)$/i });
  const buy = await buttons.count() === 1 && await buttons.first().isVisible()
    && await buttons.first().isEnabled() && /add to (cart|basket)/i.test(text);
  if (buy && !unavailable) return true;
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

export async function notify(available, sent, channels, save) {
  if (!available) {
    if (sent.length) save([]);
    return;
  }
  const failed = [];
  await Promise.all(Object.entries(channels).map(async ([name, send]) => {
    if (sent.includes(name)) return;
    try {
      await send();
    } catch {
      failed.push(name);
      return;
    }
    sent.push(name);
    save(sent);
    console.log(name, 'accepted by provider');
  }));
  if (failed.length) throw Error('Check credentials and provider logs for ' + failed.join(', '));
}
