// Site checks for goatcathalon.com (static). Run: npx playwright test --project=checks
const { test, expect } = require('@playwright/test');
const axeModule = require('@axe-core/playwright');
const { PAGES, WIDTHS, readDonations, watchErrors } = require('./helpers');

const AxeBuilder = axeModule.default || axeModule.AxeBuilder;
const SITE_HOST = 'goatcathalon.com';

/* 1. No horizontal overflow ------------------------------------------------ */
test.describe('1. no horizontal overflow', () => {
  for (const pg of PAGES) {
    for (const w of WIDTHS) {
      test(`${pg.name} @ ${w}px`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(pg.url, { waitUntil: 'networkidle' });
        const { sw, vw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));
        expect(sw, `scrollWidth ${sw} > viewport ${vw}`).toBeLessThanOrEqual(vw);
        // No single element pokes past the right edge either (overflow-x:clip would hide it).
        const offenders = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          return [...document.querySelectorAll('body *')]
            .filter((el) => {
              if (el.closest('svg[width="0"]') || el.classList.contains('vh') || el.classList.contains('skip')) return false;
              const cs = getComputedStyle(el);
              if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.right > vw + 1 || r.left < -1);
            })
            .slice(0, 5)
            .map((el) => `${el.tagName.toLowerCase()}.${el.className && el.className.baseVal === undefined ? el.className : ''}`);
        });
        expect(offenders, `elements beyond the viewport: ${offenders.join(', ')}`).toEqual([]);
      });
    }
  }

  test('index @ 360px with every fold and the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/index.html', { waitUntil: 'networkidle' });
    for (const sum of await page.locator('details.fold > summary').all()) await sum.click();
    await page.click('.menu summary');
    const { sw, vw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));
    expect(sw).toBeLessThanOrEqual(vw);
  });
});

