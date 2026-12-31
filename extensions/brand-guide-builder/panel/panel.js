/* Brand Guide Builder panel. Talks to host/host.jsx through evalScript. */
(function () {
  'use strict';

  var cep = window.__adobe_cep__;
  var STORE = 'bgb.settings.v1';

  var PAGES = [
    ['cover', 'Cover'], ['contents', 'Contents'], ['about', 'About the Brand'],
    ['logo', 'Primary Logo'], ['variations', 'Logo Variations'], ['mark', 'Logo Mark'],
    ['clear', 'Clear Space'], ['misuse', 'Logo Misuse'],
    ['palette', 'Color Palette'], ['tints', 'Color Tints'], ['backgrounds', 'Backgrounds'], ['typeH', 'Headline Type'],
    ['typeB', 'Body Type'], ['hierarchy', 'Type Hierarchy'], ['closing', 'Closing Page']
  ];
  var PREFERRED = ['Regular', 'Book', 'Roman', 'Normal', 'Medium'];

  var DEFAULTS = {
    name: '', tagline: '', email: '', logoPath: '', logoRevPath: '',
    colors: [
      { name: 'Primary', hex: '#1F3A5F' }, { name: 'Accent', hex: '#E4572E' },
      { name: 'Sand', hex: '#F3E9DC' }, { name: 'Charcoal', hex: '#2B2B2B' }
    ],
    hPs: '', bPs: '', sizeIdx: 0, modeIdx: 0, clearPct: 25,
    minSize: '120 px wide on screen, 1 in wide in print', sections: {}
  };

  var state = load();
  var families = [];      // [{ name, styles: [{ style, ps }] }]
  var famIndex = {};      // lowercase name -> family

  function $(s, root) { return (root || document).querySelector(s); }

  function host(code) {
    return new Promise(function (resolve) {
      if (!cep) { resolve(''); return; }
      cep.evalScript(code, function (r) { resolve(r); });
    });
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || 'null');
      return Object.assign({}, DEFAULTS, s || {});
    } catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { }
  }

  function status(msg, kind) {
    var el = $('#status');
    el.textContent = msg || '';
    el.className = kind || '';
  }

  // ---------------------------------------------------------------- text fields
  ['name', 'tagline', 'minSize', 'email'].forEach(function (id) {
    var el = $('#' + id);
    el.value = state[id] || '';
    el.addEventListener('input', function () { state[id] = el.value; save(); });
  });
  ['sizeIdx', 'modeIdx'].forEach(function (id) {
    var el = $('#' + id);
    el.value = String(state[id] || 0);
    el.addEventListener('change', function () { state[id] = parseInt(el.value, 10); save(); });
  });
  $('#clearPct').value = state.clearPct;
  $('#clearPct').addEventListener('input', function (e) { state.clearPct = e.target.value; save(); });

  // ---------------------------------------------------------------- logos
  function fileUrl(p) { return 'file://' + encodeURI(p).replace(/#/g, '%23'); }
  function baseName(p) { return p.split(/[\\/]/).pop(); }
  function isRaster(p) { return /\.(png|jpe?g|gif|webp|tiff?)$/i.test(p); }

  var TAGS = {
    shape: [['wide', 'Wide'], ['square', 'Square'], ['tall', 'Tall']],
    color: [['full', 'Full color'], ['one', 'One color'], ['white', 'White']],
    content: [['lockup', 'Mark + words'], ['mark', 'Mark alone']],
    use: [['any', 'All sizes'], ['small', 'Small use']]
  };
  function tagLabel(k, v) {
    var t = TAGS[k].filter(function (x) { return x[0] === v; })[0];
    return t ? t[1] : '?';
  }
  function eff(l, k) { return (l.set && l.set[k]) || (l.auto && l.auto[k]) || TAGS[k][0][0]; }

  // Migrate the v1 single-logo fields into the logo set
  if (!state.logos) {
    state.logos = [];
    if (state.logoPath) state.logos.push({ path: state.logoPath, set: {} });
    if (state.logoRevPath) state.logos.push({ path: state.logoRevPath, set: { color: 'white' } });
  }
  if (!state.backgrounds) state.backgrounds = [];

  // ---- color math for classification
  function rgbInfo(r, g, b) {
    var mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, d = mx - mn, h = 0;
    if (d) {
      if (mx === r / 255) h = ((g - b) / 255 / d) % 6;
      else if (mx === g / 255) h = (b - r) / 255 / d + 2;
      else h = (r - g) / 255 / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: mx ? d / mx : 0, v: mx, lum: (0.299 * r + 0.587 * g + 0.114 * b) / 255 };
  }

  // colors: [[r,g,b,weight], ...] -> 'full' | 'one' | 'white'
  function classifyColor(colors) {
    if (!colors || !colors.length) return null;
    var tot = 0, white = 0, neutral = 0, hues = [];
    colors.forEach(function (c) { tot += c[3]; });
    colors.forEach(function (c) {
      var i = rgbInfo(c[0], c[1], c[2]), w = c[3] / tot;
      if (i.lum > 0.88 && i.s < 0.12) { white += w; return; }
      if (i.s < 0.2 || i.v < 0.12) { neutral += w; return; }
      for (var k = 0; k < hues.length; k++) {
        var dh = Math.abs(hues[k].h - i.h); dh = Math.min(dh, 360 - dh);
        if (dh < 25) { hues[k].w += w; return; }
      }
      hues.push({ h: i.h, w: w });
    });
    hues = hues.filter(function (x) { return x.w > 0.03; });
    if (white > 0.8) return 'white';
    if (!hues.length && white >= 0.5) return 'white';   // white logo with a dark shadow or outline
    if (!hues.length) return 'one';
    if (hues.length === 1 && neutral < 0.1) return 'one';
    return 'full';
  }
  // True when almost nothing in the logo is dark enough to show on light gray
  function lightOnly(colors) {
    if (!colors || !colors.length) return false;
    var tot = 0, dark = 0;
    colors.forEach(function (c) { tot += c[3]; if (rgbInfo(c[0], c[1], c[2]).lum < 0.55) dark += c[3]; });
    return tot > 0 && dark / tot < 0.05;
  }

  function colorfulness(colors) {
    if (!colors || !colors.length) return 0;
    var tot = 0, sum = 0;
    colors.forEach(function (c) { tot += c[3]; sum += c[3] * rgbInfo(c[0], c[1], c[2]).s; });
    return tot ? sum / tot : 0;
  }

  var NAME_MARK = /(^|[^a-z])(icon|symbol|glyph|favicon|avatar|monogram|badge|emblem|logomark|mark)([^a-z]|$)/i;
  var NAME_LOCKUP = /(wordmark|logotype|lockup|horizontal|stacked|vertical|signature|full)/i;
  var NAME_WHITE = /(white|reverse|reversed|knock.?out|inverse|negative)/i;
  var NAME_ONE = /(black|mono|1c|one.?colou?r|single.?colou?r|grayscale|greyscale)/i;
  var NAME_WIDE = /(horizontal|wide|landscape|banner)/i;
  var NAME_TALL = /(vertical|stacked|tall|portrait)/i;
  var NAME_SMALL = /(small|mini|tiny|favicon|simplified|simple|reduced|micro)/i;

  // Guess shape / color / content for every logo. Content needs the whole set
  // (a mark has far fewer shapes than the lockups it appears in).
  // A file with (nearly) the same proportions as a more complex file is a color
  // version of that artwork (white versions often merge shapes), not a mark.
  function sameArtAsRicher(l, r) {
    return state.logos.some(function (o) {
      if (o === l || !o.a || !o.a.w || !o.a.h) return false;
      var ro = o.a.w / o.a.h;
      return Math.abs(ro - r) / r < 0.08 && o.a.paths > l.a.paths;
    });
  }

  function classifyAll() {
    var maxPaths = 0;
    state.logos.forEach(function (l) { if (l.a && l.a.paths > maxPaths) maxPaths = l.a.paths; });
    state.logos.forEach(function (l) {
      var a = l.a || {}, n = baseName(l.path).toLowerCase(), auto = {};
      var r = a.w && a.h ? a.w / a.h : null;
      // shape: measured, names only as a fallback
      if (r) auto.shape = r >= 1.6 ? 'wide' : (r <= 0.7 ? 'tall' : 'square');
      else auto.shape = NAME_WIDE.test(n) ? 'wide' : (NAME_TALL.test(n) ? 'tall' : 'square');
      // color: measured, names only as a fallback
      auto.color = classifyColor(a.colors) ||
        (NAME_WHITE.test(n) ? 'white' : (NAME_ONE.test(n) ? 'one' : 'full'));
      // content: names first, then live text, proportions and relative complexity
      if (NAME_LOCKUP.test(n)) auto.content = 'lockup';
      else if (NAME_MARK.test(n)) auto.content = 'mark';
      else if (a.texts > 0) auto.content = 'lockup';
      else if (r && (r > 2.2 || r < 0.45)) auto.content = 'lockup';
      else if (a.paths && maxPaths >= 4 && a.paths <= maxPaths * 0.5 && r && r > 0.7 && r < 1.45 &&
        !sameArtAsRicher(l, r)) auto.content = 'mark';
      else auto.content = 'lockup';
      // small use: only from the file name; there is no reliable visual tell
      auto.use = NAME_SMALL.test(n) ? 'small' : 'any';
      l.auto = auto;
    });
  }

  function primaryIndex() {
    var manual = -1;
    state.logos.forEach(function (l, i) { if (l.primary) manual = i; });
    if (manual >= 0) return manual;
    var best = -1, bestScore = -1e9;
    state.logos.forEach(function (l, i) {
      if (eff(l, 'content') === 'mark' || eff(l, 'color') === 'white' || eff(l, 'use') === 'small') return;
      var r = l.a && l.a.w && l.a.h ? l.a.w / l.a.h : 1;
      var score = -Math.abs(Math.log(r)) * 2 + colorfulness(l.a && l.a.colors) + (eff(l, 'color') === 'full' ? 1 : 0) +
        (isRaster(l.path) ? 0 : 0.5);   // vectors print better: they win ties
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best >= 0) return best;
    // No logo with words: the best non-white mark is the primary
    state.logos.forEach(function (l, i) {
      if (eff(l, 'color') === 'white' || eff(l, 'use') === 'small') return;
      var r = l.a && l.a.w && l.a.h ? l.a.w / l.a.h : 1;
      var score = -Math.abs(Math.log(r)) * 2 + colorfulness(l.a && l.a.colors) + (eff(l, 'color') === 'full' ? 1 : 0) +
        (isRaster(l.path) ? 0 : 0.5);   // vectors print better: they win ties
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return best >= 0 ? best : (state.logos.length ? 0 : -1);
  }

  // ---- analysis: vectors in Illustrator, images in a canvas here
  function analyzeImage(path, mode) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var W = img.naturalWidth, H = img.naturalHeight, sc = Math.min(1, 80 / Math.max(W, H));
        var cw = Math.max(1, Math.round(W * sc)), ch = Math.max(1, Math.round(H * sc));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var g = cv.getContext('2d'); g.drawImage(img, 0, 0, cw, ch);
        var d;
        try { d = g.getImageData(0, 0, cw, ch).data; } catch (e) { resolve({ ok: true, w: W, h: H }); return; }
        if (mode === 'avg') {
          var r = 0, gg = 0, b = 0, n = 0;
          for (var i = 0; i < d.length; i += 4) { if (d[i + 3] > 128) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } }
          resolve({ ok: true, w: W, h: H, rgb: n ? [r / n, gg / n, b / n] : null });
          return;
        }
        // Opaque images: treat the corner color as background and ignore it
        var opaque = true;
        for (var k = 3; k < d.length; k += 4) if (d[k] < 250) { opaque = false; break; }
        var bg = null;
        if (opaque) {
          var cs = [0, (cw - 1) * 4, (ch - 1) * cw * 4, ((ch - 1) * cw + cw - 1) * 4];
          bg = [0, 0, 0];
          cs.forEach(function (o) { bg[0] += d[o] / 4; bg[1] += d[o + 1] / 4; bg[2] += d[o + 2] / 4; });
        }
        var buckets = {};
        for (var j = 0; j < d.length; j += 4) {
          if (d[j + 3] < 128) continue;
          if (bg && Math.abs(d[j] - bg[0]) + Math.abs(d[j + 1] - bg[1]) + Math.abs(d[j + 2] - bg[2]) < 40) continue;
          var key = (d[j] >> 4) + ',' + (d[j + 1] >> 4) + ',' + (d[j + 2] >> 4);
          if (!buckets[key]) buckets[key] = [0, 0, 0, 0];
          var bk = buckets[key]; bk[0] += d[j]; bk[1] += d[j + 1]; bk[2] += d[j + 2]; bk[3]++;
        }
        var colors = Object.keys(buckets).map(function (q) {
          var bk = buckets[q]; return [bk[0] / bk[3], bk[1] / bk[3], bk[2] / bk[3], bk[3]];
        }).sort(function (x, y) { return y[3] - x[3]; }).slice(0, 24);
        resolve({ ok: true, w: W, h: H, colors: colors });
      };
      img.onerror = function () { resolve({ ok: false }); };
      img.src = fileUrl(path);
    });
  }

  function analyzeVectors(paths) {
    if (!paths.length) return Promise.resolve({});
    return host('bgb_analyze(' + JSON.stringify(JSON.stringify(paths)) + ')').then(function (r) {
      var map = {};
      if (!r || r.indexOf('ERROR:') === 0) { status(r ? r.slice(6) : 'Could not analyze the files.', 'err'); return map; }
      JSON.parse(r).forEach(function (x) { map[x.path] = x; });
      return map;
    });
  }

  function analyzeLogos() {
    var todo = state.logos.filter(function (l) { return !l.a; });
    if (!todo.length) { classifyAll(); renderLogos(); return Promise.resolve(); }
    status('Analyzing ' + todo.length + ' file' + (todo.length > 1 ? 's' : '') + '...');
    var vec = todo.filter(function (l) { return !isRaster(l.path); }).map(function (l) { return l.path; });
    return analyzeVectors(vec).then(function (map) {
      return Promise.all(todo.map(function (l) {
        if (!isRaster(l.path)) {
          var x = map[l.path] || { ok: false };
          l.a = { w: x.w, h: x.h, paths: x.paths || 0, texts: x.texts || 0, colors: x.colors || null };
          l.thumb = x.thumb || '';
          return null;
        }
        return analyzeImage(l.path).then(function (x) {
          l.a = { w: x.w, h: x.h, paths: 0, texts: 0, colors: x.colors || null };
          l.thumb = l.path;
        });
      }));
    }).then(function () {
      classifyAll(); save(); renderLogos();
      status('Check the tags and click any that look wrong.', 'ok');
    });
  }

  function thumbHtml(src, dark) {
    var cls = 'lthumb' + (dark ? ' dark' : '');
    if (!src) return '<div class="' + cls + '"><span>no preview</span></div>';
    return '<div class="' + cls + '"><img src="' + fileUrl(src).replace(/"/g, '%22') + '" onerror="this.parentNode.innerHTML=\'<span>no preview</span>\'"></div>';
  }

  function renderLogos() {
    var wrap = $('#logos'), pi = primaryIndex();
    wrap.innerHTML = '';
    state.logos.forEach(function (l, i) {
      var card = document.createElement('div');
      card.className = 'lcard' + (i === pi ? ' primary' : '');
      var src = l.thumb || (isRaster(l.path) || /\.svg$/i.test(l.path) ? l.path : '');
      card.innerHTML = thumbHtml(l.a ? src : '', eff(l, 'color') === 'white' || lightOnly(l.a && l.a.colors)) +
        '<div class="lname" title="' + l.path.replace(/"/g, '&quot;') + '">' + baseName(l.path) + '</div>' +
        '<div class="ltags"></div>' +
        '<button class="icon star" title="' + (i === pi ? 'Primary logo' : 'Make this the primary logo') + '">' + (i === pi ? '&#x2605;' : '&#x2606;') + '</button>' +
        '<button class="icon del" title="Remove">&#x2715;</button>';
      var tags = $('.ltags', card);
      if (!l.a) tags.innerHTML = '<span class="pending">Analyzing...</span>';
      else ['shape', 'color', 'content', 'use'].forEach(function (k) {
        var b = document.createElement('button');
        var v = eff(l, k), changed = l.set && l.set[k] && l.set[k] !== (l.auto && l.auto[k]);
        b.className = 'tag' + (changed ? ' set' : '');
        b.textContent = tagLabel(k, v);
        b.title = changed ? 'Set by you. Click to change.' : 'Guessed. Click to change.';
        b.addEventListener('click', function () {
          var opts = TAGS[k].map(function (x) { return x[0]; });
          var next = opts[(opts.indexOf(v) + 1) % opts.length];
          l.set = l.set || {};
          if (l.auto && next === l.auto[k]) delete l.set[k]; else l.set[k] = next;
          save(); renderLogos();
        });
        tags.appendChild(b);
      });
      $('.star', card).addEventListener('click', function () {
        var was = !!l.primary;
        state.logos.forEach(function (x) { delete x.primary; });
        if (!was) l.primary = true;
        save(); renderLogos();
      });
      $('.del', card).addEventListener('click', function () {
        state.logos.splice(i, 1); classifyAll(); save(); renderLogos();
      });
      wrap.appendChild(card);
    });
    $('#logosEmpty').style.display = state.logos.length ? 'none' : '';
  }

  $('#addLogos').addEventListener('click', function () {
    host('bgb_chooseFiles("Choose logo files")').then(function (r) {
      var paths = [];
      try { paths = JSON.parse(r || '[]'); } catch (e) { }
      var have = state.logos.map(function (l) { return l.path; });
      paths.forEach(function (p) { if (have.indexOf(p) < 0) state.logos.push({ path: p, set: {} }); });
      if (!paths.length) return;
      renderLogos();
      analyzeLogos();
    });
  });

  // ---- backgrounds (up to 3)
  function renderBgs() {
    var wrap = $('#bgs');
    wrap.innerHTML = '';
    state.backgrounds.forEach(function (b, i) {
      var card = document.createElement('div');
      card.className = 'bcard';
      var src = b.thumb || (isRaster(b.path) || /\.svg$/i.test(b.path) ? b.path : '');
      card.innerHTML = thumbHtml(src, false) +
        '<div class="lname" title="' + b.path.replace(/"/g, '&quot;') + '">' + (i === 0 ? '<b>Cover</b> &middot; ' : '') + baseName(b.path) + '</div>' +
        '<button class="icon up" title="Move up">&#x2191;</button>' +
        '<button class="icon del" title="Remove">&#x2715;</button>';
      $('.up', card).disabled = i === 0;
      $('.up', card).addEventListener('click', function () {
        state.backgrounds.splice(i - 1, 0, state.backgrounds.splice(i, 1)[0]); save(); renderBgs();
      });
      $('.del', card).addEventListener('click', function () {
        state.backgrounds.splice(i, 1); save(); renderBgs();
      });
      wrap.appendChild(card);
    });
    $('#addBg').disabled = state.backgrounds.length >= 3;
  }

  $('#addBg').addEventListener('click', function () {
    host('bgb_chooseFiles("Choose background files")').then(function (r) {
      var paths = [];
      try { paths = JSON.parse(r || '[]'); } catch (e) { }
      paths = paths.slice(0, 3 - state.backgrounds.length);
      if (!paths.length) return;
      var added = paths.map(function (p) { return { path: p }; });
      state.backgrounds = state.backgrounds.concat(added);
      renderBgs();
      status('Analyzing backgrounds...');
      var vec = added.filter(function (b) { return !isRaster(b.path); }).map(function (b) { return b.path; });
      analyzeVectors(vec).then(function (map) {
        return Promise.all(added.map(function (b) {
          if (!isRaster(b.path)) { b.thumb = (map[b.path] || {}).thumb || ''; return null; }
          return analyzeImage(b.path, 'avg').then(function (x) { b.rgb = x.rgb; });
        }));
      }).then(function () { save(); renderBgs(); status('Backgrounds added.', 'ok'); });
    });
  });

  renderLogos();
  renderBgs();
  analyzeLogos();

  // ---------------------------------------------------------------- colors
  function normHex(v) {
    v = String(v || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/(.)/g, '$1$1');
    return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toUpperCase() : null;
  }

  // ---- custom color picker (the native one has a screen eyedropper CEP blocks)
  function hexToRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      v = Math.max(0, Math.min(255, Math.round(v)));
      return (v < 16 ? '0' : '') + v.toString(16);
    }).join('').toUpperCase();
  }
  function rgbToHsv(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, max ? d / max : 0, max];
  }
  function hsvToHex(h, s, v) {
    var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r, g, b;
    if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; } else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }

  var picker = (function () {
    var el = document.createElement('div');
    el.className = 'picker';
    el.innerHTML =
      '<div class="sv"><div class="sv-white"></div><div class="sv-black"></div><div class="knob"></div></div>' +
      '<div class="hue"><div class="knob"></div></div>' +
      '<div class="row">' +
      '  <div class="pv"></div>' +
      '  <input type="text" class="phex">' +
      '  <button class="psel" title="Use colors from the artwork selected in Illustrator">&#x25CE; From selection</button>' +
      '</div>' +
      '<div class="chips"></div>';
    document.body.appendChild(el);
    var sv = $('.sv', el), svKnob = $('.sv .knob', el), hue = $('.hue', el), hueKnob = $('.hue .knob', el);
    var pv = $('.pv', el), phex = $('.phex', el), chips = $('.chips', el);
    var hsv = [0, 0, 0], onChange = null, anchor = null;

    function paint(skipField) {
      var hex = hsvToHex(hsv[0], hsv[1], hsv[2]);
      sv.style.background = hsvToHex(hsv[0], 1, 1);
      svKnob.style.left = (hsv[1] * 100) + '%';
      svKnob.style.top = ((1 - hsv[2]) * 100) + '%';
      hueKnob.style.left = (hsv[0] / 360 * 100) + '%';
      pv.style.background = hex;
      if (!skipField) phex.value = hex;
      return hex;
    }
    function emit(skipField) { var hex = paint(skipField); if (onChange) onChange(hex); }
    function setHex(hex) {
      var h = hsv[0];
      hsv = rgbToHsv(hexToRgb(hex));
      if (!hsv[1] || !hsv[2]) hsv[0] = h; // keep hue for grays
    }
    // Plain mouse events: CEP's engine is unreliable with pointer capture.
    function drag(target, fn) {
      target.addEventListener('mousedown', function (e) {
        e.preventDefault();
        fn(e);
        function move(ev) { ev.preventDefault(); fn(ev); }
        function up() {
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
        }
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
      });
    }
    drag(sv, function (e) {
      var r = sv.getBoundingClientRect();
      hsv[1] = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      hsv[2] = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      emit();
    });
    drag(hue, function (e) {
      var r = hue.getBoundingClientRect();
      hsv[0] = Math.max(0, Math.min(359.9, (e.clientX - r.left) / r.width * 360));
      emit();
    });
    phex.addEventListener('input', function () {
      var h = normHex(phex.value);
      if (h) { setHex(h); emit(true); }
    });
    phex.addEventListener('change', function () { paint(); });
    $('.psel', el).addEventListener('click', function () {
      selectionColors().then(function (list) {
        if (!list) return;
        chips.innerHTML = '';
        list.forEach(function (h) {
          var b = document.createElement('button');
          b.className = 'chip'; b.title = h; b.style.background = h;
          b.addEventListener('click', function () { setHex(h); emit(); });
          chips.appendChild(b);
        });
        setHex(list[0]); emit();
        status(list.length > 1 ? 'Picked the most used color. Click a chip for another.' : 'Sampled ' + list[0], 'ok');
      });
    });

    function close() { el.classList.remove('open'); onChange = null; anchor = null; }
    document.addEventListener('mousedown', function (e) {
      if (anchor && !el.contains(e.target) && e.target !== anchor) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    return {
      open: function (btn, hex, cb) {
        if (anchor === btn) { close(); return; }
        anchor = btn; onChange = cb; chips.innerHTML = '';
        setHex(hex); paint();
        var r = btn.getBoundingClientRect();
        el.style.top = (r.bottom + window.scrollY + 4) + 'px';
        el.classList.add('open');
      },
      close: close
    };
  })();

  function renderColors() {
    picker.close();
    var wrap = $('#colors');
    wrap.innerHTML = '';
    state.colors.forEach(function (c, i) {
      var row = document.createElement('div');
      row.className = 'color';
      row.innerHTML =
        '<span class="badge' + (i === 0 ? '' : ' off') + '">Primary</span>' +
        '<button class="sw" title="Edit color"></button>' +
        '<input type="text" class="cname" placeholder="Name">' +
        '<input type="text" class="chex">' +
        '<button class="icon pick" title="Use the color of the selected artwork">&#x25CE;</button>' +
        '<button class="icon up" title="Move up">&#x2191;</button>' +
        '<button class="icon del" title="Remove">&#x2715;</button>';
      var sw = $('.sw', row), nm = $('.cname', row), hx = $('.chex', row);
      sw.style.background = c.hex; nm.value = c.name; hx.value = c.hex;
      sw.addEventListener('click', function () {
        picker.open(sw, c.hex, function (h) { c.hex = h; sw.style.background = h; hx.value = h; save(); });
      });
      nm.addEventListener('input', function () { c.name = nm.value; save(); });
      hx.addEventListener('change', function () {
        var h = normHex(hx.value);
        if (h) { c.hex = h; sw.style.background = h; save(); }
        hx.value = c.hex;
      });
      $('.pick', row).addEventListener('click', function () {
        selectionColors().then(function (list) {
          if (!list) return;
          c.hex = list[0]; save(); renderColors();
          status('Sampled ' + list[0] + (list.length > 1 ? ' (most used of ' + list.length + ' colors)' : ''), 'ok');
        });
      });
      $('.up', row).disabled = i === 0;
      $('.up', row).addEventListener('click', function () {
        if (i === 0) return;
        state.colors.splice(i - 1, 0, state.colors.splice(i, 1)[0]);
        save(); renderColors();
      });
      $('.del', row).addEventListener('click', function () {
        state.colors.splice(i, 1); save(); renderColors();
      });
      wrap.appendChild(row);
    });
  }
  function selectionColors() {
    return host('bgb_selectionColors()').then(function (r) {
      if (!r || r.indexOf('ERROR:') === 0) {
        status(r ? r.slice(6) : 'No response from Illustrator.', 'err');
        return null;
      }
      return JSON.parse(r);
    });
  }
  $('#addFromSel').addEventListener('click', function () {
    selectionColors().then(function (list) {
      if (!list) return;
      var have = state.colors.map(function (c) { return c.hex.toUpperCase(); });
      var added = 0;
      list.forEach(function (h) {
        if (have.indexOf(h) < 0) {
          state.colors.push({ name: 'Color ' + (state.colors.length + 1), hex: h });
          have.push(h); added++;
        }
      });
      save(); renderColors();
      status(added ? 'Added ' + added + ' color' + (added > 1 ? 's' : '') + ' from the selection' : 'Those colors are already in the palette', 'ok');
    });
  });

  $('#loadAse').addEventListener('click', function () {
    host('bgb_loadAse()').then(function (r) {
      if (!r) return;                                    // dialog cancelled
      if (r.indexOf('ERROR:') === 0) { status(r.slice(6), 'err'); return; }
      var list = JSON.parse(r);
      // Drop the starter palette and untouched placeholder rows, then add swatches that aren't already here
      var starter = { 'Primary#1F3A5F': 1, 'Accent#E4572E': 1, 'Sand#F3E9DC': 1, 'Charcoal#2B2B2B': 1 };
      state.colors = state.colors.filter(function (c) {
        if (starter[c.name + c.hex.toUpperCase()]) return false;
        return !(/^Color \d+$/.test(c.name) && c.hex.toUpperCase() === '#888888');
      });
      var have = state.colors.map(function (c) { return c.hex.toUpperCase(); });
      var added = 0;
      list.forEach(function (sw) {
        if (have.indexOf(sw.hex) >= 0) return;
        state.colors.push({ name: sw.name || 'Color ' + (state.colors.length + 1), hex: sw.hex });
        have.push(sw.hex); added++;
      });
      save(); renderColors();
      status(added ? 'Added ' + added + ' color' + (added > 1 ? 's' : '') + ' from the swatch file'
                   : 'Those colors are already in the palette', 'ok');
    });
  });

  $('#addColor').addEventListener('click', function () {
    state.colors.push({ name: 'Color ' + (state.colors.length + 1), hex: '#888888' });
    save(); renderColors();
  });
  renderColors();

  // ---------------------------------------------------------------- fonts
  function styleCss(style) {
    var s = style.toLowerCase(), w = 400;
    if (/thin|hairline/.test(s)) w = 100;
    else if (/extra ?light|ultra ?light/.test(s)) w = 200;
    else if (/light/.test(s)) w = 300;
    else if (/medium/.test(s)) w = 500;
    else if (/semi ?bold|demi/.test(s)) w = 600;
    else if (/extra ?bold|ultra ?bold/.test(s)) w = 800;
    else if (/black|heavy/.test(s)) w = 900;
    else if (/bold/.test(s)) w = 700;
    return { weight: w, italic: /italic|oblique/.test(s) };
  }

  function findByPs(ps) {
    for (var i = 0; i < families.length; i++) {
      for (var j = 0; j < families[i].styles.length; j++) {
        if (families[i].styles[j].ps === ps) return { fam: families[i], style: families[i].styles[j] };
      }
    }
    return null;
  }

  // Preview fonts by PostScript name through @font-face local(), falling back to
  // the family name. Illustrator's family names don't always match what macOS
  // reports to the panel's browser engine, but PostScript names do.
  var faceSheet = (function () {
    var st = document.createElement('style');
    document.head.appendChild(st);
    return st.sheet;
  })();
  var faceMap = {}, faceCount = 0;
  function cssFont(familyName, ps) {
    var fallback = '"' + familyName.replace(/"/g, '') + '", sans-serif';
    if (!ps) return fallback;
    if (!faceMap[ps]) {
      faceMap[ps] = 'bgbf' + (faceCount++);
      var safe = ps.replace(/"/g, '');
      try {
        faceSheet.insertRule('@font-face{font-family:"' + faceMap[ps] + '";src:local("' + safe + '"),local("' +
          familyName.replace(/"/g, '') + '");}', faceSheet.cssRules.length);
      } catch (e) { return fallback; }
    }
    return '"' + faceMap[ps] + '", ' + fallback;
  }
  // Detect fonts the panel engine can't draw (often Adobe Fonts): their sample
  // measures the same as the sans-serif fallback.
  var meter = document.createElement('span');
  meter.style.cssText = 'position:absolute;left:-9999px;top:0;font-size:24px;white-space:nowrap';
  meter.textContent = 'Hamburgefonstiv 0123 QWxyz';
  document.body.appendChild(meter);
  var baseWidth = null, renderable = {};
  function canRender(cssFamily) {
    if (renderable.hasOwnProperty(cssFamily)) return renderable[cssFamily];
    if (baseWidth === null) { meter.style.fontFamily = 'sans-serif'; baseWidth = meter.offsetWidth; }
    meter.style.fontFamily = cssFamily;
    var ok = Math.abs(meter.offsetWidth - baseWidth) > 0.5;
    renderable[cssFamily] = ok;
    return ok;
  }
  function markUnrenderable(el, cssFamily) {
    var load = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return load.then(function () {
      var ok = canRender(cssFamily);
      el.classList.toggle('nopv', !ok);
      return ok;
    });
  }

  function previewPs(f) {
    for (var p = 0; p < PREFERRED.length; p++) {
      for (var i = 0; i < f.styles.length; i++) {
        if (f.styles[i].style === PREFERRED[p]) return f.styles[i].ps;
      }
    }
    return f.styles[0].ps;
  }

  function setupFont(boxId, key) {
    var box = $(boxId), fam = $('.fam', box), sty = $('.sty', box);
    var sample = $('.sample', box), warn = $('.warn', box), shows = $('.shows', box);
    var showKey = key === 'hPs' ? 'hShow' : 'bShow';
    var showFam = key === 'hPs' ? 'hShowFam' : 'bShowFam';

    // Chips: which styles of the family appear on the typeface page.
    // [] means all. The main style is always included.
    function renderShows(f) {
      shows.innerHTML = '';
      shows.previousElementSibling.style.display = f ? '' : 'none';
      if (!f) return;
      if (state[showFam] !== f.name) { state[showKey] = []; state[showFam] = f.name; save(); }
      var sel = state[showKey] || [];
      f.styles.forEach(function (st) {
        var b = document.createElement('button');
        var main = st.ps === state[key];
        b.className = 'stychip' + ((main || !sel.length || sel.indexOf(st.ps) >= 0) ? ' on' : '') + (main ? ' lock' : '');
        b.textContent = st.style;
        b.title = main ? 'Main style, always shown' : 'Show or hide this style in the guide';
        b.addEventListener('click', function () {
          if (st.ps === state[key]) return;
          var cur = state[showKey] && state[showKey].length ? state[showKey].slice()
            : f.styles.map(function (x) { return x.ps; });
          var at = cur.indexOf(st.ps);
          if (at >= 0) cur.splice(at, 1); else cur.push(st.ps);
          var all = f.styles.every(function (x) { return x.ps === state[key] || cur.indexOf(x.ps) >= 0; });
          state[showKey] = all ? [] : cur;
          save(); renderShows(f);
        });
        shows.appendChild(b);
      });
    }

    function applySample() {
      var f = famIndex[fam.value.trim().toLowerCase()];
      var opt = sty.selectedOptions[0];
      if (!f || !opt) { sample.style.fontFamily = ''; return; }
      var css = styleCss(opt.textContent);
      sample.style.fontFamily = cssFont(f.name, opt.value);
      try { document.fonts.load('20px ' + sample.style.fontFamily).catch(function () { }); } catch (e) { }
      setTimeout(function () { markUnrenderable(sample, sample.style.fontFamily); }, 50);
      // The @font-face face is already the exact style; only synthesize for the fallback
      sample.style.fontWeight = 'normal';
      sample.style.fontStyle = 'normal';
      sample.dataset.w = css.weight;
    }

    function fillStyles(keepPs) {
      var f = famIndex[fam.value.trim().toLowerCase()];
      sty.innerHTML = '';
      warn.style.display = (fam.value && !f) ? 'block' : 'none';
      if (!f) { state[key] = ''; save(); applySample(); renderShows(null); return; }
      fam.value = f.name;
      var pick = null, pref = null;
      f.styles.forEach(function (s) {
        var o = document.createElement('option');
        o.value = s.ps; o.textContent = s.style;
        sty.appendChild(o);
        if (s.ps === keepPs) pick = s.ps;
      });
      for (var pi = 0; pi < PREFERRED.length && !pref; pi++) {
        f.styles.forEach(function (s) { if (!pref && s.style === PREFERRED[pi]) pref = s.ps; });
      }
      sty.value = pick || pref || f.styles[0].ps;
      state[key] = sty.value; save();
      applySample();
      renderShows(f);
    }

    // Custom type-ahead list (CEP does not show <datalist> suggestions)
    var list = document.createElement('div');
    list.className = 'ac';
    box.appendChild(list);
    var items = [], active = -1;

    function openList() {
      var q = fam.value.trim().toLowerCase();
      var starts = [], contains = [];
      for (var i = 0; i < families.length; i++) {
        var n = families[i].name.toLowerCase();
        if (!q || n.indexOf(q) === 0) starts.push(families[i]);
        else if (n.indexOf(q) > 0) contains.push(families[i]);
      }
      items = starts.concat(contains);
      list.innerHTML = '';
      items.forEach(function (f, i) {
        var d = document.createElement('div');
        d.className = 'ac-item';
        d.textContent = f.name;
        var fam_css = cssFont(f.name, previewPs(f));
        d.style.fontFamily = fam_css;
        d.dataset.css = fam_css;
        d.addEventListener('mousedown', function (e) { e.preventDefault(); choose(i); });
        list.appendChild(d);
      });
      if (!items.length) list.innerHTML = '<div class="ac-empty">No matching fonts</div>';
      // Load faces, then flag the ones that can't preview
      list.querySelectorAll('.ac-item').forEach(function (d) {
        try { document.fonts.load('14px ' + d.dataset.css).catch(function () { }); } catch (e) { }
      });
      setTimeout(function () {
        list.querySelectorAll('.ac-item').forEach(function (d) { markUnrenderable(d, d.dataset.css); });
      }, 50);
      active = -1;
      list.style.top = (fam.offsetTop + fam.offsetHeight + 2) + 'px';
      list.classList.add('open');
    }
    function closeList() { list.classList.remove('open'); active = -1; }
    function highlight(i) {
      var els = list.querySelectorAll('.ac-item');
      if (!els.length) return;
      active = Math.max(0, Math.min(els.length - 1, i));
      els.forEach(function (el, k) { el.classList.toggle('on', k === active); });
      els[active].scrollIntoView({ block: 'nearest' });
    }
    function choose(i) {
      var f = items[i];
      if (!f) return;
      fam.value = f.name;
      closeList();
      fillStyles(state[key]);
    }

    fam.addEventListener('focus', function () { fam.select(); openList(); });
    fam.addEventListener('input', openList);
    fam.addEventListener('keydown', function (e) {
      if (!list.classList.contains('open') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { openList(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); highlight(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(active - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (active >= 0) choose(active);
        else if (items.length) choose(0);
      } else if (e.key === 'Escape') { closeList(); fam.blur(); }
    });
    fam.addEventListener('blur', function () {
      closeList();
      if (famIndex[fam.value.trim().toLowerCase()]) fillStyles(state[key]);
      else {
        var hit = state[key] && findByPs(state[key]);
        if (hit) fam.value = hit.fam.name;   // revert to the last valid choice
        else fillStyles('');
      }
    });

    sty.addEventListener('change', function () {
      state[key] = sty.value; save(); applySample();
      renderShows(famIndex[fam.value.trim().toLowerCase()]);
    });

    return function init() {
      fam.placeholder = 'Type a font family';
      var hit = state[key] && findByPs(state[key]);
      if (hit) { fam.value = hit.fam.name; fillStyles(hit.style.ps); }
    };
  }

  var initH = setupFont('#fontH', 'hPs');
  var initB = setupFont('#fontB', 'bPs');

  function loadFonts() {
    status('Loading fonts...');
    return host('bgb_getFonts()').then(function (r) {
      if (!r || r.indexOf('ERROR:') === 0) {
        status(r ? r.slice(6) : 'Open this panel inside Illustrator to load fonts.', 'err');
        return;
      }
      var data = JSON.parse(r);
      families = data.map(function (d) {
        return { name: d[0], styles: d[1].map(function (s) { return { style: s[0], ps: s[1] }; }) };
      });
      famIndex = {};
      families.forEach(function (f) { famIndex[f.name.toLowerCase()] = f; });
      initH(); initB();
      status(families.length + ' font families loaded');
    });
  }

  // ---------------------------------------------------------------- pages
  (function () {
    var wrap = $('#pages');
    PAGES.forEach(function (p) {
      var on = state.sections.hasOwnProperty(p[0]) ? state.sections[p[0]] : true;
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox"' + (on ? ' checked' : '') + '> ' + p[1];
      $('input', l).addEventListener('change', function (e) {
        state.sections[p[0]] = e.target.checked; save();
      });
      wrap.appendChild(l);
    });
  })();

  // ---------------------------------------------------------------- build
  $('#build').addEventListener('click', function () {
    var colors = state.colors.filter(function (c) { return normHex(c.hex); });
    var problems = [];
    if (!state.name.trim()) problems.push('brand name');
    if (!state.logos.length) problems.push('logo');
    if (!colors.length) problems.push('at least one color');
    if (!state.hPs) problems.push('headline font');
    if (!state.bPs) problems.push('body font');
    if (problems.length) { status('Missing: ' + problems.join(', '), 'err'); return; }

    var sections = {};
    PAGES.forEach(function (p) {
      sections[p[0]] = state.sections.hasOwnProperty(p[0]) ? state.sections[p[0]] : true;
    });

    var cfg = {
      name: state.name.trim(), tagline: (state.tagline || '').trim(),
      logos: (function () {
        var pi = primaryIndex();
        return state.logos.map(function (l, i) {
          return { path: l.path, shape: eff(l, 'shape'), color: eff(l, 'color'), content: eff(l, 'content'), use: eff(l, 'use'), primary: i === pi,
            colors: isRaster(l.path) && l.a && l.a.colors ? l.a.colors : null };
        });
      })(),
      backgrounds: state.backgrounds.map(function (b) { return { path: b.path, rgb: b.rgb || null }; }),
      colorsText: colors.map(function (c, i) {
        return (c.name.trim() || ('Color ' + (i + 1))).replace(/[\r\n]/g, ' ') + ', ' + c.hex;
      }).join('\r'),
      hPs: state.hPs, bPs: state.bPs,
      hShow: state.hShow || [], bShow: state.bShow || [],
      sizeIdx: parseInt(state.sizeIdx, 10) || 0, modeIdx: parseInt(state.modeIdx, 10) || 0,
      email: (state.email || '').trim(),
      clearPct: String(state.clearPct || 25), minSize: (state.minSize || '').trim(),
      sections: sections
    };

    var btn = $('#build');
    btn.disabled = true;
    status('Building...');
    host('bgb_build(' + JSON.stringify(JSON.stringify(cfg)) + ')').then(function (r) {
      btn.disabled = false;
      if (r === 'OK') status('Guide built.', 'ok');
      else if (r && r.indexOf('OK:') === 0) status('Guide built. ' + r.slice(3), 'ok');
      else status(r ? r.replace(/^ERROR:/, '') : 'No response from Illustrator.', 'err');
    });
  });

  // Version and build in the footer. The engine reports the build it was
  // loaded from; a mismatch means Illustrator is running an older engine.
  function fetchText(url) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open('GET', url + '?v=' + Date.now(), true);
      x.onload = function () { resolve(x.responseText || ''); };
      x.onerror = function () { resolve(''); };
      x.send();
    });
  }
  var justReloaded = null;
  try { justReloaded = sessionStorage.getItem('bgb.reloaded'); sessionStorage.removeItem('bgb.reloaded'); } catch (e) { }
  if (justReloaded) status('Reloaded the panel and engine (build ' + justReloaded + ').', 'ok');

  Promise.all([fetchText('CSXS/manifest.xml'), fetchText('build.json'), host('typeof bgb_version == "function" ? bgb_version() : "not loaded"')])
    .then(function (r) {
      var ver = (r[0].match(/ExtensionBundleVersion="([^"]+)"/) || [])[1] || '?';
      var ui = (r[1].match(/"build"\s*:\s*(\d+)/) || [])[1] || '?';
      var engine = r[2] || '?';
      var el = $('#ver');
      el.textContent = 'v' + ver + ' \u00b7 build ' + ui;
      el.title = 'Panel build ' + ui + ', engine build ' + engine;
      if (cep && engine !== ui) {
        el.textContent += ' (engine ' + engine + ')';
        el.style.color = 'var(--err)';
        status('The build engine is older than the panel. Click \u21bb, or restart Illustrator if that does not help.', 'err');
      }
    });

  // Reload: re-run the build engine (host.jsx) in Illustrator, then reload the
  // panel UI, so changes show up without restarting Illustrator.
  $('#reload').addEventListener('click', function () {
    // The panel's folder comes from its own address (file:///.../panel/index.html)
    var dir = decodeURIComponent(location.pathname).replace(/\/[^\/]*$/, '');
    if (!cep || !dir) { location.reload(); return; }
    status('Reloading...');
    // Read the engine file and run its text at global scope. $.evalFile caches
    // files per session, so a second reload of the same file would run stale code.
    var file = JSON.stringify(dir + '/host/host.jsx');
    host('var __bgbR; try { var __bgbF = new File(' + file + '); __bgbF.encoding = "UTF-8";' +
      ' if (!__bgbF.open("r")) throw new Error("Cannot open " + __bgbF.fsName);' +
      ' var __bgbSrc = __bgbF.read(); __bgbF.close(); eval(__bgbSrc);' +
      ' __bgbR = "OK:" + (typeof bgb_version == "function" ? bgb_version() : "?"); }' +
      ' catch (e) { __bgbR = "ERROR:" + e.message + " (line " + e.line + ")"; } __bgbR;').then(function (r) {
      if (!r || r.indexOf('OK:') !== 0) {
        status('Engine reload failed: ' + (r ? r.replace(/^ERROR:/, '') : 'no response from Illustrator'), 'err');
        return;
      }
      try { sessionStorage.setItem('bgb.reloaded', r.slice(3)); } catch (e) { }
      location.reload();
    });
  });

  loadFonts();
})();
