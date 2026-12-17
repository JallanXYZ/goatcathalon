// Text-fit checks: no text may overflow, clip, truncate or ellipsize, at any phone width,
// with Android-style font scaling, with and without the webfonts.
// Run: npx playwright test --project=checks specs/fit.spec.js
const { test, expect } = require('@playwright/test');
const { PAGES } = require('./helpers');

const FIT_WIDTHS = [320, 360, 375, 384, 390, 412, 430, 1440];
const SCALES = [1, 1.15, 1.3];
// Mobile home page height budget at 384 px (it was about 17,400 px before the polish pass).
const HEIGHT_BUDGET_1X = 8000;
const HEIGHT_BUDGET_13X = 11000;

/**
 * Simulate Android system font scaling (and the desktop "font size" setting) by raising the root
 * font size before anything renders: the HTML is rewritten on the way in, so the page's own
 * scripts and first layout already see the scaled text.
 */
async function useFontScale(page, scale, { blockFonts = false } = {}) {
  if (blockFonts) await page.route('**/*.woff2', (r) => r.abort());
  if (scale === 1) return;
  await page.route(/\/(index\.html|rules\.html|404\.html)?(\?.*)?$/, async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const body = (await res.text()).replace('<head>', `<head><style>html{font-size:${16 * scale}px!important}</style>`);
    await route.fulfill({ response: res, body, headers: { ...res.headers(), 'content-type': 'text/html; charset=utf-8' } });
  });
}

/** Runs in the page: returns a list of human-readable problems. */
function auditText() {
  const vw = document.documentElement.clientWidth;
  const problems = [];
  const TOL = 1;
  const isHeading = (el) => !!el.closest('h1,h2,h3,.wordmark,.brand');
  const px = (v) => parseFloat(v) || 0;
  const label = (el) => {
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32)}"`;
  };
  const visuallyHidden = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return true;
      const r = a.getBoundingClientRect();
      if ((cs.clip !== 'auto' || cs.clipPath !== 'none') && r.width <= 2 && r.height <= 2) return true;
    }
    return false;
  };

  // 1. No ellipsis or line clamping anywhere.
  document.querySelectorAll('body *').forEach((el) => {
    const cs = getComputedStyle(el);
    if (cs.textOverflow === 'ellipsis') problems.push(`text-overflow:ellipsis on ${label(el)}`);
    const clamp = cs.webkitLineClamp || cs.getPropertyValue('-webkit-line-clamp');
    if (clamp && clamp !== 'none') problems.push(`line-clamp on ${label(el)}`);
  });

  // 2. Every visible text node must sit inside its box, inside the viewport, and unclipped.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (!parent || parent.closest('svg,script,style,noscript,template')) continue;
    if (visuallyHidden(parent)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) continue; // not rendered (closed <details>, hidden)
    const tr = {
      left: Math.min(...rects.map((r) => r.left)),
      right: Math.max(...rects.map((r) => r.right)),
      top: Math.min(...rects.map((r) => r.top)),
      bottom: Math.max(...rects.map((r) => r.bottom)),
    };
    // The box the text must fit: the nearest ancestor that is not display:inline.
    let box = parent;
    while (box && /^inline$|^contents$/.test(getComputedStyle(box).display)) box = box.parentElement;
    if (!box) continue;
    const key = box;
    // Is the text inside an intentionally scrollable container (and not a heading)?
    let scroller = null;
    for (let a = box; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/auto|scroll/.test(cs.overflowX) && a !== document.body) { scroller = a; break; }
    }
    if (scroller && !isHeading(parent)) continue;

    const bcs = getComputedStyle(box);
    const br = box.getBoundingClientRect();
    const transformed = bcs.transform !== 'none';
    const cl = br.left + px(bcs.borderLeftWidth) + px(bcs.paddingLeft);
    const cr = br.right - px(bcs.borderRightWidth) - px(bcs.paddingRight);
    const tag = seen.has(key) ? null : label(box);
    if (!transformed && (tr.left < cl - TOL || tr.right > cr + TOL)) {
      problems.push(`text overflows its box: ${tag || label(box)} text ${Math.round(tr.left)}..${Math.round(tr.right)} box ${Math.round(cl)}..${Math.round(cr)}`);
    }
    if (tr.left < -TOL || tr.right > vw + TOL) {
      problems.push(`text outside the viewport: ${label(box)} text ${Math.round(tr.left)}..${Math.round(tr.right)} vw ${vw}`);
    }
    // Clipped by an ancestor with overflow hidden/clip?
    for (let a = parent.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const clipsX = /hidden|clip/.test(cs.overflowX), clipsY = /hidden|clip/.test(cs.overflowY);
      if (!clipsX && !clipsY) continue;
      if (a === document.body) continue; // body clips at the viewport, covered above
      const ar = a.getBoundingClientRect();
      if (clipsX && (tr.left < ar.left - TOL || tr.right > ar.right + TOL)) problems.push(`text clipped horizontally by ${label(a)}: ${label(box)}`);
      if (clipsY && (tr.top < ar.top - TOL || tr.bottom > ar.bottom + TOL)) problems.push(`text clipped vertically by ${label(a)}: ${label(box)}`);
    }
    seen.add(key);
  }

  // 3. Elements that keep their text on one line must not be wider than their own box.
  document.querySelectorAll('.brand, .brand span, .wordmark, h1, h2, h3, button, .btn, label, th, td, .stamp, .badge, summary').forEach((el) => {
    if (visuallyHidden(el) || !el.getClientRects().length) return;
    const cs = getComputedStyle(el);
    if (/^inline$/.test(cs.display)) return;
    if (/auto|scroll/.test(cs.overflowX) && !isHeading(el)) return;
    if (el.scrollWidth > el.clientWidth + TOL && el.clientWidth > 0) problems.push(`scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}: ${label(el)}`);
  });

  const sw = document.documentElement.scrollWidth;
  if (sw > window.innerWidth) problems.push(`document scrollWidth ${sw} > viewport ${window.innerWidth}`);
  return [...new Set(problems)];
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(80);
}

