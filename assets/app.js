/* The Office of the GOATcathalon: small progressive enhancements. Vanilla JS, no network requests. */
(function () {
  'use strict';
  var doc = document;
  var SITE = 'https://goatcathalon.com';
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function say(el, text) { if (!el) return; el.textContent = ''; setTimeout(function () { el.textContent = text; }, 30); }

  /* ---------- Legacy link: the Declaration of Intent has been retired ---------- */
  if (location.hash === '#declare') { location.replace('rules.html#the-goatcathalon'); return; }

  /* ---------- Fit-to-width: wordmarks shrink to fit their box, never clip ----------
     CSS sizes them with container units; this corrects for anything CSS cannot see, such as
     system text scaling, a fallback font, or a webfont arriving late. If even the smallest
     allowed size will not fit, the wordmark is left to wrap at its <wbr> instead. */
  var fitEls = $$('[data-fit]');
  function fit(el) {
    el.style.fontSize = '';
    var cs = getComputedStyle(el);
    var avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!(avail > 0)) return;
    // Measure the one-line width out of flow (Chrome breaks at <wbr> even under nowrap).
    var saved = el.getAttribute('style') || '';
    el.style.position = 'absolute'; el.style.width = 'max-content'; el.style.whiteSpace = 'nowrap';
    var r = doc.createRange(); r.selectNodeContents(el);
    var w = r.getBoundingClientRect().width;
    el.setAttribute('style', saved);
    if (w <= avail + 0.5) return;
    var base = parseFloat(cs.fontSize);
    var size = Math.floor(base * (avail / w) * 0.98 * 10) / 10;
    if (size >= base * 0.55) el.style.fontSize = size + 'px';
  }
  var fitQueued = false;
  function fitAll() {
    if (fitQueued) return; fitQueued = true;
    var run = function () { fitQueued = false; fitEls.forEach(fit); };
    if (window.requestAnimationFrame) window.requestAnimationFrame(run); else setTimeout(run, 16);
  }
  if (fitEls.length) {
    fitEls.forEach(fit);
    window.addEventListener('resize', fitAll);
    window.addEventListener('load', fitAll);
    if (doc.fonts) {
      if (doc.fonts.ready) doc.fonts.ready.then(fitAll);
      if (doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', fitAll);
    }
    if (window.ResizeObserver) {
      var lastW = new WeakMap();
      var ro = new ResizeObserver(function (entries) {
        var changed = entries.some(function (e) { var w = Math.round(e.contentRect.width); var c = lastW.get(e.target) !== w; lastW.set(e.target, w); return c; });
        if (changed) fitAll();
      });
      fitEls.forEach(function (el) { ro.observe(el.parentElement || el); });
    }
  }

  /* ---------- Folds: collapsed on phones, open on wider screens ---------- */
  var folds = $$('details.fold');
  var phone = window.matchMedia ? window.matchMedia('(max-width: 699.98px)') : null;
  function openFoldFor(target) {
    if (!target) return;
    for (var d = target.closest ? target.closest('details.fold') : null; d; d = d.parentElement && d.parentElement.closest('details.fold')) d.open = true;
    var inner = target.querySelector && target.querySelector('details.fold');
    if (inner) inner.open = true;
  }
  if (phone && folds.length) {
    var onChange = function () { if (!phone.matches) folds.forEach(function (d) { d.open = true; }); };
    if (phone.addEventListener) phone.addEventListener('change', onChange); else if (phone.addListener) phone.addListener(onChange);
  }
  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var t = doc.getElementById(id);
    if (t && phone && phone.matches) {
      var needs = (t.closest && t.closest('details.fold:not([open])')) || (t.querySelector && t.querySelector('details.fold:not([open])'));
      if (needs) { openFoldFor(t); t.scrollIntoView(); }
    }
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();

  /* ---------- Clipboard ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = doc.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      try { doc.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      doc.body.removeChild(ta);
    });
  }
  $$('button.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy') || doc.getElementById(b.getAttribute('data-target')).textContent.trim();
      var label = b.textContent;
      copyText(text).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Select and copy manually'; })
        .then(function () { setTimeout(function () { b.textContent = label; }, 1800); });
    });
  });

  /* ---------- Share the site ---------- */
  var shareMsg = $('#shareMsg');
  var shareBtn = $('#shareBtn');
  if (shareBtn) shareBtn.addEventListener('click', function () {
    var data = { title: 'The GOATcathalon', text: 'Three master-level achievements. Three S-tier sports. One crown. Who can claim the GOATcathalon?', url: SITE };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    copyText(data.text + ' ' + SITE).then(function () { say(shareMsg, 'Link copied.'); }, function () { say(shareMsg, SITE); });
  });
  var copyLink = $('#copyLink');
  if (copyLink) copyLink.addEventListener('click', function () {
    copyText(SITE).then(function () { say(shareMsg, 'Link copied: goatcathalon.com'); }, function () { say(shareMsg, SITE); });
  });

  /* Close the mobile menu after choosing a link */
  $$('.menu a').forEach(function (a) { a.addEventListener('click', function () { var d = a.closest('details'); if (d) d.open = false; }); });
})();
