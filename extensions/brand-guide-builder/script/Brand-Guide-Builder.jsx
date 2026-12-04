//@target illustrator
//@include "../panel/host/host.jsx"
/*
  Brand Guide Builder (standalone script version)
  -----------------------------------------------
  Same build engine as the panel (panel/host/host.jsx), with a modal dialog.
  Run: File > Scripts > Other Script...
  Keep the repo layout: this file includes ../panel/host/host.jsx.
*/

(function () {

  function trim(s) { return String(s).replace(/^\s+|\s+$/g, ''); }

  // Group the flat font list into families: [{ name, styles: [{ style, ps }] }]
  function groupFamilies(list) {
    var out = [], cur = null;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!cur || cur.name !== f.family) {
        cur = { name: f.family, styles: [] };
        out.push(cur);
      }
      cur.styles.push({ style: f.style, ps: f.ps });
    }
    return out;
  }

  var PREFERRED = ['Regular', 'Book', 'Roman', 'Normal', 'Medium'];

  function showDialog(prefs, families) {
    var SECTIONS = BGB.SECTIONS;
    var w = new Window('dialog', 'Brand Guide Builder');
    w.orientation = 'column';
    w.alignChildren = 'fill';

    function row(parent, label, lw) {
      var g = parent.add('group');
      g.add('statictext', undefined, label).preferredSize.width = lw || 160;
      return g;
    }

    var pB = w.add('panel', undefined, 'Brand');
    pB.alignChildren = 'left';
    var etName = row(pB, 'Brand name').add('edittext', undefined, prefs.name); etName.characters = 36;
    var etTag = row(pB, 'Tagline (optional)').add('edittext', undefined, prefs.tagline); etTag.characters = 36;

    var pL = w.add('panel', undefined, 'Logo (SVG, AI, PDF or EPS recommended; PNG works)');
    pL.alignChildren = 'left';
    function fileRow(label, val) {
      var g = row(pL, label);
      var et = g.add('edittext', undefined, val || ''); et.characters = 32;
      var b = g.add('button', undefined, 'Choose...');
      b.onClick = function () {
        var f = File.openDialog('Choose ' + label);
        if (f) et.text = f.fsName;
      };
      return et;
    }
    var etLogo = fileRow('Primary logo', prefs.logoPath);
    var etRev = fileRow('Reverse logo (optional)', prefs.logoRevPath);
    pL.add('statictext', undefined, 'No reverse file? Vector logos are auto-whitened for dark backgrounds.');

    var pC = w.add('panel', undefined, 'Colors: one per line, "Name, #HEX". The first color is the primary.');
    var etColors = pC.add('edittext', undefined, prefs.colorsText, { multiline: true });
    etColors.preferredSize = [540, 110];

    var pT = w.add('panel', undefined, 'Typography (type to filter families)');
    pT.alignChildren = 'left';

    // Family search + family dropdown + style dropdown
    function fontPicker(label, currentPs) {
      var g = row(pT, label, 100);
      var search = g.add('edittext', undefined, ''); search.characters = 10;
      var ddFam = g.add('dropdownlist'); ddFam.preferredSize.width = 230;
      var ddSty = g.add('dropdownlist'); ddSty.preferredSize.width = 140;
      var state = { ps: currentPs };

      var curFam = null, i, j;
      for (i = 0; i < families.length && !curFam; i++) {
        for (j = 0; j < families[i].styles.length; j++) {
          if (families[i].styles[j].ps === currentPs) { curFam = families[i]; break; }
        }
      }
      if (curFam) search.text = curFam.name;

      function fillStyles(fam) {
        ddSty.removeAll();
        if (!fam) { state.ps = ''; return; }
        var sel = null, pref = null;
        for (var k = 0; k < fam.styles.length; k++) {
          var it = ddSty.add('item', fam.styles[k].style);
          it.ps = fam.styles[k].ps;
          if (it.ps === state.ps) sel = it;
        }
        for (var p = 0; p < PREFERRED.length && !pref; p++) {
          for (var q = 0; q < ddSty.items.length; q++) {
            if (ddSty.items[q].text === PREFERRED[p]) { pref = ddSty.items[q]; break; }
          }
        }
        ddSty.selection = sel || pref || 0;
        state.ps = ddSty.selection.ps;
      }

      function fillFamilies(q) {
        ddFam.removeAll();
        q = q.toLowerCase();
        var sel = null, count = 0, exact = null;
        for (var k = 0; k < families.length && count < 600; k++) {
          var n = families[k].name;
          if (!q || n.toLowerCase().indexOf(q) >= 0) {
            var it = ddFam.add('item', n);
            it.fam = families[k];
            count++;
            if (curFam && families[k] === curFam) sel = it;
            if (!exact && n.toLowerCase() === q) exact = it;
          }
        }
        if (sel || exact || ddFam.items.length) ddFam.selection = sel || exact || 0;
        else fillStyles(null);
      }

      search.onChanging = function () { fillFamilies(search.text); };
      ddFam.onChange = function () {
        curFam = ddFam.selection ? ddFam.selection.fam : null;
        fillStyles(curFam);
      };
      ddSty.onChange = function () { if (ddSty.selection) state.ps = ddSty.selection.ps; };
      fillFamilies(search.text);
      return state;
    }
    var hPick = fontPicker('Headline font', prefs.hPs);
    var bPick = fontPicker('Body font', prefs.bPs);

    var pS = w.add('panel', undefined, 'Setup');
    pS.alignChildren = 'left';
    var ddSize = row(pS, 'Page size').add('dropdownlist', undefined,
      ['Letter landscape (11 x 8.5 in)', 'A4 landscape', 'Slide 16:9 (1920 x 1080)']);
    ddSize.selection = prefs.sizeIdx || 0;
    var ddMode = row(pS, 'Color mode').add('dropdownlist', undefined, ['RGB (screen)', 'CMYK (print)']);
    ddMode.selection = prefs.modeIdx || 0;
    var gc = row(pS, 'Clear space');
    var etClear = gc.add('edittext', undefined, prefs.clearPct); etClear.characters = 4;
    gc.add('statictext', undefined, '% of logo height');
    var etMin = row(pS, 'Minimum logo size').add('edittext', undefined, prefs.minSize); etMin.characters = 36;
    var etEmail = row(pS, 'Contact email (optional)').add('edittext', undefined, prefs.email || ''); etEmail.characters = 36;

    var pX = w.add('panel', undefined, 'Pages');
    pX.orientation = 'row';
    pX.alignChildren = 'top';
    var colA = pX.add('group'), colB = pX.add('group');
    colA.orientation = colB.orientation = 'column';
    colA.alignChildren = colB.alignChildren = 'left';
    var checks = {};
    for (var s = 0; s < SECTIONS.length; s++) {
      var cb = (s < Math.ceil(SECTIONS.length / 2) ? colA : colB).add('checkbox', undefined, SECTIONS[s].title);
      cb.value = prefs.sections.hasOwnProperty(SECTIONS[s].id) ? prefs.sections[SECTIONS[s].id] : true;
      checks[SECTIONS[s].id] = cb;
    }

    var gBtn = w.add('group');
    gBtn.alignment = 'right';
    gBtn.add('button', undefined, 'Cancel', { name: 'cancel' });
    gBtn.add('button', undefined, 'Build Guide', { name: 'ok' });

    if (w.show() !== 1) return null;

    var sections = {};
    for (var id in checks) if (checks.hasOwnProperty(id)) sections[id] = checks[id].value;
    return {
      name: trim(etName.text) || 'Brand', tagline: trim(etTag.text),
      logoPath: trim(etLogo.text), logoRevPath: trim(etRev.text),
      colorsText: etColors.text, hPs: hPick.ps, bPs: bPick.ps,
      sizeIdx: ddSize.selection.index, modeIdx: ddMode.selection.index,
      clearPct: trim(etClear.text) || '25', minSize: trim(etMin.text), email: trim(etEmail.text), sections: sections
    };
  }

  try {
    var prefs = BGB.loadPrefs();
    var families = groupFamilies(BGB.fonts());
    var cfg = showDialog(prefs, families);
    if (!cfg) return;
    BGB.savePrefs(cfg);
    BGB.run(cfg);
  } catch (err) {
    alert('Brand Guide Builder stopped:\n' + err.message + (err.line ? '\n(line ' + err.line + ')' : ''));
  }
})();