test.describe('9. text fit: no overflow, clipping or truncation', () => {
  for (const pg of PAGES) {
    for (const scale of SCALES) {
      test(`${pg.name} @ font scale ${scale}x, widths ${FIT_WIDTHS.join('/')}`, async ({ page }) => {
        await useFontScale(page, scale);
        const failures = [];
        for (const w of FIT_WIDTHS) {
          await page.setViewportSize({ width: w, height: 900 });
          await page.goto(pg.url, { waitUntil: 'load' });
          await settle(page);
          const fs = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
          expect(parseFloat(fs)).toBeCloseTo(16 * scale, 1);
          const probs = await page.evaluate(auditText);
          probs.forEach((p) => failures.push(`${w}px ${scale}x: ${p}`));
          // Open every fold too, and check the revealed content.
          const opened = await page.evaluate(() => {
            const folds = [...document.querySelectorAll('details')].filter((d) => !d.open);
            folds.forEach((d) => { d.open = true; });
            return folds.length;
          });
          if (opened) {
            await page.waitForTimeout(30);
            (await page.evaluate(auditText)).forEach((p) => failures.push(`${w}px ${scale}x (folds open): ${p}`));
          }
        }
        expect(failures, failures.slice(0, 25).join('\n')).toEqual([]);
      });
    }
  }

  for (const pg of PAGES) {
    test(`${pg.name} with the webfonts blocked (fallback fonts), 1x and 1.3x`, async ({ page }) => {
      const failures = [];
      for (const scale of [1, 1.3]) {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await useFontScale(page, scale, { blockFonts: true });
        for (const w of FIT_WIDTHS) {
          await page.setViewportSize({ width: w, height: 900 });
          await page.goto(pg.url, { waitUntil: 'load' });
          await page.waitForTimeout(80);
          const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length);
          expect(loaded, 'webfonts should be blocked in this run').toBe(0);
          (await page.evaluate(auditText)).forEach((p) => failures.push(`${w}px ${scale}x no-webfont: ${p}`));
        }
      }
      expect(failures, failures.slice(0, 25).join('\n')).toEqual([]);
    });
  }

  test('the wordmarks fit in one line at 384px, scaled or not, and never clip', async ({ page }) => {
    for (const scale of [1, 1.3]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await useFontScale(page, scale);
      await page.setViewportSize({ width: 384, height: 854 });
      await page.goto('/index.html', { waitUntil: 'load' });
      await settle(page);
      const m = await page.evaluate(() => [...document.querySelectorAll('.wordmark, .brand .bt')].map((el) => {
        const r = document.createRange(); r.selectNodeContents(el);
        const rects = r.getClientRects();
        const lines = new Set([...rects].map((x) => Math.round(x.top))).size;
        return { cls: el.className, w: r.getBoundingClientRect().width, cw: el.clientWidth, lines, fs: parseFloat(getComputedStyle(el).fontSize) };
      }));
      for (const x of m) {
        expect(x.w, `${x.cls} @ ${scale}x`).toBeLessThanOrEqual(x.cw + 1);
        expect(x.lines, `${x.cls} @ ${scale}x stays on one line`).toBe(1);
      }
      const hero = m.find((x) => /wordmark/.test(x.cls));
      expect(hero.fs, 'hero wordmark stays large').toBeGreaterThan(30);
    }
  });
});