/* 2. No console errors or failed requests ---------------------------------- */
test.describe('2. clean loads', () => {
  for (const pg of PAGES) {
    for (const w of [390, 1440]) {
      test(`${pg.name} @ ${w}px loads cleanly`, async ({ page }) => {
        const errors = watchErrors(page);
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(pg.url, { waitUntil: 'networkidle' });
        await page.mouse.wheel(0, 20000); // trigger lazy images
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(300);
        expect(errors).toEqual([]);
      });
    }
  }

  test('index: interacting raises no errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html', { waitUntil: 'networkidle' });
    for (const sum of await page.locator('details.fold > summary').all()) { await sum.click(); await sum.click(); }
    await page.click('#copyLink');
    await expect(page.locator('#shareMsg')).toHaveText(/Link copied/);
    await page.click('button.copy >> nth=0');
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test('a missing URL is answered by the 404 page', async ({ page }) => {
    const res = await page.goto('/no-such-page-' + Date.now());
    expect(res.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
  });
});

/* 3. Internal links and anchors resolve ------------------------------------ */
test.describe('3. links and anchors', () => {
  for (const pg of PAGES) {
    test(`${pg.name}: every internal link, asset and anchor resolves`, async ({ page, request, baseURL }) => {
      await page.goto(pg.url, { waitUntil: 'networkidle' });
      const refs = await page.evaluate((host) => {
        const out = [];
        document.querySelectorAll('a[href]').forEach((a) => out.push(a.href));
        document.querySelectorAll('img[src],script[src]').forEach((e) => out.push(e.src));
        document.querySelectorAll('link[href]').forEach((l) => out.push(l.href));
        document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"],meta[property="og:url"]').forEach((m) => out.push(m.content));
        document.querySelectorAll('use[href]').forEach((u) => out.push(new URL(u.getAttribute('href'), location.href).href));
        return out;
      }, SITE_HOST);
      // ids must be unique
      const dupes = await page.evaluate(() => {
        const seen = {}, d = [];
        document.querySelectorAll('[id]').forEach((e) => { if (seen[e.id]) d.push(e.id); seen[e.id] = 1; });
        return d;
      });
      expect(dupes, 'duplicate ids').toEqual([]);

      const base = new URL(baseURL);
      const internal = [...new Set(refs)]
        .map((u) => {
          const url = new URL(u);
          if (url.hostname === SITE_HOST || url.hostname === 'www.' + SITE_HOST) { url.protocol = base.protocol; url.host = base.host; }
          return url;
        })
        .filter((u) => u.host === base.host);
      expect(internal.length).toBeGreaterThan(3);

      const anchorCache = {};
      for (const url of internal) {
        const file = url.origin + url.pathname;
        const res = await request.get(file);
        expect(res.status(), `${file} (from ${pg.name})`).toBe(200);
        if (url.hash && url.hash.length > 1) {
          const id = decodeURIComponent(url.hash.slice(1));
          if (!anchorCache[file]) {
            const p2 = await page.context().newPage();
            await p2.goto(file);
            anchorCache[file] = await p2.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id));
            await p2.close();
          }
          expect(anchorCache[file], `#${id} on ${url.pathname} (linked from ${pg.name})`).toContain(id);
        }
      }
    });
  }

  test('legacy URLs keep working: rules anchors and #donate', async ({ page }) => {
    await page.goto('/rules.html');
    for (const id of ['the-goatcathalon', 'individual', 'triple-crown', 'team', 'participation', 'provisions', 'claims', 'petitions', 'under-review']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    await page.goto('/#donate');
    await expect(page.locator('#donate h2')).toHaveText('Support the Office');
    for (const id of ['concept', 'achievements', 'hall', 'masters', 'office', 'claim', 'donate']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    // The retired Declaration of Intent: old #declare links land harmlessly on the Rules.
    await page.goto('/index.html#declare');
    await expect(page).toHaveURL(/rules\.html#the-goatcathalon$/);
  });
});

/* 4. Donation addresses match the fixture exactly -------------------------- */
test.describe('4. donation addresses', () => {
  const rows = readDonations();

  test('fixture holds exactly three rows', () => {
    expect(rows.map((r) => r.chain)).toEqual(['Bitcoin (native SegWit)', 'Ethereum / EVM', 'Solana']);
  });

  test('page addresses, chain labels, QR codes and copy buttons match the fixture byte for byte', async ({ page }) => {
    await page.goto('/index.html');
    const onPage = await page.$$eval('#donate code.addr', (els) => els.map((e) => ({ chain: e.dataset.chain, address: e.textContent })));
    expect(onPage).toEqual(rows);
    for (const { address } of rows) {
      const card = page.locator('.donate-card', { has: page.locator('code.addr', { hasText: address }) });
      await expect(card).toHaveCount(1);
      await expect(card.locator('button.copy')).toHaveAttribute('data-copy', address);
      await expect(card.locator('img.qr')).toHaveAttribute('src', /^assets\/qr\/donate-(btc|eth|sol)\.svg$/);
    }
    await expect(page.locator('#donate')).toContainText('send only on EVM networks');
    await expect(page.locator('#donate')).toContainText('Donations are voluntary gifts to a parody sporting body and are non-refundable; nothing is purchased.');
  });

  test('copy buttons put the exact address on the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/index.html');
    for (const { address } of rows) {
      await page.click(`button.copy[data-copy="${address}"]`);
      await expect(page.locator(`button.copy[data-copy="${address}"]`)).toHaveText('Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
    }
  });
});

/* 5. Keyboard ---------------------------------------------------------------- */
async function tabThrough(page) {
  const expected = await page.evaluate(() => {
    const sel = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
    let i = 0;
    const out = [];
    document.querySelectorAll(sel).forEach((el) => {
      if (el.disabled || el.closest('[hidden]')) return;
      if (el.getAttribute('tabindex') === '-1') return;
      const det = el.closest('details');
      if (det && !det.open && el.tagName !== 'SUMMARY') return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || el.getClientRects().length === 0) return;
      el.setAttribute('data-kb', String(i));
      out.push({ i, label: (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 40) });
      i++;
    });
    return out;
  });
  const reached = new Set();
  const noFocusStyle = [];
  for (let n = 0; n < expected.length + 15; n++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
      const ring = cs.boxShadow && cs.boxShadow !== 'none';
      return { kb: el.getAttribute('data-kb'), visible: outline || ring, label: (el.getAttribute('aria-label') || el.textContent || el.id).trim().slice(0, 40) };
    });
    if (!info) continue;
    if (info.kb !== null) {
      if (reached.has(info.kb)) break; // wrapped around
      reached.add(info.kb);
    }
    if (!info.visible) noFocusStyle.push(info.label);
  }
  const missed = expected.filter((e) => !reached.has(String(e.i))).map((e) => e.label);
  return { expected, missed, noFocusStyle };
}

