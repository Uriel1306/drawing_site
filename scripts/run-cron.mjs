// Runs the Worker's hourly job once against `npm run dev`; local cron triggers never fire on their own.
//
// Usage: npm run cron:local               as if it ran now
//        npm run cron:local -- --hours=2  as if it ran two hours from now, for example to test mail retries
const argument = process.argv.slice(2).join(' ');
const match = /^(?:--hours=(\d+(?:\.\d+)?))?$/.exec(argument);
if (!match) {
  console.error('Usage: npm run cron:local -- [--hours=N]');
  process.exit(1);
}

const time = Date.now() + Number(match[1] ?? 0) * 60 * 60 * 1000;
const url = `http://127.0.0.1:8787/cdn-cgi/local/scheduled?time=${Math.round(time)}`;
const response = await fetch(url).catch(() => null);
if (!response) {
  console.error('The Worker is not running. Start it with: npm run dev');
  process.exit(1);
}
console.log(`Scheduled job as of ${new Date(time).toISOString()}: ${response.status} ${await response.text()}`);
if (!response.ok) process.exit(1);
