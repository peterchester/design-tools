# Design Tools

Monorepo of Adobe Illustrator extensions (github.com/peterchester/design-tools, public, all rights reserved). Each extension has its own folder and `CLAUDE.md`; this file holds what applies to all of them.

## Layout

```
extensions/<name>/        one folder per extension (kebab-case, no spaces)
  README.md               for users: what it does, how to use it
  CLAUDE.md               dev notes for that extension
  CHANGELOG.md            "## X.Y.Z" headings; the release workflow uses them as release notes
  panel/                  CEP extension (CSXS/manifest.xml is the source of truth for name + version)
  script/                 optional standalone ExtendScript (.jsx) front end
  tests/                  local only (gitignored), including test fixtures
shared/installer/         Install/Uninstall/README templates (__NAME__, __FOLDER__, __VERSION__)
scripts/build.sh          builds dist/<name>-<version>.zip
scripts/dev-link.sh       symlinks an extension's panel into Illustrator's CEP extensions folder
.github/workflows/release.yml   tag <name>-v<version> -> build -> GitHub Release
```

- No artwork owned by others (show logos, textures, client files) goes in the repo. Test inputs live in gitignored `tests/` folders.
- Add to `shared/` only when a second extension actually needs something.

## Build numbers

- Each extension has `panel/build.json` (`{ "build": N }`). The pre-commit hook in `scripts/hooks/` bumps it on every commit that touches that extension. Enable once per clone: `git config core.hooksPath scripts/hooks`.
- The panel footer shows `v<version> · build N`. The engine records the build it was loaded from (`bgb_version()`); if it differs from the panel's, the footer turns red: the engine is stale (click reload, or restart Illustrator).

## Releasing

1. Set the version in `panel/CSXS/manifest.xml` (both `ExtensionBundleVersion` and the Extension `Version`).
2. Move the changelog's in-progress entry under `## X.Y.Z (date)`.
3. Commit, then push tag `<name>-vX.Y.Z`. The workflow checks the tag matches the manifest, builds the zip and publishes the release. Claude's cloud session can push branches but not tags (blocked by its network policy), so Peter pushes release tags from his Mac: `git tag <name>-vX.Y.Z <commit> && git push origin <name>-vX.Y.Z`.
4. Bump the manifest to the next version for ongoing work.

## How Claude works on this repo

- Peter's clone: `~/Documents/Claude/Projects/Design Tools` on his Mac, dev-linked into Illustrator with `scripts/dev-link.sh`. Edits there show up in Illustrator after reopening the panel (engine changes: restart Illustrator).
- Claude edits files directly in that folder (the device shell), so Peter can test immediately. Saves made from the cloud copy can land stale versions; if used, verify with `md5sum` on both sides.
- Commits: git in the device shell needs file-delete permission for its lock files (ask once per session). Claude cannot push from the device shell (no GitHub credentials there): create a `git bundle` of the new commits, stage it to the cloud clone, fetch it there and push from the cloud clone (the Claude GitHub App grants push). Alternatively Peter pushes from his Mac.
- Claude cannot see or operate CEP panels (drawn by a separate CEPHtmlEngine process). Peter tests in Illustrator; Claude tests panel UI in headless Chromium with a mocked `window.__adobe_cep__`, and syntax-checks `.jsx` with `node --check` on a `.js` copy.

## Approach

- **CEP panel for anything with a real UI.** UXP is not open to third parties for Illustrator as of late 2026; revisit when it ships publicly.
- **ExtendScript build engine in `panel/host/host.jsx`.** A standalone `.jsx` front end can include the same engine.
- **No build step for the panel itself and no runtime dependencies.** Plain HTML/CSS/JS; no CSInterface.js (call `window.__adobe_cep__.evalScript` directly).
- **Keep it simple.** Good defaults over options; guess, show the guess, let the user correct it.

## ExtendScript gotchas

ExtendScript is ES3. Avoid:

- `let`, `const`, arrow functions, template literals, destructuring, classes
- `Array.prototype.indexOf / forEach / map / filter`, `String.prototype.trim`, `JSON` (write helpers; `eval('(' + json + ')')` to parse; build JSON strings by hand)
- Non-ASCII characters in source

Illustrator:

- Set `app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM` during a build and restore it. Y points up; `artboardRect` is `[left, top, right, bottom]`.
- `duplicate(target, ElementPlacement.PLACEATBEGINNING)` = on top; `PLACEATEND` = at the back.
- Clipping: create the clip rectangle last inside a group (`group.pathItems.rectangle`), then `group.clipped = true`.
- Return errors to the panel as `ERROR:<message> (line N)`; in standalone scripts, alert `err.message` and `err.line`.

## CEP panel quirks (Illustrator 31 / CEP 12)

- Keep `index.html` a tiny stable loader that pulls `panel.css`, `ui.html` and `panel.js` with `?v=timestamp`; CEP caches `index.html`. Put UI changes in the other three files.
- Engine (`host.jsx`) changes: use the panel's reload button, which reads the file and `eval`s its text at global scope. Don't use `$.evalFile` for reloads: it caches files per session and re-runs stale code. Restarting Illustrator also works.
- Not supported, so use custom controls: `<datalist>` suggestions, the `<input type=color>` eyedropper, pointer capture. Use plain mouse events.
- `window.cep.fs.writeFile` is unreliable; write diagnostic files from ExtendScript (`File`) via evalScript.
- Panels sometimes load blank on first open; close/reopen or restart Illustrator.
- The CEP extensions entry must be a symlink to the repo's `panel/` for live edits. A copy (from an installer) freezes that version: check `ls -l ~/Library/Application\ Support/Adobe/CEP/extensions/`.
- Fonts activated through Adobe Fonts are invisible to the panel's browser engine (no CSS preview) but work in Illustrator.
- Logs: `~/Library/Logs/CSXS/`; panel storage and cache: `~/Library/Caches/CSXS/cep_cache/`.

## Writing style for copy inside tools

- No em dashes or mid-sentence dashes.
- Tight, plain copy; no first-person voice in placeholder or promotional text.