test.describe('5. keyboard', () => {
  for (const pg of PAGES) {
    for (const w of [390, 1440]) {
      test(`${pg.name} @ ${w}px: Tab reaches every interactive element with a visible focus style`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(pg.url, { waitUntil: 'networkidle' });
        const { expected, missed, noFocusStyle } = await tabThrough(page);
        expect(expected.length).toBeGreaterThan(3);
        expect(missed, 'not reachable by Tab').toEqual([]);
        expect(noFocusStyle, 'focused without a visible focus style').toEqual([]);
      });
    }
  }

  test('index @ 390px with the folds open: Tab reaches everything inside them too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.querySelectorAll('details.fold').forEach((d) => { d.open = true; }));
    const { expected, missed, noFocusStyle } = await tabThrough(page);
    expect(expected.length).toBeGreaterThan(15);
    expect(missed).toEqual([]);
    expect(noFocusStyle).toEqual([]);
  });

  test('the mobile menu opens and closes by keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html');
    await page.locator('.menu summary').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.menu')).toHaveAttribute('open', '');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#achievements$/);
  });

});

/* 6. Reduced motion ------------------------------------------------------- */
async function motionReport(page) {
  return page.evaluate(() => {
    const bad = [];
    document.getAnimations().forEach((a) => {
      const d = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming().duration : 0;
      if (a.playState === 'running' && (typeof d !== 'number' || d > 10)) bad.push(`running animation ${a.animationName || a.transitionProperty || a.id} (${d}ms)`);
    });
    document.querySelectorAll('*').forEach((el) => {
      [null, '::before', '::after'].forEach((pseudo) => {
        const cs = getComputedStyle(el, pseudo);
        const tag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (pseudo || '');
        if (cs.animationName && cs.animationName !== 'none') {
          const ds = cs.animationDuration.split(',').map(parseFloat);
          if (ds.some((d) => d > 0.01)) bad.push(`${tag} animation ${cs.animationName} ${cs.animationDuration}`);
        }
        const ts = cs.transitionDuration.split(',').map(parseFloat);
        if (ts.some((d) => d > 0.01)) bad.push(`${tag} transition ${cs.transitionDuration}`);
      });
    });
    return bad.slice(0, 10);
  });
}

test.describe('6. reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  for (const pg of PAGES) {
    test(`${pg.name}: nothing moves`, async ({ page }) => {
      await page.goto(pg.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      expect(await motionReport(page)).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).not.toBe('smooth');
    });
  }

});

/* 7. Content guards ----------------------------------------------------------- */
const norm = (s) => s.replace(/\s+/g, ' ').trim();

