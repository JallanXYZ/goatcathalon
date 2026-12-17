// Screenshots for review and CI artifacts. Run: npx playwright test --project=screens
const { test } = require('@playwright/test');
const path = require('path');
const { PAGES } = require('./helpers');

const OUT = process.env.SCREENS_DIR || path.join(__dirname, '..', 'screens');
const SIZES = [[390, 844], [430, 932], [1440, 900]];

async function shoot(page, name, { full = true } = {}) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  if (full) await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  await page.screenshot({ path: path.join(OUT, `${name}-fold.png`) });
}

for (const pg of PAGES) {
  for (const [w, h] of SIZES) {
    test(`${pg.name} ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(pg.url, { waitUntil: 'networkidle' });
      await shoot(page, `${pg.name}-${w}x${h}`);
    });
  }
}

/* The owner's phone: about 384 CSS px wide at DPR 3, with and without system font scaling. */
test.describe('phone 384x854 @ DPR 3', () => {
  test.use({ viewport: { width: 384, height: 854 }, deviceScaleFactor: 3 });
  for (const scale of [1, 1.3]) {
    for (const pg of PAGES) {
      test(`${pg.name} at ${scale}x text`, async ({ page }) => {
        if (scale !== 1) {
          await page.route(/\.html(\?.*)?$/, async (route) => {
            const res = await route.fetch();
            await route.fulfill({ response: res, body: (await res.text()).replace('<head>', `<head><style>html{font-size:${16 * scale}px!important}</style>`) });
          });
        }
        await page.goto(pg.url, { waitUntil: 'networkidle' });
        const h = await page.evaluate(() => document.documentElement.scrollHeight);
        // Chromium cannot capture more than ~16k device pixels in one go; fold-only beyond that.
        await shoot(page, `phone-384x854-dpr3-${scale}x-${pg.name}`, { full: h * 3 < 16000 });
      });
    }
  }
});

test('phone 384x854: every fold open', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 854 });
  await page.goto('/index.html', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details.fold').forEach((d) => { d.open = true; }));
  await shoot(page, 'phone-384x854-folds-open-index');
});
