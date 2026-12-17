// Screenshots for review and CI artifacts. Run: npx playwright test --project=screens
const { test } = require('@playwright/test');
const path = require('path');
const { PAGES, sealDeclaration } = require('./helpers');

const OUT = process.env.SCREENS_DIR || path.join(__dirname, '..', 'screens');
const SIZES = [[390, 844], [430, 932], [1440, 900]];

for (const pg of PAGES) {
  for (const [w, h] of SIZES) {
    test(`${pg.name} ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(pg.url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${pg.name}-${w}x${h}.png`), fullPage: true });
      await page.screenshot({ path: path.join(OUT, `${pg.name}-${w}x${h}-fold.png`) });
    });
  }
}

for (const [w, h] of [[390, 844], [1440, 900]]) {
  test(`interactive: Declaration of Intent ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/index.html', { waitUntil: 'networkidle' });
    await page.click('.cat[data-cat="1"]');
    await page.click('.cat[data-cat="7"]');
    await page.locator('.cat[data-cat="14"]').scrollIntoViewIfNeeded();
    await page.click('.cat[data-cat="14"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `interactive-picker-${w}x${h}.png`) });
    await page.fill('#declName', 'Ada the Unbeaten');
    await page.check('#human');
    await page.click('#sealBtn');
    await page.waitForTimeout(1200);
    await page.locator(w < 900 ? '#cert' : '#declare .declare-grid').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -70));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `interactive-declaration-${w}x${h}.png`) });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dlBtn')]);
    await dl.saveAs(path.join(OUT, `interactive-certificate-canvas-${w}.png`));
  });
}

test('easter egg: the goat', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html', { waitUntil: 'networkidle' });
  for (let i = 0; i < 3; i++) await page.click('#seal');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'interactive-goat-390x844.png') });
});