test.describe('7. content guards', () => {
  test('index: twenty categories, 11 individual + 9 team, numbered 1 to 20', async ({ page }) => {
    await page.goto('/index.html');
    const cats = page.locator('[data-cat]');
    await expect(cats).toHaveCount(20);
    await expect(page.locator('[data-cat][data-kind="individual"]')).toHaveCount(11);
    await expect(page.locator('[data-cat][data-kind="team"]')).toHaveCount(9);
    const nums = await cats.evaluateAll((els) => els.map((e) => Number(e.dataset.cat)));
    expect(nums).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const ind = await page.locator('[data-kind="individual"]').evaluateAll((els) => els.map((e) => Number(e.dataset.cat)));
    expect(ind).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  test('index categories match the Rules tables word for word', async ({ page }) => {
    await page.goto('/rules.html');
    const rules = await page.$$eval('.decree table tbody tr', (rows) => rows.map((r) => [...r.cells].map((c) => c.textContent)));
    await page.goto('/index.html');
    const idx = await page.$$eval('[data-cat]', (els) => els.map((e) => [e.dataset.cat, e.querySelector('.t').textContent.replace(/^\d+\.\s*/, ''), e.querySelector('.d').textContent]));
    expect(idx.map((r) => r.map(norm))).toEqual(rules.map((r) => r.map(norm)));
    expect(rules).toHaveLength(20);
  });

  test('the retired Declaration of Intent, picker and easter egg are gone', async ({ page, request }) => {
    for (const url of ['/index.html', '/rules.html', '/404.html']) {
      await page.goto(url);
      const html = await page.content();
      for (const bad of [/Declaration of Intent/i, /Declare your three/i, /#declare/, /id="declare"/, /Konami/i, /goat-run/, /rates the odds/i]) expect(html, `${url} ${bad}`).not.toMatch(bad);
      await expect(page.locator('button.cat, #tray, #declForm, #cert')).toHaveCount(0);
    }
    const js = await (await request.get('/assets/app.js')).text();
    for (const bad of [/canvas/i, /KONAMI/, /summonGoat/, /picks/]) expect(js, String(bad)).not.toMatch(bad);
  });

  test('required wording is present', async ({ page }) => {
    await page.goto('/index.html');
    const idx = norm(await page.locator('body').textContent());
    for (const s of ['Petitions process opens soon', 'Claims process opens soon', 'Official film coming soon', 'Support the Office', 'None on record. Yet.', 'Only human athletes may claim.', 'the Triple Crown']) {
      expect(idx, s).toContain(s);
    }
    await page.goto('/rules.html');
    const rules = norm(await page.locator('body').textContent());
    for (const s of [
      'Petitions process opens soon',
      'Claims process opens soon',
      'took the field, or played, in the final or deciding match',
      'One Summer Olympic gold and one Winter Olympic gold therefore count as two separate category wins',
      'Multiple golds within the same Games season count only once',
      'No robot, AI, machine, android or other automated competitor can claim the GOATcathalon, and no machine-assisted entry will be accepted.',
      'The Office notes, with a wink, that this Triple Crown is unrelated to the Triple Crowns of horse racing and baseball, and to the Hawaiian Triple Crown of Surfing, whose holders are welcome to try for this one.',
      'MotoGP',
      '24 Hours of Le Mans',
    ]) {
      expect(rules, s).toContain(s);
    }
    await expect(page.locator('#under-review')).toContainText('Under review by the Office');
    await page.goto('/index.html');
    await expect(page.locator('.under li')).toHaveCount(2);
    for (const li of await page.locator('.under li').all()) await expect(li).toContainText('Under review by the Office');
  });

  for (const pg of PAGES) {
    test(`${pg.name}: no forbidden words`, async ({ page }) => {
      await page.goto(pg.url);
      const html = await page.content();
      for (const bad of [/gold coast/i, /australia/i, /queensland/i, /\bTBD\b/i, /\bTODO\b/i, /lorem/i]) {
        expect(html, String(bad)).not.toMatch(bad);
      }
      if (pg.name !== '404') {
        await expect(page.locator('footer')).toContainText('No athlete, league or event endorses or is affiliated with the Office.');
      }
    });
  }

  test('static files carry no forbidden words either', async ({ request }) => {
    for (const f of ['/assets/app.js', '/assets/styles.css', '/robots.txt', '/CNAME']) {
      const body = await (await request.get(f)).text();
      for (const bad of [/gold coast/i, /australia/i, /queensland/i, /\bTBD\b/, /\bTODO\b/, /lorem/i]) expect(body, `${f} ${bad}`).not.toMatch(bad);
    }
    expect((await (await request.get('/CNAME')).text()).trim()).toBe('goatcathalon.com');
    expect((await request.get('/.nojekyll')).status()).toBe(200);
  });

  test('stylesheet and script links carry the current content hash', async () => {
    const { execFileSync } = require('child_process');
    const path = require('path');
    expect(() => execFileSync('node', [path.join(__dirname, '..', 'tools', 'version-assets.js'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });
});

/* 8. Accessibility (axe) ---------------------------------------------------- */
test.describe('8. axe: no serious or critical violations', () => {
  const run = async (page) => {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  };
  for (const pg of PAGES) {
    for (const w of [390, 1440]) {
      test(`${pg.name} @ ${w}px`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(pg.url, { waitUntil: 'networkidle' });
        expect(await run(page)).toEqual([]);
      });
    }
  }
  test('index @ 390px with every fold open', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.querySelectorAll('details.fold').forEach((d) => { d.open = true; }));
    expect(await run(page)).toEqual([]);
  });
});
