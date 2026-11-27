// How long the page's main thread is held while the game loads (Patch's test counts 3 s as not responding):
// every long task from a cold load to a few seconds into the title, with what the loader said at the time.
//   node scripts/holds.mjs [url] [--runs 3] [--q "level=bridge"]
// Muted, pointer-lock guarded.
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5342/';
const runs = Number(arg('runs', 3));
const q = String(arg('q', ''));
for (let r = 1; r <= runs; r++) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: CHROME_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => {
    const p = (window.__holds = []);
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) p.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), saying: document.querySelector('#loading .s')?.textContent ?? '' });
      }).observe({ type: 'longtask', buffered: true });
    } catch {}
  });
  await page.goto(`${url}${q ? `?${q}` : ''}`);
  await page.waitForSelector('#card #start', { timeout: 120000 });
  await page.waitForTimeout(3000);
  const holds = await page.evaluate(() => window.__holds);
  holds.sort((a, b) => b.ms - a.ms);
  console.log(`run ${r}: longest ${holds[0]?.ms ?? 0} ms; over 250 ms: ${holds.filter((h) => h.ms > 250).map((h) => `${h.ms} at ${h.at} (${h.saying})`).join(', ') || 'none'}`);
  await browser.close();
}
