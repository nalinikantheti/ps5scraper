import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { check, notify, url } from './stock.js';

if (existsSync('.env')) process.loadEnvFile();
const env = process.env;
const subject = 'In stock: refurbished PS5 Digital Slim + Cosmic Red DualSense';
const text = subject + '\n' + url;
const channels = {};
if (env.ALERT_EMAIL && env.GMAIL_APP_PASSWORD) {
  channels.email = async () => {
    const user = env.GMAIL_USER || env.ALERT_EMAIL;
    const mail = nodemailer.createTransport({
      service: 'gmail', auth: { user, pass: env.GMAIL_APP_PASSWORD },
      connectionTimeout: 15000, socketTimeout: 20000
    });
    await mail.sendMail({ from: user, to: env.ALERT_EMAIL, subject, text });
  };
}
const sid = env.TWILIO_ACCOUNT_SID;
if (sid && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM && env.ALERT_PHONE) {
  channels.sms = async () => {
    const auth = Buffer.from(sid + ':' + env.TWILIO_AUTH_TOKEN).toString('base64');
    const response = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', {
      method: 'POST', headers: { Authorization: 'Basic ' + auth },
      body: new URLSearchParams({ From: env.TWILIO_FROM, To: env.ALERT_PHONE, Body: text }),
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok || !(await response.json()).sid) throw Error('SMS rejected');
  };
}
const once = process.argv.includes('--once');
const dry = process.argv.includes('--check') || (once && !Object.keys(channels).length);
if (dry) console.log('Check only. Notifications disabled.');
async function run() {
  const available = await check();
  if (env.GITHUB_OUTPUT) writeFileSync(env.GITHUB_OUTPUT, `available=${available}\n`, { flag: "a" });
  console.log(new Date().toISOString(), available ? 'In stock' : 'Unavailable');
  if (dry) return;
  const sent = existsSync('stock.json') ? JSON.parse(readFileSync('stock.json')) : [];
  await notify(available, sent, channels, state => {
    writeFileSync('stock.json.tmp', JSON.stringify(state));
    renameSync('stock.json.tmp', 'stock.json');
  });
}
if (!dry && !Object.keys(channels).length) throw Error('No alerts configured. See README.md');
if (!dry) console.log('Enabled alerts', Object.keys(channels));
if (once || dry) await run();
else {
  while (true) {
    const start = Date.now();
    try { await run(); } catch (error) { console.error(error.message); }
    await new Promise(resolve => setTimeout(resolve, Math.max(1000, start + 300000 - Date.now())));
  }
}
