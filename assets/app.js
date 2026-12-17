/* The Office of the GOATcathalon: interactive features. Vanilla JS, no network requests. */
(function () {
  'use strict';
  var doc = document;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SITE = 'https://goatcathalon.com';
  var ROMAN = ['I', 'II', 'III'];
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function say(el, text) { if (!el) return; el.textContent = ''; setTimeout(function () { el.textContent = text; }, 30); }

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
    copyText(data.text + ' ' + SITE).then(function () { say(shareMsg, 'Link copied. Proclaim it widely.'); }, function () { say(shareMsg, SITE); });
  });
  var copyLink = $('#copyLink');
  if (copyLink) copyLink.addEventListener('click', function () {
    copyText(SITE).then(function () { say(shareMsg, 'Link copied: goatcathalon.com'); }, function () { say(shareMsg, SITE); });
  });

  /* ---------- Pick your three ---------- */
  var cats = $$('.cat');
  var picks = [];
  var countEl = $('#count'), slots = $$('.tray .slot'), pickedEl = $('#picked');
  var declMsg = $('#declMsg'), pickMsg = $('#pickMsg');
  function catData(btn) {
    return {
      n: +btn.getAttribute('data-cat'),
      kind: btn.getAttribute('data-kind'),
      key: btn.getAttribute('data-key'),
      name: $('.t', btn).textContent.replace(/^\d+\.\s*/, '').trim(),
      what: $('.d', btn).textContent.trim()
    };
  }
  function render() {
    cats.forEach(function (b) {
      var on = picks.indexOf(b) > -1;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on && picks.length >= 3) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      var tick = $('.tick', b); if (tick) tick.textContent = on ? ROMAN[picks.indexOf(b)] : '';
    });
    slots.forEach(function (s, i) { s.classList.toggle('full', i < picks.length); });
    var tray = $('#tray'); if (tray && picks.length) tray.classList.add('active');
    if (countEl) countEl.textContent = picks.length + ' of 3';
    if (pickedEl) {
      $$('li', pickedEl).forEach(function (li, i) {
        var p = picks[i];
        li.classList.toggle('full', !!p);
        li.lastElementChild.textContent = p ? catData(p).name : 'Not yet chosen';
      });
    }
    renderRemarks();
  }
  cats.forEach(function (b) {
    b.addEventListener('click', function () {
      var i = picks.indexOf(b);
      if (i > -1) { picks.splice(i, 1); }
      else if (picks.length >= 3) { say(pickMsg, 'Three is the number. Remove one first.'); return; }
      else { picks.push(b); }
      render();
      say(pickMsg, picks.length === 3 ? 'Three chosen. The Declaration awaits.' : picks.length + ' of 3 chosen.');
    });
  });

  /* ---------- The Clerk's remarks: the real rules, applied ---------- */
  function remarksFor(list) {
    var keys = list.map(function (d) { return d.key; });
    var has = function (k) { return keys.indexOf(k) > -1; };
    var out = [];
    if (list.some(function (d) { return d.kind === 'team'; })) out.push('Team titles count only if you take the field, or play, in the final or deciding match.');
    if (has('afl') || has('rugbyl')) out.push('A premiership counts only if you play in the Grand Final.');
    if (has('baseball')) out.push('Pitchers qualify only if they pitch in the deciding game of the World Series.');
    if (has('summer') && has('winter')) out.push('Permitted: one Summer gold and one Winter gold count as two separate category wins.');
    else if (has('summer') || has('winter')) out.push('Several golds within the same Games season count only once.');
    if (has('tennis')) out.push('Tennis means a Grand Slam singles title. Doubles and mixed doubles do not count; an Olympic tennis gold counts for the Olympic category.');
    if (has('cycling')) out.push('The Tour de France general classification only. A stage win does not count.');
    if (has('cricket')) out.push('The ICC ODI Cricket World Cup only. The T20 World Cup does not count.');
    if (has('combat')) out.push('Boxing titles must be undisputed.');
    out.push('Only human athletes may claim.');
    return out;
  }
  function verdict(list) {
    var team = list.filter(function (d) { return d.kind === 'team'; }).length;
    var keys = list.map(function (d) { return d.key; });
    if (keys.indexOf('summer') > -1 && keys.indexOf('winter') > -1) return 'Two Games seasons and a third realm. Bold. The Office approves.';
    if (team === 3) return 'Three teams, three finals, and not one injury. Ambitious.';
    if (team === 0) return 'All on your own. Formidable, if lonely.';
    return 'Improbable, but not prohibited.';
  }
  var remarksBox = $('#remarks'), remarkList = $('#remarkList');
  function renderRemarks() {
    if (!remarksBox) return;
    if (!picks.length) { remarksBox.hidden = true; return; }
    remarksBox.hidden = false;
    remarkList.textContent = '';
    remarksFor(picks.map(catData)).forEach(function (r) { var li = doc.createElement('li'); li.textContent = r; remarkList.appendChild(li); });
  }

  /* ---------- Declaration ---------- */
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dateLine() { var d = new Date(); return 'Declared this ' + ordinal(d.getDate()) + ' day of ' + MONTHS[d.getMonth()] + ', ' + d.getFullYear(); }
  function cleanName(v) { v = (v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); return v || 'An Aspiring Human'; }

  var current = null;
  var form = $('#declForm'), cert = $('#cert'), actions = $('#certActions'), certMsg = $('#certMsg');
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function waxSVG() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    svg.innerHTML = '<path fill="url(#wx)" d="M60 3c7 0 9 5 15 6s11-2 15 3 1 10 5 15 9 5 10 11-4 9-3 15 6 9 3 15-9 5-11 10 1 11-4 15-10 0-15 4-7 9-15 9-9-5-15-6-11 2-15-3-1-10-5-15-9-5-10-11 4-9 3-15-6-9-3-15 9-5 11-10-1-11 4-15 10 0 15-4 8-9 15-9z"/>' +
      '<circle cx="60" cy="60" r="40" fill="none" stroke="#5e100d" stroke-width="3" opacity=".6"/><circle cx="60" cy="60" r="35" fill="none" stroke="#d76a5f" stroke-width="1" opacity=".55"/>' +
      '<use href="#goat" x="31" y="29" width="60" height="60" fill="#3d0907" opacity=".9"/><use href="#goat" x="29.5" y="27.5" width="60" height="60" fill="#f2a197" opacity=".8"/>';
    return svg;
  }
  function buildCert(d) {
    cert.className = 'paper cert';
    cert.textContent = '';
    cert.appendChild(el('p', 'k', 'The Office of the GOATcathalon'));
    cert.appendChild(el('h3', null, 'Declaration of Intent'));
    cert.appendChild(el('p', 'be', 'Be it known that'));
    cert.appendChild(el('p', 'who', d.name));
    cert.appendChild(el('p', 'decl', 'a human athlete, hereby declares the intention to claim the Triple Crown by winning the pinnacle event in these three realms:'));
    var ol = el('ol');
    d.picks.forEach(function (p, i) {
      var li = el('li'); li.appendChild(el('span', 'rn', ROMAN[i] + '.'));
      var t = el('span'); t.appendChild(el('b', null, p.name)); t.appendChild(el('span', 'a', p.what)); li.appendChild(t); ol.appendChild(li);
    });
    cert.appendChild(ol);
    cert.appendChild(el('p', 'date', d.date + '. The Office rates the odds: ' + d.verdict));
    var sig = el('p', 'sig'); sig.appendChild(el('i', null, 'The Registrar')); sig.appendChild(doc.createTextNode('For the Office')); cert.appendChild(sig);
    var seal = el('div', 'wax-seal'); seal.appendChild(waxSVG()); cert.appendChild(seal);
    if (!reduce) {
      cert.classList.add('fresh');
      seal.classList.add('stamping');
    }
  }
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (picks.length < 3) {
      say(declMsg, picks.length ? 'Choose ' + (3 - picks.length) + ' more ' + (3 - picks.length === 1 ? 'realm' : 'realms') + ' first.' : 'Choose your three realms from the twenty categories first.');
      return;
    }
    if (!$('#human').checked) { say(declMsg, 'The Office accepts declarations from humans only. Please affirm.'); $('#human').focus(); return; }
    current = { name: cleanName($('#declName').value), picks: picks.map(catData), date: dateLine() };
    current.verdict = verdict(current.picks);
    buildCert(current);
    actions.hidden = false;
    say(declMsg, 'Sealed. Your Declaration of Intent has been entered, informally, into the annals.');
    if (!reduce && cert.scrollIntoView && window.innerWidth < 900) cert.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  var toDeclare = $('#toDeclare');
  if (toDeclare) toDeclare.addEventListener('click', function () { setTimeout(function () { var n = $('#declName'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 500); });

  function declText(d) {
    return 'DECLARATION OF INTENT\nThe Office of the GOATcathalon\n\nBe it known that ' + d.name + ', a human athlete, hereby declares the intention to claim the Triple Crown by winning:\n' +
      d.picks.map(function (p, i) { return ROMAN[i] + '. ' + p.name + ': ' + p.what; }).join('\n') +
      '\n\n' + d.date + '.\nThe Office rates the odds: ' + d.verdict + '\n\nTria Regna, Una Corona. ' + SITE;
  }

  /* ---------- Canvas certificate (1080 x 1350) ---------- */
  var GOAT = [
    'M30 6l3.5 7 5-6 4 8 4-8 5 6 3.5-7-2.5 13H32.5z', 'M41 30C35 20 25 15 13 17C22 19 30 25 34 34Z', 'M59 30C65 20 75 15 87 17C78 19 70 25 66 34Z',
    'M37 38L19 35L33 46Z', 'M63 38L81 35L67 46Z', 'M35 33H65L60 64L50 78L40 64Z', 'M45 76L50 96L55 76Z'
  ];
  function wrap(ctx, text, x, y, maxW, lh, align) {
    var words = text.split(' '), line = '', lines = [];
    words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    ctx.textAlign = align || 'center';
    lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); });
    return y + lines.length * lh;
  }
  function fit(ctx, text, maxW, size, weight, family) {
    do { ctx.font = weight + ' ' + size + 'px ' + family; size -= 2; } while (ctx.measureText(text).width > maxW && size > 20);
  }
  function drawCert(d) {
    var W = 1080, H = 1350, c = doc.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var CZ = '"Cinzel", Georgia, serif', BV = '"Libre Baskerville", Georgia, serif';
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f8f1e0'); g.addColorStop(1, '#eadcb9'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var v = x.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 900); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(140,100,30,.22)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#9c7424'; x.lineWidth = 3; x.strokeRect(36, 36, W - 72, H - 72);
    x.lineWidth = 1.5; x.strokeRect(50, 50, W - 100, H - 100);
    x.strokeStyle = 'rgba(156,116,36,.55)'; x.strokeRect(58, 58, W - 116, H - 116);
    // corner flourishes
    x.fillStyle = '#9c7424';
    [[58, 58], [W - 58, 58], [58, H - 58], [W - 58, H - 58]].forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], 9, 0, Math.PI * 2); x.fill(); });
    // small gold seal top
    x.save(); x.translate(W / 2 - 32, 78); x.scale(.64, .64); x.fillStyle = '#9c7424'; GOAT.forEach(function (p) { x.fill(new Path2D(p)); }); x.restore();
    x.fillStyle = '#7a5a12'; x.font = '700 26px ' + CZ; x.textAlign = 'center';
    if ('letterSpacing' in x) x.letterSpacing = '8px';
    x.fillText('THE OFFICE OF THE GOATCATHALON', W / 2, 186);
    if ('letterSpacing' in x) x.letterSpacing = '2px';
    x.fillStyle = '#1d1812'; fit(x, 'Declaration of Intent', 900, 76, '700', CZ); x.fillText('Declaration of Intent', W / 2, 268);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.strokeStyle = '#9c7424'; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2 - 160, 298); x.lineTo(W / 2 + 160, 298); x.stroke();
    x.fillStyle = '#4a3d27'; x.font = 'italic 32px ' + BV; x.textAlign = 'center'; x.fillText('Be it known that', W / 2, 354);
    x.fillStyle = '#8c1d18'; fit(x, d.name, 860, 64, '700', CZ); x.fillText(d.name, W / 2, 428);
    x.strokeStyle = 'rgba(74,61,39,.45)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(170, 452); x.lineTo(W - 170, 452); x.stroke();
    x.fillStyle = '#4a3d27'; x.font = '28px ' + BV;
    var y = wrap(x, 'a human athlete, hereby declares the intention to claim the Triple Crown by winning the pinnacle event in these three realms:', W / 2, 504, 820, 40);
    y += 6;
    d.picks.forEach(function (p, i) {
      x.textAlign = 'left'; x.fillStyle = '#8c1d18'; x.font = '700 36px ' + CZ; x.fillText(ROMAN[i] + '.', 140, y + 34);
      x.fillStyle = '#1d1812'; fit(x, p.name, 700, 36, '700', CZ); x.fillText(p.name, 222, y + 34);
      x.fillStyle = '#4a3d27'; x.font = '22px ' + BV;
      y = wrap(x, p.what, 222, y + 68, 700, 29, 'left') + 8;
      x.strokeStyle = 'rgba(74,61,39,.35)'; x.lineWidth = 1.5; x.setLineDash([3, 6]); x.beginPath(); x.moveTo(140, y); x.lineTo(W - 140, y); x.stroke(); x.setLineDash([]);
      y += 12;
    });
    x.fillStyle = '#4a3d27'; x.font = 'italic 24px ' + BV;
    y = wrap(x, d.date + '.', 140, y + 28, 620, 30, 'left');
    wrap(x, 'The Office rates the odds: ' + d.verdict, 140, y, 620, 30, 'left');
    // signature
    x.textAlign = 'left'; x.fillStyle = '#1d1812'; x.font = 'italic 34px ' + BV; x.fillText('The Registrar', 120, 1240);
    x.strokeStyle = 'rgba(74,61,39,.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(120, 1254); x.lineTo(470, 1254); x.stroke();
    x.fillStyle = '#4a3d27'; x.font = '600 17px system-ui, sans-serif'; if ('letterSpacing' in x) x.letterSpacing = '4px'; x.fillText('FOR THE OFFICE · GOATCATHALON.COM', 120, 1279); if ('letterSpacing' in x) x.letterSpacing = '0px';
    // wax seal
    var cx = W - 200, cy = 1172, R = 96;
    x.save(); x.shadowColor = 'rgba(60,10,8,.45)'; x.shadowBlur = 18; x.shadowOffsetY = 8;
    x.beginPath(); for (var i = 0; i <= 48; i++) { var a = i / 48 * Math.PI * 2, rr = R + (i % 2 ? 6 : -2) + Math.sin(i * 1.7) * 3; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    var wg = x.createRadialGradient(cx - 30, cy - 35, 10, cx, cy, R + 10); wg.addColorStop(0, '#c9443a'); wg.addColorStop(.6, '#8c1d18'); wg.addColorStop(1, '#5e100d');
    x.fillStyle = wg; x.fill(); x.restore();
    x.strokeStyle = 'rgba(94,16,13,.7)'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, R - 26, 0, Math.PI * 2); x.stroke();
    x.save(); x.translate(cx - 47, cy - 51); x.scale(.94, .94); x.fillStyle = 'rgba(61,9,7,.92)'; GOAT.forEach(function (p) { x.fill(new Path2D(p)); });
    x.translate(-1.5, -1.5); x.fillStyle = 'rgba(242,161,151,.78)'; GOAT.forEach(function (p) { x.fill(new Path2D(p)); }); x.restore();
    x.fillStyle = 'rgba(255,215,200,.75)'; x.font = '700 15px ' + CZ; x.textAlign = 'center';
    var label = 'TRIA REGNA · UNA CORONA · ';
    x.save(); x.translate(cx, cy); var step = (Math.PI * 2) / label.length;
    for (var k = 0; k < label.length; k++) { x.save(); x.rotate(k * step); x.fillText(label[k], 0, -(R - 8)); x.restore(); }
    x.restore();
    return c;
  }
  function withFonts(fn) {
    var p = doc.fonts && doc.fonts.load ? Promise.all([doc.fonts.load('700 40px "Cinzel"'), doc.fonts.load('30px "Libre Baskerville"'), doc.fonts.load('italic 30px "Libre Baskerville"')]) : Promise.resolve();
    return p.catch(function () {}).then(fn);
  }
  function certBlob(cb) {
    withFonts(function () { var c = drawCert(current); if (c.toBlob) c.toBlob(cb, 'image/png'); else cb(null, c); });
  }
  var dl = $('#dlBtn');
  if (dl) dl.addEventListener('click', function () {
    if (!current) return;
    certBlob(function (blob) {
      if (!blob) { say(certMsg, 'Your browser could not draw the image. Try "Copy as text".'); return; }
      var url = URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = url; a.download = 'goatcathalon-declaration.png'; doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      say(certMsg, 'Downloaded. Frame it, or post it.');
    });
  });
  var shareDecl = $('#shareDecl');
  if (shareDecl) shareDecl.addEventListener('click', function () {
    if (!current) return;
    var text = 'I have declared my intent to claim the Triple Crown: ' + current.picks.map(function (p) { return p.name; }).join(', ') + '. Who can claim the GOATcathalon?';
    certBlob(function (blob) {
      var file = null;
      try { if (blob && window.File) file = new File([blob], 'goatcathalon-declaration.png', { type: 'image/png' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Declaration of Intent', text: text + ' ' + SITE }).catch(function () {}); return; }
      if (navigator.share) { navigator.share({ title: 'Declaration of Intent', text: text, url: SITE }).catch(function () {}); return; }
      copyText(text + ' ' + SITE).then(function () { say(certMsg, 'Sharing is not available here, so the proclamation was copied. Paste it anywhere.'); }, function () { say(certMsg, 'Sharing is not available in this browser.'); });
    });
  });
  var copyDecl = $('#copyDecl');
  if (copyDecl) copyDecl.addEventListener('click', function () {
    if (!current) return;
    copyText(declText(current)).then(function () { say(certMsg, 'Declaration copied as text.'); }, function () { say(certMsg, 'Copy failed. Select the declaration and copy it manually.'); });
  });

  /* ---------- Easter egg: the GOAT ---------- */
  var goatBusy = false;
  function summonGoat() {
    if (goatBusy) return; goatBusy = true;
    var ns = 'http://www.w3.org/2000/svg';
    var g = doc.createElementNS(ns, 'svg'); g.setAttribute('viewBox', '0 0 120 90'); g.setAttribute('class', 'goat-run'); g.setAttribute('aria-hidden', 'true');
    g.innerHTML = '<g fill="#efe7d3" stroke="#1d1812" stroke-width="2"><path d="M22 40c0-10 12-16 30-16h22c10 0 16 6 16 14s-6 14-16 14H40c-10 0-18-4-18-12z"/>' +
      '<path d="M86 34l10-14c3-4 8-4 11 0 2 3 1 7-2 9l-6 4 4 10-8 2z"/><path d="M98 21c-2-8-8-13-15-12 5 2 8 6 9 12z" fill="#d4aa4a"/><path d="M100 30l2 12-4-1z" fill="#1d1812"/><circle cx="101" cy="24" r="1.6" fill="#1d1812"/>' +
      '<path d="M20 38l-8-6 4 10z"/></g><g class="legs" stroke="#1d1812" stroke-width="5" stroke-linecap="round"><path d="M34 52v22M46 52v22M70 52v22M80 52v22"/></g>' +
      '<path d="M60 4l3 6 5-5 3 7 3-7 5 5 3-6-2 11H62z" fill="#d4aa4a" stroke="#7a5a12"/>';
    doc.body.appendChild(g);
    var t = doc.createElement('p'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = '“Meeeh.” The Office recognises one (1) GOAT.';
    doc.body.appendChild(t);
    if (reduce) { g.style.left = '50%'; g.style.transform = 'translateX(-50%)'; }
    else g.classList.add('go');
    setTimeout(function () { g.remove(); t.remove(); goatBusy = false; }, reduce ? 2600 : 3700);
  }
  var seal = $('#seal'), taps = 0, tapTimer;
  if (seal) seal.addEventListener('click', function () {
    taps++; clearTimeout(tapTimer); tapTimer = setTimeout(function () { taps = 0; }, 1200);
    if (taps >= 3) { taps = 0; summonGoat(); }
  });
  var KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'], kpos = 0;
  doc.addEventListener('keydown', function (e) {
    var k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    kpos = (k === KONAMI[kpos]) ? kpos + 1 : (k === KONAMI[0] ? 1 : 0);
    if (kpos === KONAMI.length) { kpos = 0; summonGoat(); }
  });

  /* Close the mobile menu after choosing a link */
  $$('.menu a').forEach(function (a) { a.addEventListener('click', function () { var d = a.closest('details'); if (d) d.open = false; }); });

  render();
  window.GOAT = { summon: summonGoat };
})();
