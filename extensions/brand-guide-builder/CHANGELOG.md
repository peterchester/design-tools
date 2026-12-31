# Changelog

## 1.2.0 (in progress)

- **Load .ase** adds colors from an Adobe Swatch Exchange file, keeping the swatch names. RGB, CMYK, Lab and gray swatches are supported; groups are flattened and duplicates skipped. Loading a file replaces the starter palette if it hasn't been edited.

## 1.1.0 (December 3, 2026)

- **Small-use logos.** A fourth tag marks logos designed for small sizes (guessed from names like small, mini, favicon, simplified). They are never the primary or a shape variant; the minimum size samples use them, and Logo Variations shows them with a small-use note.
- **Minimum size samples at real size.** The sizes typed in (px, pt, in, mm, cm; wide or tall) are drawn at that size with an "actual size" caption, scaled down and labeled when they don't fit.
- **Rounded corners** (10 pt at Letter size, scaled for other sizes) on panels, tiles, swatches and background tiles. Full-bleed pages and clear space marks stay square.
- **Logo Variations layout.** Primary logo first; each box takes its logo's proportions (wide logos in wide boxes, tall in tall); color versions no longer repeat the primary.
- **Reload button** (bottom right of the panel) reloads the build engine and the panel without restarting Illustrator.
- **Clear space hatching.** The clear space zone is a diagonal hatch, white or black at 50% depending on the panel, with solid edges and X markers.
- **Logo set.** Add any number of logo files at once. Each is tagged by shape (wide/square/tall), color (full/one color/white) and content (mark + words / mark alone). Tags are guessed from size, colors, shape count and file name; click a tag to correct it. Primary = most square, most colorful logo with words (star to override).
- White versions are matched to each logo by shape and content; vectors without one are still auto-whitened.
- **New pages** (only built when there is something to show): Logo Variations (wide/square/tall plus color versions), Logo Mark (mark alone next to mark with words), Backgrounds.
- **Backgrounds.** Up to 3 textures or images. The first becomes the cover background when the logo reads on it. Each is shown with the logo on top, with a warning when contrast is low.
- The cover always shows the primary logo, and its title reads "<Brand name> Brand Guidelines" (shrunk to fit long names).
- Default font style now prefers Regular over Medium (preference order bug).
- Contrast fixes: full-color logo preferred whenever it reads; image logos scored with colors measured in the panel; display panels turn dark for all-light logos (white/yellow artwork).
- Logo Mark page only when both "mark alone" and "mark + words" files exist; white versions match by shape when tags differ.
- Shape variations (and the wide cover logo) come from the same kind of logo as the primary, so mark-only sets get their wide/tall versions.
- Panel thumbnails of light-only logos get a dark backing.

## 1.0.0 (December 3, 2026)

First release.

- Dockable CEP panel (Window > Extensions > Brand Guide Builder) plus a standalone script with the same build engine.
- 12 pages: Cover, Contents, About the Brand, Primary Logo, Clear Space and Minimum Size, Logo Misuse, Color Palette, Color Tints, Headline Typeface, Body Typeface, Type Hierarchy, Closing Page.
- Logo: SVG/AI/PDF/EPS/PNG with thumbnail; vector logos auto-whitened when no reverse file is given.
- Logo contrast check: cover and "on brand color" panel move off the primary (to the white logo, another brand color, or ink) when the logo doesn't read on it.
- Colors: custom picker, hex entry, reorder, sample from the Illustrator selection (per row or "Add from selection"); global process swatches in a named group.
- Fonts: type-ahead family list with live previews (PostScript-name matching), style dropdown, "no preview" flag for fonts the panel can't draw (Adobe Fonts), and chips to choose which styles the guide shows.
- Paragraph styles created and applied on the hierarchy page.
- Optional contact email: closing page shows it, or ends with "Thank You".
- Letter, A4 or 16:9; RGB or CMYK.
- Double-click installer zip for other designers.
