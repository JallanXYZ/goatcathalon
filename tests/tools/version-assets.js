// Stamp ?v=<short content hash> onto the stylesheet and script links in every page, so that
// browsers and the Pages CDN fetch fresh copies after each change. No build step is needed
// to serve the site; run this after editing assets/styles.css or assets/app.js:
//   node tools/version-assets.js        (rewrite the HTML)
//   node tools/version-assets.js --check (exit 1 if any page is out of date; used by CI)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const ASSETS = ['assets/styles.css', 'assets/app.js'];
const PAGES = ['index.html', 'rules.html', '404.html'];

const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 10);
const want = Object.fromEntries(ASSETS.map((a) => [a, hash(a)]));

let stale = [];
for (const p of PAGES) {
  const file = path.join(ROOT, p);
  const html = fs.readFileSync(file, 'utf8');
  let out = html;
  for (const a of ASSETS) {
    const re = new RegExp(`(["'])${a.replace(/[.]/g, '\\.')}(\\?v=[^"']*)?\\1`, 'g');
    if (!re.test(html)) { stale.push(`${p}: no reference to ${a}`); continue; }
    out = out.replace(re, `$1${a}?v=${want[a]}$1`);
  }
  if (out !== html) {
    stale.push(`${p}: asset versions out of date`);
    if (!process.argv.includes('--check')) fs.writeFileSync(file, out);
  }
}
if (process.argv.includes('--check')) {
  if (stale.length) { console.error(stale.join('\n') + '\nRun: node tests/tools/version-assets.js'); process.exit(1); }
  console.log('asset versions up to date', want);
} else {
  console.log(stale.length ? 'updated: ' + stale.join('; ') : 'already up to date', want);
}
