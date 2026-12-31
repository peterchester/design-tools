//@target illustrator
/*
  Brand Guide Builder: shared build engine.
  Loaded by the CEP panel (manifest ScriptPath) and included by the
  standalone Brand-Guide-Builder.jsx script. ES3 / ExtendScript only.
*/

// Build number of this engine file. Set by scripts/hooks/pre-commit; must
// match panel/build.json, or the panel reports a stale engine.
var BGB_BUILD = '16';

function bgb_version() { return String(BGB_BUILD); }

var BGB = (function () {

  // ------------------------------------------------------------------
  // Utilities
  // ------------------------------------------------------------------
  var DOC_CMYK = false;
  var PREFS_FILE = new File(Folder.userData + '/BrandGuideBuilder_prefs.txt');
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  function trim(s) { return String(s).replace(/^\s+|\s+$/g, ''); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function hexToRgb(hex) {
    hex = trim(hex).replace(/^#/, '');
    if (hex.length === 3) {
      hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
    return [parseInt(hex.substr(0, 2), 16), parseInt(hex.substr(2, 2), 16), parseInt(hex.substr(4, 2), 16)];
  }

  function rgbToHex(rgb) {
    var s = '#';
    for (var i = 0; i < 3; i++) {
      var h = rgb[i].toString(16).toUpperCase();
      s += h.length < 2 ? '0' + h : h;
    }
    return s;
  }

  function luminance(rgb) {
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  }

  function rgbToCmyk(rgb) {
    try {
      var out = app.convertSampleColor(ImageColorSpace.RGB, [rgb[0], rgb[1], rgb[2]],
        ImageColorSpace.CMYK, ColorConvertPurpose.defaultpurpose);
      return [Math.round(out[0]), Math.round(out[1]), Math.round(out[2]), Math.round(out[3])];
    } catch (e) {
      var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
      var k = 1 - Math.max(r, g, b);
      if (k >= 1) return [0, 0, 0, 100];
      return [Math.round((1 - r - k) / (1 - k) * 100), Math.round((1 - g - k) / (1 - k) * 100),
        Math.round((1 - b - k) / (1 - k) * 100), Math.round(k * 100)];
    }
  }

  // Native color for the current document mode
  function docColor(rgb) {
    if (DOC_CMYK) {
      var c = rgbToCmyk(rgb);
      var cm = new CMYKColor();
      cm.cyan = c[0]; cm.magenta = c[1]; cm.yellow = c[2]; cm.black = c[3];
      return cm;
    }
    var col = new RGBColor();
    col.red = rgb[0]; col.green = rgb[1]; col.blue = rgb[2];
    return col;
  }

  function makeGlobal(doc, name, rgb) {
    var s = doc.spots.add();
    s.name = name;
    s.colorType = ColorModel.PROCESS; // global process swatch
    s.color = docColor(rgb);
    return s;
  }

  function tint(spot, t) {
    var c = new SpotColor();
    c.spot = spot;
    c.tint = t;
    return c;
  }

  // ------------------------------------------------------------------
  // Drawing helpers
  // ------------------------------------------------------------------
  // Corner radius for panels and tiles (10 pt at Letter size; set per page).
  // Pass r = 0 for square corners (full-bleed backgrounds, measurement marks).
  var CORNER = 0;
  function rrPath(items, x, y, w, h, r) {
    r = (r === undefined || r === null) ? CORNER : r;
    r = Math.min(r, w / 2, h / 2);
    return r > 0 ? items.roundedRectangle(y, x, w, h, r, r) : items.rectangle(y, x, w, h);
  }

  function rect(layer, x, y, w, h, fill, stroke, sw, r) {
    var p = rrPath(layer.pathItems, x, y, w, h, r);
    if (fill) { p.filled = true; p.fillColor = fill; } else { p.filled = false; }
    if (stroke) { p.stroked = true; p.strokeColor = stroke; p.strokeWidth = sw || 1; } else { p.stroked = false; }
    return p;
  }

  function line(layer, x1, y1, x2, y2, color, w) {
    var p = layer.pathItems.add();
    p.setEntirePath([[x1, y1], [x2, y2]]);
    p.filled = false;
    p.stroked = true;
    p.strokeColor = color;
    p.strokeWidth = w;
    return p;
  }

  // Point text. opts: align ('left'|'right'|'center'), tracking, leading
  function text(layer, str, x, y, font, size, color, opts) {
    opts = opts || {};
    var tf = layer.textFrames.add();
    tf.contents = str;
    var ca = tf.textRange.characterAttributes;
    if (font) ca.textFont = font;
    ca.size = size;
    ca.fillColor = color;
    if (opts.tracking) ca.tracking = opts.tracking;
    if (opts.leading) { ca.autoLeading = false; ca.leading = opts.leading; }
    tf.top = y;
    if (opts.align === 'right') tf.left = x - tf.width;
    else if (opts.align === 'center') tf.left = x - tf.width / 2;
    else tf.left = x;
    return tf;
  }

  // Area text
  function para(layer, str, x, y, w, h, font, size, color, leading) {
    var r = layer.pathItems.rectangle(y, x, w, h);
    var tf = layer.textFrames.areaText(r);
    tf.contents = str;
    var ca = tf.textRange.characterAttributes;
    if (font) ca.textFont = font;
    ca.size = size;
    ca.fillColor = color;
    ca.autoLeading = false;
    ca.leading = leading || size * 1.4;
    return tf;
  }

  // Scale item to fit box, then center (or left align) it
  function fit(item, x, y, w, h, align) {
    var s = Math.min(w / item.width, h / item.height) * 100;
    item.resize(s, s, true, true, true, true, s);
    item.left = (align === 'left') ? x : x + (w - item.width) / 2;
    item.top = y - (h - item.height) / 2;
    return item;
  }

  function recolor(item, color) {
    var i, t = item.typename;
    if (t === 'GroupItem') {
      for (i = 0; i < item.pageItems.length; i++) recolor(item.pageItems[i], color);
    } else if (t === 'CompoundPathItem') {
      for (i = 0; i < item.pathItems.length; i++) recolor(item.pathItems[i], color);
    } else if (t === 'PathItem') {
      if (item.clipping) return;
      if (item.filled) item.fillColor = color;
      if (item.stroked) item.strokeColor = color;
    } else if (t === 'TextFrame') {
      item.textRange.characterAttributes.fillColor = color;
    }
  }

  function importLogo(layer, path) {
    var f = new File(path);
    if (!f.exists) throw new Error('Logo file not found: ' + path);
    var ext = path.split('.').pop().toLowerCase();
    var item = null;
    if (ext === 'ai' || ext === 'eps' || ext === 'svg' || ext === 'pdf') {
      try { item = layer.groupItems.createFromFile(f); } catch (e) { item = null; }
    }
    if (!item) {
      item = layer.placedItems.add();
      item.file = f;
    }
    return item;
  }

  function makeStyle(doc, name, font, size, lead, color) {
    try {
      var s;
      try { s = doc.paragraphStyles.getByName(name); } catch (e1) { s = doc.paragraphStyles.add(name); }
      var ca = s.characterAttributes;
      ca.textFont = font;
      ca.size = size;
      ca.autoLeading = false;
      ca.leading = lead;
      ca.fillColor = color;
      return s;
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------------
  // Fonts
  // ------------------------------------------------------------------
  function buildFontCache() {
    var list = [], n = app.textFonts.length;
    for (var i = 0; i < n; i++) {
      try {
        var f = app.textFonts[i];
        list.push({ label: f.family + ' ' + f.style, family: f.family, style: f.style, ps: f.name });
      } catch (e) { }
    }
    list.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
    return list;
  }

  function getFont(ps) {
    var tries = [ps, 'MyriadPro-Regular', 'ArialMT'];
    for (var i = 0; i < tries.length; i++) {
      try { if (tries[i]) return app.textFonts.getByName(tries[i]); } catch (e) { }
    }
    return app.textFonts[0];
  }

  // Styles of ps's family; when `only` (array of PostScript names) is given,
  // just those plus ps itself.
  function familyStyles(cache, ps, max, only) {
    var fam = null, i, j, out = [], allow = null;
    for (i = 0; i < cache.length; i++) if (cache[i].ps === ps) { fam = cache[i].family; break; }
    if (!fam) return out;
    if (only && only.length) {
      allow = {};
      allow[ps] = true;
      for (j = 0; j < only.length; j++) allow[only[j]] = true;
    }
    for (i = 0; i < cache.length && out.length < max; i++) {
      if (cache[i].family === fam && (!allow || allow[cache[i].ps])) {
        try { out.push({ style: cache[i].style, font: app.textFonts.getByName(cache[i].ps) }); } catch (e) { }
      }
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Prefs
  // ------------------------------------------------------------------
  function loadPrefs() {
    var d = {
      name: 'Brand Name', tagline: '', logoPath: '', logoRevPath: '',
      colorsText: 'Primary, #1F3A5F\rAccent, #E4572E\rSand, #F3E9DC\rCharcoal, #2B2B2B',
      hPs: '', bPs: '', sizeIdx: 0, modeIdx: 0, clearPct: '25',
      minSize: '120 px wide on screen, 1 in wide in print', sections: {}
    };
    try {
      if (PREFS_FILE.exists) {
        PREFS_FILE.encoding = 'UTF-8';
        PREFS_FILE.open('r');
        var o = eval(PREFS_FILE.read());
        PREFS_FILE.close();
        for (var k in o) if (o.hasOwnProperty(k)) d[k] = o[k];
      }
    } catch (e) { }
    return d;
  }

  function savePrefs(cfg) {
    try {
      PREFS_FILE.encoding = 'UTF-8';
      PREFS_FILE.open('w');
      PREFS_FILE.write(cfg.toSource());
      PREFS_FILE.close();
    } catch (e) { }
  }

  // ------------------------------------------------------------------
  // Sections
  // ------------------------------------------------------------------
  var SECTIONS = [
    { id: 'cover', title: 'Cover', toc: false, build: buildCover },
    { id: 'contents', title: 'Contents', toc: false, build: buildContents },
    { id: 'about', title: 'About the Brand', build: buildAbout },
    { id: 'logo', title: 'Primary Logo', build: buildLogo },
    { id: 'variations', title: 'Logo Variations', build: buildVariations,
      need: function (c) { return c.shapeSet.length > 1 || c.colorSet.length > 1 || !!c.smallPair; } },
    { id: 'mark', title: 'Logo Mark', build: buildMark, need: function (c) { return !!c.markPair; } },
    { id: 'clear', title: 'Clear Space and Minimum Size', build: buildClear },
    { id: 'misuse', title: 'Logo Misuse', build: buildMisuse },
    { id: 'palette', title: 'Color Palette', build: buildPalette },
    { id: 'tints', title: 'Color Tints', build: buildTints },
    { id: 'backgrounds', title: 'Backgrounds', build: buildBackgrounds, need: function (c) { return c.bgs.length > 0; } },
    { id: 'typeH', title: 'Headline Typeface', build: function (c, s) { buildTypeface(c, s, 'h'); } },
    { id: 'typeB', title: 'Body Typeface', build: function (c, s) { buildTypeface(c, s, 'b'); } },
    { id: 'hierarchy', title: 'Type Hierarchy', build: buildHierarchy },
    { id: 'closing', title: 'Contact', build: buildClosing }
  ];

  // ------------------------------------------------------------------
  // Logo contrast: pick backgrounds the logo actually reads on
  // ------------------------------------------------------------------
  function colorToRgb(c) {
    if (!c) return null;
    var t = c.typename;
    if (t === 'RGBColor') return [c.red, c.green, c.blue];
    if (t === 'CMYKColor') {
      try {
        var o = app.convertSampleColor(ImageColorSpace.CMYK, [c.cyan, c.magenta, c.yellow, c.black],
          ImageColorSpace.RGB, ColorConvertPurpose.defaultpurpose);
        return [o[0], o[1], o[2]];
      } catch (e) {
        var k = c.black / 100;
        return [255 * (1 - c.cyan / 100) * (1 - k), 255 * (1 - c.magenta / 100) * (1 - k), 255 * (1 - c.yellow / 100) * (1 - k)];
      }
    }
    if (t === 'GrayColor') { var v = 255 * (1 - c.gray / 100); return [v, v, v]; }
    if (t === 'SpotColor') {
      var b = colorToRgb(c.spot.color);
      if (!b) return null;
      var tt = c.tint / 100;
      return [255 - (255 - b[0]) * tt, 255 - (255 - b[1]) * tt, 255 - (255 - b[2]) * tt];
    }
    if (t === 'GradientColor') {
      var st = c.gradient.gradientStops;
      return st.length ? colorToRgb(st[0].color) : null;
    }
    return null;
  }

  // [{ rgb, w }] by visible area, largest first. null for raster logos.
  function logoProfile(item) {
    if (!item || item.typename !== 'GroupItem') return null;
    var list = [];
    function add(c, w) {
      var rgb = colorToRgb(c);
      if (!rgb || !(w > 0)) return;
      for (var i = 0; i < list.length; i++) {
        var q = list[i].rgb;
        if (Math.abs(q[0] - rgb[0]) + Math.abs(q[1] - rgb[1]) + Math.abs(q[2] - rgb[2]) < 6) { list[i].w += w; return; }
      }
      list.push({ rgb: rgb, w: w });
    }
    function walk(it) {
      var i, t = it.typename;
      try {
        if (t === 'GroupItem') { for (i = 0; i < it.pageItems.length; i++) walk(it.pageItems[i]); }
        else if (t === 'CompoundPathItem') {
          var a = 0, first = it.pathItems.length ? it.pathItems[0] : null;
          for (i = 0; i < it.pathItems.length; i++) a += Math.abs(it.pathItems[i].area);
          if (first && first.filled) add(first.fillColor, a);
          if (first && first.stroked) add(first.strokeColor, first.length * first.strokeWidth);
        } else if (t === 'PathItem') {
          if (it.clipping) return;
          if (it.filled) add(it.fillColor, Math.abs(it.area));
          if (it.stroked) add(it.strokeColor, it.length * it.strokeWidth);
        } else if (t === 'TextFrame') {
          add(it.textRange.characterAttributes.fillColor, it.width * it.height * 0.4);
        }
      } catch (e) { }
    }
    walk(item);
    if (!list.length) return null;
    list.sort(function (a, b) { return b.w - a.w; });
    return list;
  }

  function relLum(rgb) {
    var c = [];
    for (var i = 0; i < 3; i++) {
      var v = rgb[i] / 255;
      c.push(v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    }
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    var la = relLum(a), lb = relLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  // Share of the logo's area (0..1) that has at least 3:1 contrast with bg.
  // Returns -1 when unknown (raster logo).
  function logoScore(profile, bgRgb) {
    if (!profile) return -1;
    var tot = 0, good = 0;
    for (var i = 0; i < profile.length; i++) {
      tot += profile[i].w;
      if (contrastRatio(profile[i].rgb, bgRgb) >= 3) good += profile[i].w;
    }
    return tot ? good / tot : -1;
  }

  var READS_WELL = 0.6;
  // Lower bar for display panels: an outline or shadow covering 5% of the
  // logo is enough to define it (Oz's shadow is ~11%). All-light artwork
  // (Percy: yellow and white) scores 0 and gets a dark panel.
  var LEGIBLE = 0.05;
  var LIGHT_PANEL = [242, 242, 242];

  // Background for a panel that shows a logo as-is: light gray when the logo
  // can be read on it, otherwise the brand's dark color.
  function tileBg(ctx, pair) {
    pair = pair || ctx.primary;
    var n = logoScore(pair.prof, LIGHT_PANEL);
    if (n < 0 || n >= LEGIBLE) return { fill: ctx.panelC, rgb: LIGHT_PANEL, dark: false, text: ctx.mutedC };
    return { fill: ctx.inkC, rgb: ctx.inkRgb, dark: true, text: ctx.paperC };
  }


  // Which logo version to use on a background: { rev, score }
  // pair: { logo, rev, prof, revProf } (defaults to the primary logo)
  function logoFor(ctx, bgRgb, pair) {
    pair = pair || ctx.primary;
    var n = logoScore(pair.prof, bgRgb);
    var r = pair.rev ? logoScore(pair.revProf, bgRgb) : -2;
    if (n < 0) {
      // Unknown full-color score: use white only on dark backgrounds where it reads
      var dark = luminance(bgRgb) < 0.55;
      return { rev: !!pair.rev && dark && (r < 0 || r >= READS_WELL), score: r >= 0 && dark ? r : -1 };
    }
    // Prefer the full-color logo whenever it reads; white only as a fallback
    if (n >= READS_WELL) return { rev: false, score: n };
    if (r >= READS_WELL) return { rev: true, score: r };
    return n >= r ? { rev: false, score: n } : { rev: true, score: r };
  }

  // Background for the cover and the "on brand color" panel: the primary if the
  // logo reads on it, otherwise the next brand color that works, otherwise ink.
  function brandBackdrop(ctx) {
    var best = null, i, c, pick;
    for (i = 0; i < ctx.colors.length; i++) {
      c = ctx.colors[i];
      if (i > 0 && c.lum > 0.85) continue;   // skip near-whites after the primary
      pick = logoFor(ctx, c.rgb);
      if (pick.score < 0 && i === 0) return { color: c, rev: pick.rev, note: '' };
      if (pick.score >= READS_WELL) {
        return { color: c, rev: pick.rev, note: i === 0 ? '' : 'logo lacks contrast on ' + ctx.colors[0].name };
      }
      if (!best || pick.score > best.score) best = { color: c, rev: pick.rev, score: pick.score };
    }
    var ink = { name: 'Ink', rgb: ctx.inkRgb, spot: ctx.inkSpot, dark: true, lum: luminance(ctx.inkRgb) };
    pick = logoFor(ctx, ctx.inkRgb);
    if (pick.score >= READS_WELL || !best) return { color: ink, rev: pick.rev, note: 'logo lacks contrast on the brand colors' };
    return { color: best.color, rev: best.rev, note: '' };
  }

  function placeLogo(ctx, onDark, pair) {
    pair = pair || ctx.primary;
    var src = (onDark && pair.rev) ? pair.rev : pair.logo;
    return src.duplicate(ctx.layer, ElementPlacement.PLACEATBEGINNING);
  }

  // Place an imported background item to cover a box, clipped to it.
  function placeCover(ctx, src, x, y, w, h, r) {
    var g = ctx.layer.groupItems.add();
    var it = src.duplicate(g, ElementPlacement.PLACEATEND);
    var s = Math.max(w / it.width, h / it.height) * 100;
    it.resize(s, s, true, true, true, true, s);
    it.left = x + (w - it.width) / 2;
    it.top = y - (h - it.height) / 2;
    rrPath(g.pathItems, x, y, w, h, r);   // created on top = clipping path
    g.clipped = true;
    return g;
  }

  // Average color of a background: weighted vector colors, or the panel's
  // measurement for images.
  function avgRgb(profile, fallback) {
    if (!profile) return fallback || null;
    var t = 0, r = 0, g = 0, b = 0;
    for (var i = 0; i < profile.length; i++) {
      var w = profile[i].w; t += w;
      r += profile[i].rgb[0] * w; g += profile[i].rgb[1] * w; b += profile[i].rgb[2] * w;
    }
    return t ? [r / t, g / t, b / t] : (fallback || null);
  }

  function chrome(ctx, title) {
    var k = ctx.k, L = ctx.L, R = ctx.R, T = ctx.T, B = ctx.B, M = ctx.M;
    var hy = T - M * 0.55;
    text(ctx.layer, ctx.brand.toUpperCase(), L + M, hy, ctx.fb, 7.5 * k, ctx.mutedC, { tracking: 120 });
    text(ctx.layer, 'BRAND GUIDELINES', R - M, hy, ctx.fb, 7.5 * k, ctx.mutedC, { tracking: 120, align: 'right' });
    line(ctx.layer, L + M, hy - 16 * k, R - M, hy - 16 * k, ctx.ruleC, 0.5 * k);
    text(ctx.layer, title, L + M, T - 58 * k, ctx.fh, 26 * k, ctx.inkC);
    text(ctx.layer, pad(ctx.pageNum), R - M, B + M * 0.5 + 8 * k, ctx.fb, 8 * k, ctx.mutedC, { align: 'right' });
  }

  function buildCover(ctx) {
    var k = ctx.k, L = ctx.L, T = ctx.T, B = ctx.B, R = ctx.R, M = ctx.M;
    var cp = ctx.coverPair, fg, rev;
    var bgc = ctx.coverBg;
    if (bgc) {
      placeCover(ctx, bgc.item, L, T, ctx.W, ctx.H, 0);
      fg = luminance(bgc.rgb) < 0.55 ? ctx.paperC : ctx.inkC;
      rev = logoFor(ctx, bgc.rgb, cp).rev;
    } else {
      var bd = ctx.backdrop, p = bd.color;
      rect(ctx.layer, L, T, ctx.W, ctx.H, tint(p.spot, 100), null, 0, 0);
      fg = p.dark ? ctx.paperC : ctx.inkC;
      rev = logoFor(ctx, p.rgb, cp).rev;
    }
    fit(placeLogo(ctx, rev, cp), L + M, T - M * 1.2, ctx.W * 0.42, ctx.H * 0.3, 'left');
    // "<Brand> Brand Guidelines", shrunk to fit the page width if the name is long
    var title = text(ctx.layer, (ctx.brand ? ctx.brand + ' ' : '') + 'Brand Guidelines', L + M, B + M + 70 * k, ctx.fh, 44 * k, fg);
    var maxW = ctx.W - 2 * M;
    if (title.width > maxW) {
      var bottom0 = title.top - title.height;
      title.textRange.characterAttributes.size = 44 * k * maxW / title.width;
      title.top = bottom0 + title.height;   // keep it sitting on the same line
      title.left = L + M;
    }
    if (ctx.tagline) text(ctx.layer, ctx.tagline, L + M, B + M + 18 * k, ctx.fb, 13 * k, fg);
    text(ctx.layer, 'Version 1.0  |  ' + ctx.dateStr, R - M, B + M + 14 * k, ctx.fb, 8 * k, fg, { align: 'right' });
  }

  function buildContents(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, n = ctx.toc.length;
    var half = Math.ceil(n / 2);
    var colW = ctx.cw / 2;
    var rowH = Math.min(ctx.ch / half, 52 * k);
    for (var i = 0; i < n; i++) {
      var col = i < half ? 0 : 1, r = i < half ? i : i - half;
      var x = ctx.cx + col * colW, y = ctx.cy - r * rowH;
      text(ctx.layer, pad(ctx.toc[i].num), x, y, ctx.fb, 10 * k, ctx.mutedC);
      text(ctx.layer, ctx.toc[i].title, x + 36 * k, y + 3 * k, ctx.fh, 18 * k, ctx.inkC);
      line(ctx.layer, x, y - rowH + 12 * k, x + colW - 24 * k, y - rowH + 12 * k, ctx.ruleC, 0.5 * k);
    }
  }

  function buildAbout(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, y = ctx.cy;
    if (ctx.tagline) {
      para(ctx.layer, ctx.tagline, ctx.cx, y, ctx.cw * 0.8, 80 * k, ctx.fh, 30 * k, ctx.accentC, 36 * k);
      y -= 110 * k;
    }
    var cols = [
      ['MISSION', 'Replace with one or two sentences on why the brand exists and who it serves.'],
      ['VISION', 'Replace with the future the brand is working toward and the change it wants to see.'],
      ['VALUES', 'Name three to five values. Give each a short line on what it looks like in practice.']
    ];
    var g = 28 * k, w = (ctx.cw - 2 * g) / 3;
    for (var i = 0; i < 3; i++) {
      var x = ctx.cx + i * (w + g);
      line(ctx.layer, x, y, x + w, y, ctx.accentC, 2 * k);
      text(ctx.layer, cols[i][0], x, y - 14 * k, ctx.fb, 8 * k, ctx.mutedC, { tracking: 150 });
      para(ctx.layer, cols[i][1], x, y - 36 * k, w, Math.max(60 * k, y - 36 * k - ctx.cb), ctx.fb, 11 * k, ctx.inkC, 16 * k);
    }
  }

  function buildLogo(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, g = 18 * k;
    var bw = ctx.cw * 0.6, x = ctx.cx, y = ctx.cy, h = ctx.ch;
    var tb = tileBg(ctx);
    rect(ctx.layer, x, y, bw, h, tb.fill);
    fit(placeLogo(ctx, logoFor(ctx, tb.rgb).rev), x + bw * 0.18, y - h * 0.2, bw * 0.64, h * 0.6);
    text(ctx.layer, tb.dark ? 'Primary logo' : 'On light backgrounds', x + 14 * k, y - h + 24 * k, ctx.fb, 8 * k, tb.text);

    var rx = x + bw + g, rw = ctx.cw - bw - g, ph = (h - g) / 2;
    rect(ctx.layer, rx, y, rw, ph, ctx.inkC);
    fit(placeLogo(ctx, logoFor(ctx, ctx.inkRgb).rev), rx + rw * 0.18, y - ph * 0.22, rw * 0.64, ph * 0.56);
    text(ctx.layer, 'On dark backgrounds', rx + 14 * k, y - ph + 24 * k, ctx.fb, 8 * k, ctx.paperC);

    var bd = ctx.backdrop, p = bd.color, y2 = y - ph - g;
    rect(ctx.layer, rx, y2, rw, ph, tint(p.spot, 100));
    fit(placeLogo(ctx, bd.rev), rx + rw * 0.18, y2 - ph * 0.22, rw * 0.64, ph * 0.56);
    text(ctx.layer, 'On ' + p.name, rx + 14 * k, y2 - ph + 24 * k, ctx.fb, 8 * k, p.dark ? ctx.paperC : ctx.inkC);
  }


  // Box proportions for a logo: its own aspect ratio plus padding, clamped.
  function boxRatio(item) {
    var r = item.width / item.height;
    return clamp((r + 0.4) / 1.4, 0.5, 3.2);
  }

  // One row of boxes sharing a height that fits both the width and maxH.
  function rowHeight(ratios, avail, maxH, g) {
    var sum = 0;
    for (var i = 0; i < ratios.length; i++) sum += ratios[i];
    return Math.min(maxH, (avail - g * (ratios.length - 1)) / sum);
  }

  function logoTile(ctx, item, prof, rev, x, y, w, h, darkOverride) {
    var tb = darkOverride ? { fill: ctx.inkC } : tileBg(ctx, { prof: prof });
    rect(ctx.layer, x, y, w, h, tb.fill);
    var m = Math.min(w, h) * 0.16;
    fit(item.duplicate(ctx.layer, ElementPlacement.PLACEATBEGINNING), x + m, y - m, w - 2 * m, h - 2 * m);
  }

  var SHAPE_NOTE = {
    primary: 'Primary logo. Use it whenever it fits.',
    wide: 'Wide. For headers, banners and other wide spaces.',
    square: 'Square. For compact spaces such as social avatars.',
    tall: 'Tall. For narrow, vertical spaces.',
    small: 'Small use only. For favicons, social icons and other tiny spaces.'
  };

  function buildVariations(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, g = 16 * k, capH = 52 * k, i;

    // Primary first, then the other shapes (wide, square, tall)
    var list = [];
    for (i = 0; i < ctx.shapeSet.length; i++) if (ctx.shapeSet[i].pair === ctx.primary) list.push(ctx.shapeSet[i]);
    for (i = 0; i < ctx.shapeSet.length; i++) if (ctx.shapeSet[i].pair !== ctx.primary) list.push(ctx.shapeSet[i]);
    if (ctx.smallPair) list.push({ shape: 'small', pair: ctx.smallPair });

    // Color versions other than the primary's own (already shown above)
    var colors = ctx.colorSet.slice(1);
    var topMax = colors.length ? ctx.ch * 0.55 - capH : ctx.ch - capH;

    var ratios = [];
    for (i = 0; i < list.length; i++) ratios.push(boxRatio(list[i].pair.logo));
    var h = rowHeight(ratios, ctx.cw, topMax, g), x = ctx.cx;
    for (i = 0; i < list.length; i++) {
      var e = list[i], w = ratios[i] * h;
      var tb = tileBg(ctx, e.pair);
      rect(ctx.layer, x, ctx.cy, w, h, tb.fill);
      var m = Math.min(w, h) * 0.16;
      fit(placeLogo(ctx, logoFor(ctx, tb.rgb, e.pair).rev, e.pair), x + m, ctx.cy - m, w - 2 * m, h - 2 * m);
      para(ctx.layer, SHAPE_NOTE[e.pair === ctx.primary ? 'primary' : e.shape], x, ctx.cy - h - 8 * k,
        Math.max(w, 110 * k), 48 * k, ctx.fb, 8.5 * k, ctx.inkC, 12 * k);
      x += w + g;
    }
    if (!colors.length) return;

    var cy2 = ctx.cy - h - capH - 12 * k;
    text(ctx.layer, 'COLOR VERSIONS', ctx.cx, cy2 + 16 * k, ctx.fb, 8 * k, ctx.mutedC, { tracking: 150 });
    var cr = boxRatio(ctx.primary.logo), cratios = [];
    for (i = 0; i < colors.length; i++) cratios.push(cr);
    var h2 = rowHeight(cratios, ctx.cw, cy2 - ctx.cb - 24 * k, g), x2 = ctx.cx;
    for (i = 0; i < colors.length; i++) {
      var cv = colors[i], w2 = cr * h2;
      logoTile(ctx, cv.item, cv.prof || null, false, x2, cy2, w2, h2, cv.color === 'white');
      text(ctx.layer, { full: 'Full color', one: 'One color', white: 'White' }[cv.color], x2, cy2 - h2 - 9 * k, ctx.fb, 8.5 * k, ctx.inkC);
      x2 += w2 + g;
    }
  }

  function buildMark(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, g = 18 * k, w = (ctx.cw - g) / 2, h = ctx.ch - 70 * k, y = ctx.cy;
    var mtb = tileBg(ctx, ctx.markPair);
    rect(ctx.layer, ctx.cx, y, w, h, mtb.fill);
    fit(placeLogo(ctx, logoFor(ctx, mtb.rgb, ctx.markPair).rev, ctx.markPair), ctx.cx + w * 0.3, y - h * 0.2, w * 0.4, h * 0.6);
    text(ctx.layer, 'Mark alone', ctx.cx, y - h - 9 * k, ctx.fh, 12 * k, ctx.inkC);
    var x2 = ctx.cx + w + g;
    var ptb = tileBg(ctx);
    rect(ctx.layer, x2, y, w, h, ptb.fill);
    fit(placeLogo(ctx, logoFor(ctx, ptb.rgb).rev), x2 + w * 0.15, y - h * 0.2, w * 0.7, h * 0.6);
    text(ctx.layer, 'Mark with words', x2, y - h - 9 * k, ctx.fh, 12 * k, ctx.inkC);
    para(ctx.layer, 'Use the mark alone where space is tight or the brand is already established, such as app icons, social avatars and favicons. Everywhere else, use the mark with words.',
      ctx.cx, y - h - 30 * k, w, 40 * k, ctx.fb, 9 * k, ctx.mutedC, 13 * k);
    para(ctx.layer, 'Never separate, rearrange or resize the parts of the mark with words.',
      x2, y - h - 30 * k, w, 40 * k, ctx.fb, 9 * k, ctx.mutedC, 13 * k);
  }

  function buildBackgrounds(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, g = 16 * k, list = ctx.bgs, n = list.length;
    var tw = (ctx.cw - (n - 1) * g) / n, h = ctx.ch - 40 * k;
    for (var i = 0; i < n; i++) {
      var b = list[i], x = ctx.cx + i * (tw + g), y = ctx.cy;
      placeCover(ctx, b.item, x, y, tw, h);
      var pick = logoFor(ctx, b.rgb);
      fit(placeLogo(ctx, pick.rev), x + tw * 0.2, y - h * 0.25, tw * 0.6, h * 0.5);
      text(ctx.layer, b.name, x, y - h - 9 * k, ctx.fh, 11 * k, ctx.inkC);
      if (pick.score >= 0 && pick.score < READS_WELL) {
        text(ctx.layer, 'Low contrast: place the logo on a solid panel here', x, y - h - 25 * k, ctx.fb, 8 * k, ctx.redC);
      }
    }
  }

  // Diagonal lines filling a rectangle, clipped to it. Lines sit on a shared
  // grid (x + y = c) so adjacent rectangles join seamlessly.
  function hatchRect(parent, x, y, w, h, color, step, lw) {
    var g = parent.groupItems.add();
    var c0 = Math.floor((x + y - h) / step) * step;
    for (var c = c0; c <= x + w + y + step; c += step) {
      var p = g.pathItems.add();
      p.setEntirePath([[c - y, y], [c - y + h, y - h]]);
      p.filled = false;
      p.stroked = true;
      p.strokeColor = color;
      p.strokeWidth = lw;
    }
    g.pathItems.rectangle(y, x, w, h);   // on top = clipping path
    g.clipped = true;
    return g;
  }

  function buildClear(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, pw = ctx.cw * 0.6, x = ctx.cx, y = ctx.cy, h = ctx.ch;
    var tb = tileBg(ctx), rv = logoFor(ctx, tb.rgb).rev;
    rect(ctx.layer, x, y, pw, h, tb.fill);
    var l = fit(placeLogo(ctx, rv), x + pw * 0.2, y - h * 0.3, pw * 0.6, h * 0.4);
    var X = l.height * ctx.clearPct / 100;

    // Clear space: diagonal hatching in a band X wide around the logo, white or
    // black at 50% depending on the panel, with solid edges and X markers.
    var hc = docColor(tb.dark ? [255, 255, 255] : [0, 0, 0]);
    var hg = ctx.layer.groupItems.add();
    var ox = l.left - X, oy = l.top + X, ow = l.width + 2 * X, oh = l.height + 2 * X;
    var step = Math.max(3 * k, X / 5), lw = 0.6 * k;
    hatchRect(hg, ox, oy, ow, X, hc, step, lw);                         // top
    hatchRect(hg, ox, l.top - l.height, ow, X, hc, step, lw);           // bottom
    hatchRect(hg, ox, l.top, X, l.height, hc, step, lw);                // left
    hatchRect(hg, l.left + l.width, l.top, X, l.height, hc, step, lw);  // right
    rect(hg, ox, oy, ow, oh, null, hc, lw, 0);
    rect(hg, l.left, l.top, l.width, l.height, null, hc, lw, 0);
    hg.opacity = 50;

    var corners = [[ox, oy], [l.left + l.width, oy]];
    for (var i = 0; i < 2; i++) {
      rect(ctx.layer, corners[i][0], corners[i][1], X, X, tb.fill, hc, lw, 0);
      var t = text(ctx.layer, 'X', 0, 0, ctx.fb, clamp(X * 0.45, 4, 11 * k), hc);
      t.left = corners[i][0] + (X - t.width) / 2;
      t.top = corners[i][1] - (X - t.height) / 2;
    }

    var rx = x + pw + 28 * k, rw = ctx.cw - pw - 28 * k;
    text(ctx.layer, 'Clear space', rx, y, ctx.fh, 15 * k, ctx.inkC);
    para(ctx.layer, 'Keep a clear space of X on all sides of the logo, where X equals ' + ctx.clearPct +
      '% of the logo height. No text, imagery or edges should enter this area.',
      rx, y - 28 * k, rw, 100 * k, ctx.fb, 10 * k, ctx.inkC, 15 * k);
    text(ctx.layer, 'Minimum size', rx, y - 150 * k, ctx.fh, 15 * k, ctx.inkC);
    para(ctx.layer, 'Never reproduce the logo smaller than ' + ctx.minSize + '.',
      rx, y - 178 * k, rw, 60 * k, ctx.fb, 10 * k, ctx.inkC, 15 * k);
    // Minimum size samples, drawn at the sizes typed in (actual size when they fit)
    var sp = ctx.smallPair || ctx.primary, stb = tileBg(ctx, sp), srv = logoFor(ctx, stb.rgb, sp).rev;
    var sizes = parseMinSizes(ctx.minSize);
    var top0 = y - 246 * k, sx = rx, sy = top0, rowH = 0, gap = 22 * k;
    var maxH = Math.max(40 * k, top0 - ctx.cb - 20 * k);
    if (!sizes.length) sizes = [{ pts: 0, label: '', tall: false }];
    for (var si = 0; si < sizes.length; si++) {
      var sz = sizes[si], mini = placeLogo(ctx, srv, sp);
      var sc = sz.pts ? (sz.tall ? sz.pts / mini.height : sz.pts / mini.width) : (20 * k / mini.height);
      var fitF = Math.min(1, (rw * 0.9) / (mini.width * sc), maxH / (mini.height * sc));
      sc *= fitF;
      mini.resize(sc * 100, sc * 100, true, true, true, true, sc * 100);
      if (sx > rx && sx + mini.width > rx + rw) { sx = rx; sy -= rowH + 24 * k; rowH = 0; }
      mini.left = sx;
      mini.top = sy;
      if (stb.dark) {
        var pad = 6 * k;
        var bgr = rect(ctx.layer, mini.left - pad, mini.top + pad, mini.width + 2 * pad, mini.height + 2 * pad, stb.fill);
        bgr.zOrder(ZOrderMethod.SENDBACKWARD);
      }
      if (sz.label) {
        text(ctx.layer, sz.label + (fitF < 0.999 ? ' (scaled to fit)' : ' (actual size)') + (ctx.smallPair ? ', small-use logo' : ''),
          sx, sy - mini.height - (stb.dark ? 12 : 6) * k, ctx.fb, 7.5 * k, ctx.mutedC);
      }
      rowH = Math.max(rowH, mini.height + 14 * k);
      sx += mini.width + gap;
    }
  }

  // "120 px wide on screen, 1 in wide in print" -> up to two sizes in points.
  // px are treated as points (Illustrator's 72 ppi); "tall"/"high" means height.
  function parseMinSizes(str) {
    var re = /(\d+(?:\.\d+)?)\s*(px|pt|inches|inch|in|mm|cm)\b(\s*(wide|width|tall|high|height))?/gi;
    var per = { px: 1, pt: 1, 'in': 72, inch: 72, inches: 72, mm: 72 / 25.4, cm: 72 / 2.54 };
    var out = [], m;
    while ((m = re.exec(String(str || ''))) && out.length < 2) {
      var u = m[2].toLowerCase();
      out.push({
        pts: parseFloat(m[1]) * per[u],
        label: m[1] + ' ' + (u === 'inch' || u === 'inches' ? 'in' : u) + (m[4] && /tall|high|height/i.test(m[4]) ? ' tall' : ' wide'),
        tall: !!(m[4] && /tall|high|height/i.test(m[4]))
      });
    }
    return out;
  }

  function buildMisuse(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, gx = 16 * k, capH = 26 * k;
    var tw = (ctx.cw - 2 * gx) / 3, th = (ctx.ch - 2 * capH - gx) / 2;
    var mt = tileBg(ctx);
    for (var i = 0; i < 6; i++) {
      var col = i % 3, row = Math.floor(i / 3);
      var x = ctx.cx + col * (tw + gx), y = ctx.cy - row * (th + capH + gx);
      rect(ctx.layer, x, y, tw, th, mt.fill);
      var bx = x + tw * 0.2, by = y - th * 0.22, bw = tw * 0.6, bh = th * 0.56;
      var label = '', l, s;
      if (i === 0) {
        l = fit(placeLogo(ctx, false), bx, by, bw, bh);
        l.resize(135, 70, true, true, true, true, 100);
        label = 'Don\'t stretch or squash the logo';
      } else if (i === 1) {
        l = placeLogo(ctx, false);
        l.rotate(18);
        fit(l, bx, by, bw, bh);
        label = 'Don\'t rotate the logo';
      } else if (i === 2) {
        l = fit(placeLogo(ctx, false), bx, by, bw, bh);
        if (ctx.isVector) { recolor(l, docColor([118, 200, 40])); label = 'Don\'t change the logo colors'; }
        else { l.opacity = 35; label = 'Don\'t alter the logo transparency'; }
      } else if (i === 3) {
        var n = 8, sw = tw / n;
        var sg = ctx.layer.groupItems.add();
        for (var j = 0; j < n; j++) {
          rect(sg, x + j * sw, y, sw, th, tint(ctx.colors[j % ctx.colors.length].spot, j % 2 ? 100 : 55), null, 0, 0);
        }
        rrPath(sg.pathItems, x, y, tw, th);
        sg.clipped = true;
        fit(placeLogo(ctx, false), bx, by, bw, bh);
        label = 'Don\'t place on busy backgrounds';
      } else if (i === 4) {
        l = fit(placeLogo(ctx, false), x + tw * 0.1, by, tw * 0.42, bh, 'left');
        var sz = clamp(l.height * 0.55, 6, 16 * k);
        var t = text(ctx.layer, 'Headline', l.left + l.width + 2 * k, 0, ctx.fh, sz, mt.dark ? ctx.paperC : ctx.inkC);
        t.top = l.top - (l.height - t.height) / 2;
        label = 'Don\'t crowd the logo';
      } else {
        s = fit(placeLogo(ctx, false), bx, by, bw, bh);
        if (ctx.isVector) recolor(s, docColor(mt.dark ? [255, 255, 255] : [0, 0, 0]));
        s.opacity = 30;
        s.translate(5 * k, -5 * k);
        fit(placeLogo(ctx, false), bx, by, bw, bh);
        label = 'Don\'t add shadows or effects';
      }
      noIcon(ctx, x + tw - 26 * k, y - 8 * k);
      text(ctx.layer, label, x, y - th - 9 * k, ctx.fb, 9 * k, ctx.inkC);
    }
  }

  function noIcon(ctx, x, y) {
    var r = 8 * ctx.k, c = 0.7071 * r;
    var e = ctx.layer.pathItems.ellipse(y, x, 2 * r, 2 * r);
    e.filled = true; e.fillColor = docColor([255, 255, 255]);
    e.stroked = true; e.strokeColor = ctx.redC; e.strokeWidth = 1.6 * ctx.k;
    line(ctx.layer, x + r - c, y - r + c, x + r + c, y - r - c, ctx.redC, 1.6 * ctx.k);
  }

  function buildPalette(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, n = ctx.colors.length, g = 14 * k;
    var perRow = n <= 6 ? n : Math.ceil(n / 2), rows = Math.ceil(n / perRow);
    var cw = (ctx.cw - (perRow - 1) * g) / perRow, chh = (ctx.ch - (rows - 1) * g) / rows;
    for (var i = 0; i < n; i++) {
      var c = ctx.colors[i], col = i % perRow, row = Math.floor(i / perRow);
      var x = ctx.cx + col * (cw + g), y = ctx.cy - row * (chh + g), bh = chh * 0.56;
      rect(ctx.layer, x, y, cw, bh, tint(c.spot, 100), c.lum > 0.9 ? ctx.ruleC : null, 0.5 * k);
      text(ctx.layer, c.name, x, y - bh - 10 * k, ctx.fh, 13 * k, ctx.inkC);
      var cm = rgbToCmyk(c.rgb);
      text(ctx.layer, 'HEX   ' + c.hex + '\rRGB   ' + c.rgb.join(' ') + '\rCMYK  ' + cm.join(' '),
        x, y - bh - 32 * k, ctx.fb, 8.5 * k, ctx.mutedC, { leading: 12 * k });
    }
  }

  function buildTints(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, n = ctx.colors.length, tints = [100, 80, 60, 40, 20];
    var labelW = 110 * k, g = 6 * k, rg = 8 * k;
    var rowH = Math.min((ctx.ch - (n - 1) * rg) / n, 70 * k);
    var bw = (ctx.cw - labelW - 4 * g) / 5;
    for (var i = 0; i < n; i++) {
      var c = ctx.colors[i], y = ctx.cy - i * (rowH + rg);
      text(ctx.layer, c.name, ctx.cx, y - 4 * k, ctx.fh, 12 * k, ctx.inkC);
      for (var j = 0; j < 5; j++) {
        var x = ctx.cx + labelW + j * (bw + g), t = tints[j];
        rect(ctx.layer, x, y, bw, rowH, tint(c.spot, t), (c.lum > 0.9 || t <= 20) ? ctx.ruleC : null, 0.5 * k);
        var mix = [255 - (255 - c.rgb[0]) * t / 100, 255 - (255 - c.rgb[1]) * t / 100, 255 - (255 - c.rgb[2]) * t / 100];
        text(ctx.layer, t + '%', x + 6 * k, y - rowH + 14 * k, ctx.fb, 7.5 * k,
          luminance(mix) < 0.55 ? ctx.paperC : ctx.inkC);
      }
    }
  }

  function buildTypeface(ctx, sec, role) {
    chrome(ctx, sec.title);
    var k = ctx.k, f = role === 'h' ? ctx.fh : ctx.fb, styles = role === 'h' ? ctx.hStyles : ctx.bStyles;
    var y = ctx.cy, lw = ctx.cw * 0.44;
    text(ctx.layer, 'Aa', ctx.cx, y, f, 150 * k, ctx.inkC);
    text(ctx.layer, f.family, ctx.cx, y - 200 * k, f, 22 * k, ctx.inkC);
    text(ctx.layer, role === 'h' ? 'HEADLINE TYPEFACE' : 'BODY TYPEFACE', ctx.cx, y - 232 * k, ctx.fb, 8 * k, ctx.mutedC, { tracking: 150 });
    text(ctx.layer, 'Source: [add license or download link]', ctx.cx, y - 250 * k, ctx.fb, 8 * k, ctx.mutedC);

    var rx = ctx.cx + lw + 24 * k, rw = ctx.cw - lw - 24 * k;
    para(ctx.layer, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\rabcdefghijklmnopqrstuvwxyz\r0123456789 !?&@#$%(.,;:)',
      rx, y, rw, 110 * k, f, 15 * k, ctx.inkC, 22 * k);
    text(ctx.layer, 'AVAILABLE STYLES', rx, y - 130 * k, ctx.fb, 8 * k, ctx.mutedC, { tracking: 150 });
    var room = y - 150 * k - ctx.cb, step = Math.min(21 * k, room / Math.max(styles.length, 1));
    var size = Math.min(13 * k, step * 0.62);
    for (var i = 0; i < styles.length; i++) {
      text(ctx.layer, styles[i].style, rx, y - 150 * k - i * step, styles[i].font, size, ctx.inkC);
    }
  }

  function buildHierarchy(ctx, sec) {
    chrome(ctx, sec.title);
    var k = ctx.k, y = ctx.cy, lx = ctx.cx, sx = ctx.cx + 150 * k;
    var specs = [
      { name: 'H1', f: ctx.fh, s: 40, l: 44, t: 'Headlines lead the way' },
      { name: 'H2', f: ctx.fh, s: 28, l: 32, t: 'Section titles set the pace' },
      { name: 'H3', f: ctx.fh, s: 19, l: 24, t: 'Subheads organize the details' },
      { name: 'Body', f: ctx.fb, s: 11, l: 16, area: true,
        t: 'Body copy carries most of the message. Set it in comfortable lines of 45 to 75 characters with generous leading, so long passages stay easy to read.' },
      { name: 'Caption', f: ctx.fb, s: 8, l: 11, t: 'Captions and fine print use the smallest size in the system.' }
    ];
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i], size = Math.round(sp.s * k), lead = Math.round(sp.l * k);
      text(ctx.layer, sp.name + '\r' + sp.f.family + ' ' + sp.f.style + '\r' + size + ' / ' + lead + ' pt',
        lx, y, ctx.fb, 8 * k, ctx.mutedC, { leading: 11 * k });
      var tf;
      if (sp.area) tf = para(ctx.layer, sp.t, sx, y, Math.min(ctx.cw - 150 * k, 380 * k), lead * 3.4, sp.f, size, ctx.inkC, lead);
      else tf = text(ctx.layer, sp.t, sx, y, sp.f, size, ctx.inkC, { leading: lead });
      var st = makeStyle(ctx.doc, ctx.brand + ' ' + sp.name, sp.f, size, lead, ctx.inkC);
      if (st) { try { st.applyTo(tf.textRange, true); } catch (e) { } }
      y -= Math.max(tf.height, 36 * k) + 20 * k;
    }
  }

  function buildClosing(ctx) {
    var k = ctx.k, L = ctx.L, T = ctx.T, W = ctx.W, H = ctx.H, B = ctx.B, M = ctx.M, cxm = L + W / 2;
    rect(ctx.layer, L, T, W, H, ctx.inkC, null, 0, 0);
    fit(placeLogo(ctx, logoFor(ctx, ctx.inkRgb).rev), L + W * 0.3125, T - H * 0.1725, W * 0.375, H * 0.275);
    if (ctx.email) {
      text(ctx.layer, 'Questions about the brand?', cxm, T - H * 0.56, ctx.fh, 26 * k, ctx.paperC, { align: 'center' });
      var t = text(ctx.layer, ctx.email, cxm, T - H * 0.56 - 46 * k, ctx.fb, 12 * k, ctx.paperC, { align: 'center' });
      t.opacity = 75;
    } else {
      text(ctx.layer, 'Thank You', cxm, T - H * 0.56, ctx.fh, 34 * k, ctx.paperC, { align: 'center' });
    }
    var f = text(ctx.layer, 'Version 1.0  |  ' + ctx.dateStr, cxm, B + M + 10 * k, ctx.fb, 8 * k, ctx.paperC, { align: 'center' });
    f.opacity = 60;
  }

  function parseColors(txt) {
    var lines = String(txt).split(/[\r\n]+/), out = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = trim(lines[i]);
      if (!ln) continue;
      var m = ln.match(/#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/);
      if (!m) continue;
      var rgb = hexToRgb(m[1]);
      if (!rgb) continue;
      var name = trim(ln.substr(0, ln.length - m[0].length)).replace(/[,:;\-\s]+$/, '');
      out.push({ name: name || ('Color ' + (out.length + 1)), rgb: rgb, hex: rgbToHex(rgb) });
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Build
  // ------------------------------------------------------------------
  // Colors the panel measured for image logos: [[r,g,b,weight], ...] -> profile
  function cfgProfile(e) {
    if (!e || !e.colors || !e.colors.length) return null;
    var out = [];
    for (var i = 0; i < e.colors.length; i++) {
      var c = e.colors[i];
      out.push({ rgb: [c[0], c[1], c[2]], w: c[3] });
    }
    return out;
  }

  // Old configs (one logo + reverse) become a logo set.
  function normLogos(cfg) {
    if (cfg.logos && cfg.logos.length) return cfg.logos;
    var out = [];
    if (cfg.logoPath) out.push({ path: cfg.logoPath, shape: 'square', color: 'full', content: 'lockup', primary: true });
    if (cfg.logoRevPath) out.push({ path: cfg.logoRevPath, shape: 'square', color: 'white', content: 'lockup' });
    return out;
  }

  function baseName(p) {
    return String(p).replace(/^.*[\\\/]/, '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
  }

  function build(cfg, fontCache) {
    var colors = parseColors(cfg.colorsText);
    if (!colors.length) throw new Error('Add at least one color as "Name, #HEX".');
    var logos = normLogos(cfg);
    if (!logos.length) throw new Error('Add at least one logo file.');
    var i, j;
    var email = trim(cfg.email || '');

    var sizes = [[792, 612], [841.89, 595.28], [1920, 1080]];
    var W = sizes[cfg.sizeIdx][0], H = sizes[cfg.sizeIdx][1];
    DOC_CMYK = cfg.modeIdx === 1;

    var doc = app.documents.add(DOC_CMYK ? DocumentColorSpace.CMYK : DocumentColorSpace.RGB, W, H);
    var layer = doc.layers[0];
    layer.name = 'Brand Guide';
    var srcLayer = doc.layers.add();
    srcLayer.name = '_logo source';

    // Swatches: palette as global process colors in a named group
    var group = null;
    try { group = doc.swatchGroups.add(); group.name = cfg.name + ' Palette'; } catch (e) { }
    var darkest = null;
    for (i = 0; i < colors.length; i++) {
      var c = colors[i];
      c.spot = makeGlobal(doc, c.name, c.rgb);
      c.lum = luminance(c.rgb);
      c.dark = c.lum < 0.55;
      if (group) { try { group.addSpot(c.spot); } catch (e2) { } }
      if (!darkest || c.lum < darkest.lum) darkest = c;
    }
    var inkSpot = (darkest.lum < 0.2) ? darkest.spot : makeGlobal(doc, 'Guide Ink', [22, 22, 22]);
    var inkRgb = (darkest.lum < 0.2) ? darkest.rgb : [22, 22, 22];
    var paperSpot = makeGlobal(doc, 'Guide Paper', [255, 255, 255]);
    var p0 = colors[0];
    var accentSpot = p0.lum < 0.8 ? p0.spot : inkSpot;

    // Fonts
    var fh = getFont(cfg.hPs), fb = getFont(cfg.bPs);

    // ---- Logo set ----
    var cache = {};
    function itemOf(e) {
      if (!cache[e.path]) cache[e.path] = importLogo(srcLayer, e.path);
      return cache[e.path];
    }
    function findLogo(test) {
      for (var q = 0; q < logos.length; q++) if (test(logos[q])) return logos[q];
      return null;
    }
    function isSmall(x) { return x.use === 'small'; }
    function whiteFor(e) {
      function chain(sameUse) {
        function ok(x) { return x.color === 'white' && (!sameUse || isSmall(x) === isSmall(e)); }
        return findLogo(function (x) { return ok(x) && x.content === e.content && x.shape === e.shape; }) ||
          findLogo(function (x) { return ok(x) && x.content === e.content; }) ||
          findLogo(function (x) { return ok(x) && x.shape === e.shape; }) ||
          findLogo(function (x) { return ok(x); });
      }
      return chain(true) || (isSmall(e) ? chain(false) : null) ||
        findLogo(function (x) { return x.color === 'white' && !isSmall(x); });
    }
    function pairFor(e) {
      if (!e) return null;
      var it = itemOf(e), rv = null;
      if (e.color !== 'white') {
        var w = whiteFor(e);
        if (w) rv = itemOf(w);
        else if (it.typename === 'GroupItem') {
          rv = it.duplicate(srcLayer, ElementPlacement.PLACEATBEGINNING);
          recolor(rv, docColor([255, 255, 255]));
        }
      }
      var wE = e.color !== 'white' ? whiteFor(e) : null;
      return { logo: it, rev: rv, prof: logoProfile(it) || cfgProfile(e),
        revProf: rv ? (logoProfile(rv) || (wE ? cfgProfile(wE) : null)) : null, shape: e.shape, entry: e };
    }

    var primE = findLogo(function (x) { return x.primary; }) ||
      findLogo(function (x) { return x.content !== 'mark' && x.color === 'full' && !isSmall(x); }) ||
      findLogo(function (x) { return x.color !== 'white' && !isSmall(x); }) || logos[0];
    var primary = pairFor(primE);

    var shapeSet = [], shapes = ['wide', 'square', 'tall'];
    for (i = 0; i < shapes.length; i++) {
      var sh = shapes[i];
      // Shape variants of the same kind of logo as the primary (marks if the
      // primary is a mark), preferring the primary's own color version
      var se = (primE.shape === sh) ? primE :
        (findLogo(function (x) { return !isSmall(x) && x.content === primE.content && x.shape === sh && x.color === primE.color; }) ||
         findLogo(function (x) { return !isSmall(x) && x.content === primE.content && x.shape === sh && x.color !== 'white'; }));
      if (se) shapeSet.push({ shape: sh, pair: se === primE ? primary : pairFor(se) });
    }

    var colorSet = [{ color: primE.color === 'one' ? 'one' : 'full', item: primary.logo, prof: primary.prof }];
    var oneE = primE.color === 'one' ? null :
      findLogo(function (x) { return !isSmall(x) && x.color === 'one' && x.content === primE.content && x.shape === primE.shape; });
    if (oneE) colorSet.push({ color: 'one', item: itemOf(oneE), prof: logoProfile(itemOf(oneE)) || cfgProfile(oneE) });
    var whE = whiteFor(primE);
    if (whE) colorSet.push({ color: 'white', item: itemOf(whE) });

    // The Logo Mark page compares "mark alone" with "mark with words", so it
    // needs both. A set of marks only has no words version to compare.
    var hasLockup = !!findLogo(function (x) { return !isSmall(x) && x.content !== 'mark' && x.color !== 'white'; });
    var markE = !hasLockup ? null :
      (findLogo(function (x) { return !isSmall(x) && x.content === 'mark' && x.color === 'full'; }) ||
       findLogo(function (x) { return !isSmall(x) && x.content === 'mark' && x.color !== 'white'; }));
    var markPair = markE ? pairFor(markE) : null;

    // A logo made for small sizes: used for the minimum size samples and shown
    // on Logo Variations with a small-use note
    var smallE = findLogo(function (x) { return isSmall(x) && x.color === primE.color; }) ||
      findLogo(function (x) { return isSmall(x) && x.color !== 'white'; });
    var smallPair = smallE ? pairFor(smallE) : null;

    var coverPair = primary;   // the cover always shows the primary logo

    // ---- Backgrounds (up to 3) ----
    var bgs = [], bgList = cfg.backgrounds || [];
    for (i = 0; i < bgList.length && bgs.length < 3; i++) {
      var bi = importLogo(srcLayer, bgList[i].path);
      var rgb = avgRgb(logoProfile(bi), bgList[i].rgb) || [128, 128, 128];
      bgs.push({ item: bi, rgb: rgb, name: bgList[i].name || baseName(bgList[i].path) });
    }

    var now = new Date();
    var ctx = {
      doc: doc, layer: layer, brand: cfg.name, tagline: cfg.tagline, colors: colors,
      fh: fh, fb: fb, hStyles: familyStyles(fontCache, fh.name, 12, cfg.hShow), bStyles: familyStyles(fontCache, fb.name, 12, cfg.bShow),
      primary: primary, logo: primary.logo, logoRev: primary.rev, isVector: primary.logo.typename === 'GroupItem',
      logoProfile: primary.prof, revProfile: primary.revProf,
      shapeSet: shapeSet, colorSet: colorSet, markPair: markPair, smallPair: smallPair, coverPair: coverPair, bgs: bgs,
      inkSpot: inkSpot, inkRgb: inkRgb,
      clearPct: parseFloat(cfg.clearPct) || 25, minSize: cfg.minSize || 'the agreed minimum size',
      inkC: tint(inkSpot, 100), mutedC: tint(inkSpot, 60), ruleC: tint(inkSpot, 18), panelC: tint(inkSpot, 5),
      paperC: tint(paperSpot, 100), accentC: tint(accentSpot, 100), accentSoftC: tint(accentSpot, 25),
      redC: docColor([214, 40, 40]),
      dateStr: MONTHS[now.getMonth()] + ' ' + now.getFullYear(),
      email: email,
      toc: []
    };
    ctx.backdrop = brandBackdrop(ctx);

    var notes = [];
    if (bgs.length) {
      var cs = logoFor(ctx, bgs[0].rgb, coverPair).score;
      if (cs < 0 || cs >= READS_WELL) ctx.coverBg = bgs[0];
      else notes.push('Cover uses a solid color: the logo lacks contrast on ' + bgs[0].name + '.');
    }
    if (!ctx.coverBg && ctx.backdrop.note) {
      notes.push('Used ' + ctx.backdrop.color.name + ' behind the logo (' + ctx.backdrop.note + ').');
    }

    // ---- Pages: only those selected and that have something to show ----
    var selected = [];
    for (i = 0; i < SECTIONS.length; i++) {
      var sc = SECTIONS[i];
      if (cfg.sections.hasOwnProperty(sc.id) && !cfg.sections[sc.id]) continue;
      if (sc.need && !sc.need(ctx)) continue;
      // The closing page is "Contact" with an email, otherwise "Thank You"
      selected.push({ id: sc.id, toc: sc.toc, build: sc.build,
        title: sc.id === 'closing' ? (email ? 'Contact' : 'Thank You') : sc.title });
    }
    if (!selected.length) throw new Error('Select at least one page.');

    var r0 = doc.artboards[0].artboardRect, cols = 4, gap = 72;
    for (i = 1; i < selected.length; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      var l = r0[0] + col * (W + gap), t = r0[1] - row * (H + gap);
      doc.artboards.add([l, t, l + W, t - H]);
    }

    for (i = 0; i < selected.length; i++) {
      if (selected[i].toc !== false) ctx.toc.push({ num: i + 1, title: selected[i].title });
    }

    for (i = 0; i < selected.length; i++) {
      var ab = doc.artboards[i], r = ab.artboardRect;
      ab.name = selected[i].title;
      ctx.L = r[0]; ctx.T = r[1]; ctx.R = r[2]; ctx.B = r[3];
      ctx.W = ctx.R - ctx.L; ctx.H = ctx.T - ctx.B;
      ctx.k = ctx.H / 612;
      ctx.M = 44 * ctx.k;
      CORNER = 10 * ctx.k;
      ctx.cx = ctx.L + ctx.M;
      ctx.cw = ctx.W - 2 * ctx.M;
      ctx.cy = ctx.T - 115 * ctx.k;
      ctx.cb = ctx.B + ctx.M * 1.1;
      ctx.ch = ctx.cy - ctx.cb;
      ctx.pageNum = i + 1;
      selected[i].build(ctx, selected[i]);
    }

    srcLayer.remove();
    try { doc.selection = null; } catch (e5) { }
    try { doc.artboards.setActiveArtboardIndex(0); } catch (e3) { }
    try { app.executeMenuCommand('fitall'); } catch (e4) { }
    return notes.join(' ');
  }

  // ------------------------------------------------------------------
  // File analysis for the panel's logo grid (vector files only; the panel
  // measures images itself). Returns one record per path.
  // ------------------------------------------------------------------
  function countParts(it) {
    var n = { paths: 0, texts: 0 };
    function walk(x) {
      var t = x.typename, i;
      if (t === 'GroupItem') { for (i = 0; i < x.pageItems.length; i++) walk(x.pageItems[i]); }
      else if (t === 'CompoundPathItem') n.paths++;
      else if (t === 'PathItem') { if (!x.clipping) n.paths++; }
      else if (t === 'TextFrame') n.texts++;
    }
    walk(it);
    return n;
  }

  function analyze(paths) {
    var out = [], oldCS = app.coordinateSystem, tmp = null;
    var folder = new Folder(Folder.temp + '/bgb-thumbs');
    if (!folder.exists) folder.create();
    try {
      app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
      tmp = app.documents.add(DocumentColorSpace.RGB, 500, 500);
      for (var i = 0; i < paths.length; i++) {
        var p = paths[i], rec = '{"path":' + jsonStr(p);
        try {
          var it = importLogo(tmp.layers[0], p);
          var b = it.visibleBounds, w = b[2] - b[0], h = b[1] - b[3];
          var prof = logoProfile(it) || [], parts = countParts(it), cols = [];
          for (var j = 0; j < prof.length && j < 24; j++) {
            cols.push('[' + Math.round(prof[j].rgb[0]) + ',' + Math.round(prof[j].rgb[1]) + ',' +
              Math.round(prof[j].rgb[2]) + ',' + Math.round(prof[j].w) + ']');
          }
          var thumb = '';
          try {
            tmp.artboards[0].artboardRect = [b[0], b[1], b[2], b[3]];
            var opt = new ExportOptionsPNG24();
            opt.artBoardClipping = true;
            opt.transparency = true;
            var sc = clamp(320 / Math.max(w, h) * 100, 5, 800);
            opt.horizontalScale = sc; opt.verticalScale = sc;
            var tf = new File(folder.fsName + '/t' + (new Date().getTime()) + '_' + i + '.png');
            tmp.exportFile(tf, ExportType.PNG24, opt);
            thumb = tf.fsName;
          } catch (ex) { }
          rec += ',"ok":true,"w":' + w + ',"h":' + h + ',"paths":' + parts.paths + ',"texts":' + parts.texts +
            ',"vector":' + (it.typename === 'GroupItem') + ',"colors":[' + cols.join(',') + '],"thumb":' + jsonStr(thumb) + '}';
          it.remove();
        } catch (e) {
          rec += ',"ok":false,"err":' + jsonStr(e.message) + '}';
        }
        out.push(rec);
      }
    } finally {
      if (tmp) { try { tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) { } }
      app.coordinateSystem = oldCS;
    }
    return '[' + out.join(',') + ']';
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------
  var fontMemo = null;
  function fonts() {
    if (!fontMemo) fontMemo = buildFontCache();
    return fontMemo;
  }

  function jsonStr(v) {
    return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      .replace(/[\u0000-\u001f]/g, function (c) {
        return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4);
      }) + '"';
  }

  // [["Family", [["Style", "PostScriptName"], ...]], ...]
  function fontsJSON() {
    var list = fonts(), out = [], fam = null, cur = null;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.family !== fam) {
        if (cur) out.push('[' + jsonStr(fam) + ',[' + cur.join(',') + ']]');
        fam = f.family;
        cur = [];
      }
      cur.push('[' + jsonStr(f.style) + ',' + jsonStr(f.ps) + ']');
    }
    if (cur) out.push('[' + jsonStr(fam) + ',[' + cur.join(',') + ']]');
    return '[' + out.join(',') + ']';
  }

  function run(cfg) {
    var oldCS = app.coordinateSystem;
    try {
      app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
      return build(cfg, fonts());
    } finally {
      app.coordinateSystem = oldCS;
    }
  }

  return {
    run: run, fonts: fonts, fontsJSON: fontsJSON, analyze: analyze,
    loadPrefs: loadPrefs, savePrefs: savePrefs, SECTIONS: SECTIONS
  };
})();

// ------------------------------------------------------------------
// Functions the CEP panel calls through evalScript. Each returns a string.
// ------------------------------------------------------------------
function bgb_getFonts() {
  try { return BGB.fontsJSON(); } catch (e) { return 'ERROR:' + e.message; }
}

function bgb_chooseFiles(prompt) {
  var fs = File.openDialog(prompt || 'Choose files', undefined, true);
  if (!fs) return '[]';
  if (!(fs instanceof Array)) fs = [fs];
  var out = [];
  for (var i = 0; i < fs.length; i++) out.push('"' + fs[i].fsName.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"');
  return '[' + out.join(',') + ']';
}

function bgb_analyze(json) {
  try { return BGB.analyze(eval('(' + json + ')')); } catch (e) { return 'ERROR:' + e.message; }
}

function bgb_chooseFile(prompt) {
  var f = File.openDialog(prompt || 'Choose a logo file');
  return f ? f.fsName : '';
}

function bgb_build(json) {
  try {
    var cfg = eval('(' + json + ')');
    var note = BGB.run(cfg);
    return note ? 'OK:' + note : 'OK';
  } catch (e) {
    return 'ERROR:' + e.message + (e.line ? ' (line ' + e.line + ')' : '');
  }
}

// Colors used by the current selection, most common first: '["#RRGGBB", ...]'
function bgb_selectionColors() {
  try {
    if (!app.documents.length) return 'ERROR:Open a document and select some artwork first.';
    var sel = app.activeDocument.selection;
    if (!sel || !sel.length) return 'ERROR:Select some artwork in Illustrator first.';
    var counts = {}, order = [];

    function hex2(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }
    function toRgb(c) {
      if (!c) return null;
      var t = c.typename;
      if (t === 'RGBColor') return [c.red, c.green, c.blue];
      if (t === 'CMYKColor') {
        try {
          var o = app.convertSampleColor(ImageColorSpace.CMYK, [c.cyan, c.magenta, c.yellow, c.black],
            ImageColorSpace.RGB, ColorConvertPurpose.defaultpurpose);
          return [o[0], o[1], o[2]];
        } catch (e) {
          var k = c.black / 100;
          return [255 * (1 - c.cyan / 100) * (1 - k), 255 * (1 - c.magenta / 100) * (1 - k), 255 * (1 - c.yellow / 100) * (1 - k)];
        }
      }
      if (t === 'GrayColor') { var v = 255 * (1 - c.gray / 100); return [v, v, v]; }
      if (t === 'SpotColor') {
        var base = toRgb(c.spot.color);
        if (!base) return null;
        var tt = c.tint / 100;
        return [255 - (255 - base[0]) * tt, 255 - (255 - base[1]) * tt, 255 - (255 - base[2]) * tt];
      }
      return null;
    }
    function add(c) {
      if (!c) return;
      if (c.typename === 'GradientColor') {
        var stops = c.gradient.gradientStops;
        for (var i = 0; i < stops.length; i++) add(stops[i].color);
        return;
      }
      var rgb = toRgb(c);
      if (!rgb) return;
      var h = '#' + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]);
      if (!counts[h]) { counts[h] = 0; order.push(h); }
      counts[h]++;
    }
    function walk(it) {
      var i, t = it.typename;
      if (t === 'GroupItem') { for (i = 0; i < it.pageItems.length; i++) walk(it.pageItems[i]); }
      else if (t === 'CompoundPathItem') { for (i = 0; i < it.pathItems.length; i++) walk(it.pathItems[i]); }
      else if (t === 'PathItem') {
        if (it.clipping) return;
        if (it.filled) add(it.fillColor);
        if (it.stroked) add(it.strokeColor);
      } else if (t === 'TextFrame') {
        add(it.textRange.characterAttributes.fillColor);
      }
    }
    for (var s = 0; s < sel.length; s++) walk(sel[s]);
    if (!order.length) return 'ERROR:No solid colors found in the selection.';
    order.sort(function (a, b) { return counts[b] - counts[a]; });
    return '["' + order.slice(0, 16).join('","') + '"]';
  } catch (e) {
    return 'ERROR:' + e.message;
  }
}

// Swatches from an Adobe Swatch Exchange (.ase) file: '[{"name":"...","hex":"#RRGGBB"}, ...]'
// Returns '' when the dialog is cancelled. Groups are flattened; CMYK and Lab
// values are converted to RGB through Illustrator's color settings.
function bgb_loadAse() {
  try {
    var f = File.openDialog('Choose a swatch file (.ase)', function (x) {
      return (x instanceof Folder) || /\.ase$/i.test(x.name);
    });
    if (!f) return '';
    f.encoding = 'BINARY';
    if (!f.open('r')) return 'ERROR:Could not open ' + f.name;
    var s = f.read();
    f.close();
    return bgb_parseAse(s, f.name);
  } catch (e) {
    return 'ERROR:' + e.message + (e.line ? ' (line ' + e.line + ')' : '');
  }
}

function bgb_parseAse(s, fileName) {
  var p = 0;
  function u8() { if (p >= s.length) throw new Error('truncated'); return s.charCodeAt(p++) & 255; }
  function u16() { var a = u8(); return a * 256 + u8(); }
  function u32() { var a = u16(); return a * 65536 + u16(); }
  function f32() {
    var b0 = u8(), b1 = u8(), b2 = u8(), b3 = u8();
    var sign = (b0 & 128) ? -1 : 1;
    var ex = ((b0 & 127) << 1) | (b1 >> 7);
    var man = ((b1 & 127) * 65536) + b2 * 256 + b3;
    if (ex === 0) return sign * man * Math.pow(2, -149);
    if (ex === 255) return 0;
    return sign * (1 + man / 8388608) * Math.pow(2, ex - 127);
  }
  function name() {
    var n = u16(), out = '';
    for (var i = 0; i < n; i++) { var c = u16(); if (c) out += String.fromCharCode(c); }
    return out;
  }
  function clamp(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function hex2(v) { v = clamp(v); return (v < 16 ? '0' : '') + v.toString(16).toUpperCase(); }
  function conv(space, vals, fallback) {
    try {
      var o = app.convertSampleColor(space, vals, ImageColorSpace.RGB, ColorConvertPurpose.defaultpurpose);
      return [o[0], o[1], o[2]];
    } catch (e) { return fallback(); }
  }
  function esc(t) {
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i), code = t.charCodeAt(i);
      if (c === '"' || c === '\\') out += '\\' + c;
      else if (code < 32 || code > 126) out += '\\u' + ('000' + code.toString(16)).slice(-4);
      else out += c;
    }
    return out;
  }

  if (s.substr(0, 4) !== 'ASEF') return 'ERROR:' + fileName + ' is not an Adobe Swatch Exchange (.ase) file.';
  p = 8;                       // signature + version
  var blocks = u32(), out = [], seen = {};
  for (var b = 0; b < blocks && p < s.length; b++) {
    var type = u16(), len = u32(), end = p + len;
    if (type === 1) {          // color entry
      var nm = name();
      var model = s.substr(p, 4); p += 4;
      var rgb = null, v;
      if (model === 'RGB ') {
        rgb = [f32() * 255, f32() * 255, f32() * 255];
      } else if (model === 'CMYK') {
        v = [f32() * 100, f32() * 100, f32() * 100, f32() * 100];
        rgb = conv(ImageColorSpace.CMYK, v, function () {
          var k = 1 - v[3] / 100;
          return [255 * (1 - v[0] / 100) * k, 255 * (1 - v[1] / 100) * k, 255 * (1 - v[2] / 100) * k];
        });
      } else if (model === 'LAB ') {
        v = [f32(), f32(), f32()];
        if (v[0] <= 1) v[0] *= 100;
        rgb = conv(ImageColorSpace.LAB, v, function () { var g = v[0] * 2.55; return [g, g, g]; });
      } else if (model === 'Gray') {
        var g = f32() * 255;
        rgb = [g, g, g];
      }
      if (rgb) {
        var h = '#' + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]);
        if (!seen[h]) {
          seen[h] = true;
          out.push('{"name":"' + esc(nm) + '","hex":"' + h + '"}');
        }
      }
    }
    p = end;                   // skip group start/end blocks and any unread bytes
  }
  if (!out.length) return 'ERROR:No colors found in ' + fileName + '.';
  return '[' + out.join(',') + ']';
}
