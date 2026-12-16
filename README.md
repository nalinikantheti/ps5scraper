# PS5 Direct stock alerts

Watches the US refurbished PS5 Digital Slim bundle with a Cosmic Red controller. The first positive check sends the product link immediately by email. An explicit sellout resets alerts. Unrecognized pages fail the check and preserve state. Check the live page before relying on the selectors in stock.js.

## GitHub Actions

1. Add repository secrets under Settings → Secrets and variables → Actions → New repository secret. Keep all values out of Git.
   - ALERT_EMAIL is the recipient Gmail address. GMAIL_APP_PASSWORD is a Google app password for that account (requires two-step verification). To send from a different Gmail account also set GMAIL_USER.
2. Put the files including .github/workflows/watch.yml on the default branch and enable Actions. Run PS5 stock manually from Actions and confirm the reported status matches the store. A live run can send alerts.
3. Review failed runs for blocked pages or provider errors. Provider acceptance does not guarantee delivery.

The schedule requests a run every five minutes. GitHub can delay or drop runs and disable inactive public schedules after 60 days. Budget for around 8,640 runs per 30 days in private repositories. Cache eviction can repeat an alert. Use only one scheduler.

## Always-on machine

With Node 24 run `npm ci` and `npx playwright install --with-deps chromium`, or set CHROME_PATH to an installed Chrome or Chromium executable instead of downloading a browser. Run `npm test` for offline checks and `npm run check` for a live check without sending. Supply the same settings in a private .env file and run `npm start` for 30-second polling. Keep the process running and retain stock.json between restarts. The machine needs access to PlayStation Direct, smtp.gmail.com and api.twilio.com.

## Timing and simulation

The first confirmed sellout starts a six-hour timer. The first successful unavailable check at or after the deadline sends a reminder and starts another six hours. Availability takes priority and stops reminders until the next sellout. Failed checks never send status updates. Cache loss can restart the timer.

Run Test PS5 email in Actions to render a synthetic sellout followed by two buyable pages. This sends one labeled simulation email and never reads or changes production state.

Each GitHub job checks every 30 seconds for up to ten minutes. Runs are serialized. Scheduler delays can leave gaps. The final status step shows the last successful check. Each positive transition triggers email immediately during the job.
