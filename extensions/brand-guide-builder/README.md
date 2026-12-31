# Brand Guide Builder

An Adobe Illustrator panel that builds a complete brand guide document from a logo, a color palette and two fonts: cover, logo usage, clear space, misuse examples, palette and tints, typography and type hierarchy, each on its own artboard.

## Install

Download the latest `brand-guide-builder` zip from [Releases](https://github.com/peterchester/design-tools/releases), unzip it and double-click **Install Brand Guide Builder** (if macOS blocks it, click **Open Anyway** in **System Settings > Privacy & Security**). Restart Illustrator and open **Window > Extensions > Brand Guide Builder**.

## Use

1. **Brand:** name and an optional tagline.
2. **Logos:** add every version of your logo at once (SVG, AI, PDF, EPS or PNG). Each is tagged by shape, color, whether it includes words, and whether it is made for small sizes; click a tag to correct it. The star marks the primary logo.
3. **Backgrounds:** up to 3 textures or images. The first is used on the cover when the logo reads on it.
4. **Colors:** pick colors, type hex values, select artwork in Illustrator and use **Add from selection**, or use **Load .ase** to add a swatch file exported from Illustrator, Photoshop or InDesign (swatch names come with it). The first color is the primary.
5. **Typography:** choose a headline and a body font, and which of their styles the guide shows.
6. **Setup:** page size (Letter, A4 or 16:9), RGB or CMYK, clear space, minimum logo size and an optional contact email.
7. Click **Build Guide**.

The ↻ button at the bottom right reloads the panel, and the footer shows the version and build.

The guide uses global swatches and paragraph styles, so changing a swatch or style in Illustrator updates every page. Placeholder copy (mission, values, font sources) is ready to edit.

## Standalone script

`script/Brand-Guide-Builder.jsx` runs the same build engine from a dialog (File > Scripts > Other Script). Run it from a full clone of this repo; it includes `../panel/host/host.jsx`.
