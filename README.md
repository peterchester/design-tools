# Design Tools

Extensions that automate design work in Adobe Illustrator.

## Extensions

| Extension | What it does | Download |
|---|---|---|
| [Brand Guide Builder](extensions/brand-guide-builder) | Builds a complete, multi-page brand guide in Illustrator from your logos, colors and fonts. | [Releases](https://github.com/peterchester/design-tools/releases) |

## Install an extension

1. Open [Releases](https://github.com/peterchester/design-tools/releases) and download the latest zip for the extension.
2. Unzip it.
3. Right-click **Install &lt;Extension&gt;** and choose **Open**. macOS asks for this the first time because the installer isn't from the App Store.
4. Restart Illustrator and open **Window > Extensions > &lt;Extension&gt;**.

Requires Adobe Illustrator 2021 or newer on a Mac. To remove an extension, run the **Uninstall** file from the same zip.

## For developers

```
extensions/<name>/      One folder per extension: panel/ (CEP), script/ (standalone .jsx), docs
shared/installer/       Install/Uninstall templates used by every extension
scripts/build.sh        scripts/build.sh <name>  ->  dist/<name>-<version>.zip
scripts/dev-link.sh     scripts/dev-link.sh <name>  links an extension into Illustrator for live editing
scripts/hooks/          git config core.hooksPath scripts/hooks  (bumps panel/build.json on each commit)
```

Releases: bump the version in `extensions/<name>/panel/CSXS/manifest.xml`, add a `CHANGELOG.md` entry, then push a tag named `<name>-v<version>` (for example `brand-guide-builder-v1.1.0`). GitHub Actions builds the installer and publishes the release.

## License

Copyright (c) 2026 Peter Chester. All rights reserved. The code is public to read; no license to use, copy or modify it is granted at this time.
