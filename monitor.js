import { restockHtml } from './email.js';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { check, classify, openBrowser, notify, url } from './stock.js';

if (existsSync('.env')) process.loadEnvFile();
const env = process.env;
const dry = process.argv.includes('--check');
const simulate = process.argv.includes('--simulate');
const subjects = {
  restock: 'In stock: refurbished PS5 Digital Slim + Cosmic Red DualSense',
  reminder: 'PS5 still is not in stock',
  test: '[TEST] PS5 stock alerts'
};

async function send(kind) {
  const user = env.GMAIL_USER || env.ALERT_EMAIL;
  const mail = nodemailer.createTransport({
    service: 'gmail', auth: { user, pass: env.GMAIL_APP_PASSWORD },
    connectionTimeout: 15000, socketTimeout: 20000
  });
  const subject = (simulate ? '[SIMULATION] ' : '') + subjects[kind];
  const checkedAt = new Date().toISOString();
  const message = simulate || kind === 'test'
    ? 'This is a test. It says nothing about actual stock.'
    : subjects[kind] + '\nChecked at ' + checkedAt;
  try {
    const result = await mail.sendMail({
      from: user, to: env.ALERT_EMAIL, subject,
      html: kind === 'restock' ? restockHtml(simulate, checkedAt) : undefined,
      text: message + '\n\nRefurbished PS5 Digital Slim + Cosmic Red DualSense\n' + url
    });
    if (!result.accepted.length) throw Error();
  } catch (error) {
    throw Error('Email failed ' + (error.code || 'delivery error'));
  }
}

async function simulateRestock() {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage();
    let state = {};
    let count = 0;
    const title = '<h1>Refurbished PS5 Digital Slim + Cosmic Red</h1>';
    const buy = '<button>Add to Cart</button>';
    for (const control of ['Currently Unavailable', buy, buy]) {
      await page.setContent(title + control);
      state = await notify(await classify(page), state, async kind => {
        if (++count !== 1 || kind !== 'restock') throw Error('Unexpected alert');
        await send(kind);
      });
    }
    if (count !== 1) throw Error('Missing alert');
  } finally {
    await browser.close();
  }
}

async function run() {
  const available = await check();
  if (env.GITHUB_OUTPUT) writeFileSync(env.GITHUB_OUTPUT, `available=${available}\n`, { flag: 'a' });
  console.log(new Date().toISOString(), available ? 'In stock' : 'Unavailable');
  if (dry) return;
  const saved = existsSync('stock.json') ? JSON.parse(readFileSync('stock.json')) : {};
  const state = Array.isArray(saved) ? { alerted: saved.includes('email') } : saved;
  const next = await notify(available, state, send);
  writeFileSync('stock.json.tmp', JSON.stringify(next));
  renameSync('stock.json.tmp', 'stock.json');
}

if (!dry && !(env.ALERT_EMAIL && env.GMAIL_APP_PASSWORD)) throw Error('Missing email settings');
if (dry) await run();
else if (simulate) await simulateRestock();
else if (process.argv.includes('--test-email')) await send('test');
else if (process.argv.includes('--once')) await run();
else {
  const deadline = process.argv.includes('--window') ? Date.now() + 600000 : Infinity;
  let failures = 0;
  while (Date.now() < deadline) {
    const start = Date.now();
    try {
      await run();
      failures = 0;
    } catch (error) {
      console.error(error.message);
      if (++failures >= 3 && Number.isFinite(deadline)) throw error;
    }
    if (start + 30000 >= deadline) break;
    await new Promise(resolve => setTimeout(resolve, Math.max(1000, start + 30000 - Date.now())));
  }
}
