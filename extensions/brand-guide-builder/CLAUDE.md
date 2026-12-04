# Brand Guide Builder

Builds a multi-artboard brand guide in Illustrator from a logo set, a palette, backgrounds and two fonts. Shared conventions (layout, releasing, CEP quirks, ExtendScript rules, how Claude works on the repo) are in the root `CLAUDE.md`.

## Files

```
panel/CSXS/manifest.xml   name + version (source of truth)
panel/index.html          stable loader; do not change unless necessary
panel/ui.html             panel markup
panel/panel.css           panel styles
panel/panel.js            panel logic; state in localStorage key "bgb.settings.v1"
panel/host/host.jsx       THE build engine (BGB namespace) + bgb_* functions the panel calls
script/Brand-Guide-Builder.jsx   standalone dialog front end; includes ../panel/host/host.jsx
```

- All layout and page logic lives in `host.jsx`. Never duplicate it into the standalone script.
- Panel to host: `__adobe_cep__.evalScript("bgb_build(<json string>)")` returns `OK`, `OK:<note>` or `ERROR:<message>`. Other calls: `bgb_getFonts`, `bgb_chooseFiles`, `bgb_analyze`, `bgb_selectionColors`.
- Fonts: host returns `[[family, [[style, psName], ...]], ...]`; panel previews by PostScript name via `@font-face { src: local(...) }` and flags fonts it can't draw ("no preview", usually Adobe Fonts).

## Logo set

- Panel state: `logos: [{ path, a: {w,h,paths,texts,colors}, auto: {shape,color,content}, set: {...overrides}, primary? }]`, `backgrounds: [{ path, rgb?, thumb? }]` (max 3).
- Analysis: vectors via `bgb_analyze` (imports into a temp doc, measures, exports a PNG thumbnail to `Folder.temp/bgb-thumbs`); images in a panel canvas (corner color treated as background for opaque images).
- Guessing (`classifyAll` in panel.js): shape from aspect ratio (>=1.6 wide, <=0.7 tall); color from weighted colors (white share, distinct hues; white + dark shadow = white); content from file name keywords, then live text, extreme proportions, then "far fewer shapes than the most complex file" = mark, unless another file has the same proportions (then it's a color version of that art). Names are a hint, not the main signal.
- Primary: most square, most colorful non-mark, non-white logo; vectors win ties; falls back to marks when there are no "mark + words" files. Star overrides.
- Engine picks (`build`): white match per logo (same content + shape, then same content, then same shape, then any white; else auto-whiten vectors), shape variants of the same content as the primary, color versions of the primary, a mark (only when a "mark + words" logo also exists), cover logo = wide variant if present. Sections with `need()` are skipped when empty.
- Image logos are scored with colors measured in the panel (`cfg.logos[].colors`).
- Fourth tag `use`: `any` | `small` (guessed only from file names: small, mini, tiny, favicon, simplified...). Small-use logos are excluded from primary, shape variants, color versions and the mark; `smallPair` drives the minimum size samples and adds a small-use tile to Logo Variations. White matching prefers the same `use`.

## Contrast rules

- `READS_WELL` = 60% of the logo's area at 3:1 against the background. Full color is used whenever it reads; white is a fallback.
- `LEGIBLE` = 5%: a display panel stays light gray if that much of the logo contrasts (Oz's dark shadow ~11%); all-light logos (Percy: yellow + white) get the brand's dark ink color (`tileBg`).
- Backgrounds are judged by their average color (vector: weighted fills; image: measured in the panel). The first background goes on the cover only if the cover logo reads on it.
- Brand-color backdrop for the cover and the "on brand color" panel: primary color, then other brand colors (skipping near-whites), then ink.

## Output

One artboard per page in a 4-column grid: Cover, Contents, About the Brand, Primary Logo, Logo Variations*, Logo Mark*, Clear Space and Minimum Size, Logo Misuse, Color Palette, Color Tints, Backgrounds*, Headline Typeface, Body Typeface, Type Hierarchy, Contact / Thank You (* only when there is something to show).

- Palette = global process swatches in a named swatch group; UI colors are tints of an "Ink" swatch (darkest palette color if dark enough, else "Guide Ink").
- Paragraph styles `<Brand> H1/H2/H3/Body/Caption`, applied on the hierarchy page.
- Clear space: diagonal hatch band X wide (white or black at 50% by panel), solid edges, X corner markers.
- Layout scales from a 612 pt tall base (`k = artboard height / 612`).
- About copy, font source lines are placeholders. Closing page shows the contact email, or "Thank You" without one.

## Known limitations

- AI/PDF logos with extra artboard space or background boxes place too small.
- Texture contrast uses the average color; very uneven textures can be misjudged.
- CMYK values come from Illustrator's color settings; treat as starting points.
- The standalone script still uses the v1 single logo + reverse fields (mapped by `normLogos`).

## Roadmap / potential features

- **Font source links.** Bundle Google Fonts family names (from the google/fonts repo, with a refresh script); on an exact match replace the "Source" placeholder with `fonts.google.com/specimen/<Family+Name>` and tag the font in the panel. Adobe Fonts fallback: `fonts.adobe.com/search?query=<Family+Name>`.
- **Adobe Fonts previews.** Have Illustrator render the selected font's sample and return an image (selected font only).
- **Link vector logos instead of embedding.** Keep a hidden embedded copy for analysis and recoloring; place linked files wherever the logo appears unaltered. Lighter files, logo revisions update via Links; guides must travel with their logo files (File > Package).
- **Manual contrast override per background** if average-color judging misfires.
- **Screen eyedropper** via Node + macOS `screencapture` (needs Screen Recording permission). Deferred.
- **Hands-free test builds:** a test script in Illustrator's Scripts folder that builds from a saved config, triggered via File > Scripts.
- Graphic elements page (supporting shapes like a bolt or splat), imagery page, automatic PDF export.