test.describe('10. mobile page length', () => {
  test(`home page at 384px is under ${HEIGHT_BUDGET_1X}px (1x) and ${HEIGHT_BUDGET_13X}px (1.3x)`, async ({ page }) => {
    for (const [scale, budget] of [[1, HEIGHT_BUDGET_1X], [1.3, HEIGHT_BUDGET_13X]]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await useFontScale(page, scale);
      await page.setViewportSize({ width: 384, height: 854 });
      await page.goto('/index.html', { waitUntil: 'load' });
      await settle(page);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      console.log(`index height @384px ${scale}x: ${h}px (budget ${budget})`);
      expect(h).toBeLessThan(budget);
    }
  });

  test('without JavaScript every fold is open and all content is visible', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 384, height: 854 } });
    const page = await ctx.newPage();
    await page.goto('/index.html');
    const closed = await page.evaluate(() => [...document.querySelectorAll('details.fold')].filter((d) => !d.open).length);
    expect(closed).toBe(0);
    expect(await page.locator('details.fold').count()).toBeGreaterThan(3);
    for (const sel of ['.cat[data-cat="1"]', '.cat[data-cat="20"]', '.master', '.case', '.charter dl']) {
      await expect(page.locator(sel).first()).toBeVisible();
    }
    await ctx.close();
  });

  test('folds open and close by keyboard and a deep link opens its fold', async ({ page }) => {
    await page.setViewportSize({ width: 384, height: 854 });
    await page.goto('/index.html');
    const fold = page.locator('#masters details.fold');
    await expect(fold).not.toHaveAttribute('open', '');
    await fold.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(fold).toHaveAttribute('open', '');
    await expect(page.locator('.master').first()).toBeVisible();
    const box = await fold.locator('summary').boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Space');
    await expect(fold).not.toHaveAttribute('open', '');
    await page.goto('/index.html#charter');
    await expect(page.locator('#office details.fold')).toHaveAttribute('open', '');
  });

  test('tap targets are at least 44x44 on mobile', async ({ page }) => {
    for (const url of ['/index.html', '/rules.html', '/404.html']) {
      await page.setViewportSize({ width: 384, height: 854 });
      await page.goto(url);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      const small = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll('a[href],button,summary,input,select,textarea').forEach((el) => {
          if (el.classList.contains('skip') || !el.getClientRects().length) return;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden') return;
          // Links inside running text are exempt (WCAG 2.5.8 inline exception).
          if (el.tagName === 'A' && cs.display === 'inline' && el.closest('p,li,dd,td,small') && !el.closest('nav,.toc,.menu')) return;
          let r = el.getBoundingClientRect();
          if (el.type === 'checkbox' && el.closest('label')) r = el.closest('label').getBoundingClientRect();
          if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        });
        return out;
      });
      expect(small, url).toEqual([]);
    }
  });
});
