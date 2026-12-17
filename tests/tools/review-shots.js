// Review screenshots for the design pass (not run in CI).
// Usage: node tools/review-shots.js <outDir> [baseURL]
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || 'review';
const base = process.argv[3] || 'http://localhost:8080';
fs.mkdirSync(out, { recursive: true });
const CONFIGS = [
  { w: 384, h: 854, dpr: 3, scale: 1 },
  { w: 384, h: 854, dpr: 3, scale: 1.3 },
  { w: 320, h: 700, dpr: 2, scale: 1 },
  { w: 1440, h: 900, dpr: 1, scale: 1 },
];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const c of CONFIGS) {
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr });
    const page = await ctx.newPage();
    if (c.scale !== 1) {
      await page.route(/\.html(\?.*)?$|\/$/, async (route) => {
        if (route.request().resourceType() !== 'document') return route.continue();
        const res = await route.fetch();
        const body = (await res.text()).replace('<head>', `<head><style>html{font-size:${16 * c.scale}px!important}</style>`);
        await route.fulfill({ response: res, body });
      });
    }
    for (const pg of ['index', 'rules', '404']) {
      await page.goto(`${base}/${pg}.html`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      const tag = `${pg}-${c.w}-${c.scale}x`;
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.screenshot({ path: path.join(out, `${tag}-fold.png`) });
      // Full-page captures above ~16k device pixels are unreliable; drop the DPR for those.
      if (h * c.dpr > 16000) {
        const ctx2 = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1 });
        const p2 = await ctx2.newPage();
        if (c.scale !== 1) await p2.route(/\.html(\?.*)?$/, async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, body: (await res.text()).replace('<head>', `<head><style>html{font-size:${16 * c.scale}px!important}</style>`) }); });
        await p2.goto(`${base}/${pg}.html`, { waitUntil: 'networkidle' });
        await p2.evaluate(() => document.fonts.ready);
        await p2.waitForTimeout(250);
        await p2.screenshot({ path: path.join(out, `${tag}-full.png`), fullPage: true });
        await ctx2.close();
      } else {
        await page.screenshot({ path: path.join(out, `${tag}-full.png`), fullPage: true });
      }
      console.log(tag, 'height', h);
    }
    await ctx.close();
  }
  await browser.close();
})();
