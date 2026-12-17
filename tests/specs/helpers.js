const fs = require('fs');
const path = require('path');

const PAGES = [
  { name: 'index', url: '/index.html' },
  { name: 'rules', url: '/rules.html' },
  { name: '404', url: '/404.html' },
];

const WIDTHS = [360, 390, 430, 1440];

/** Read the fixture table: | Chain | Address | */
function readDonations() {
  const md = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'donations.md'), 'utf8');
  return md
    .split('\n')
    .filter((l) => l.trim().startsWith('|'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((cells) => cells.length === 2 && cells[0] !== 'Chain' && !/^-+$/.test(cells[0]))
    .map(([chain, address]) => ({ chain, address }));
}

/** Collect console errors, page errors, failed requests and HTTP errors on a page. */
function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    // A download navigation is reported as aborted; it is not a failure.
    if (r.failure() && /ERR_ABORTED/.test(r.failure().errorText) && r.url().startsWith('blob:')) return;
    errors.push(`requestfailed: ${r.url()} ${r.failure() && r.failure().errorText}`);
  });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  return errors;
}

/** Choose three categories, sign and seal the Declaration using the mouse. */
async function sealDeclaration(page, picks = [1, 7, 14], name = 'Ada the Unbeaten') {
  for (const n of picks) await page.click(`.cat[data-cat="${n}"]`);
  await page.fill('#declName', name);
  await page.check('#human');
  await page.click('#sealBtn');
  await page.waitForSelector('#cert .wax-seal');
}

module.exports = { PAGES, WIDTHS, readDonations, watchErrors, sealDeclaration };
