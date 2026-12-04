# Design Tools

Extensions that automate design work in Adobe Illustrator.

## Extensions

| Extension | What it does | Download |
|---|---|---|
| [Brand Guide Builder](extensions/brand-guide-builder) | Builds a complete, multi-page brand guide in Illustrator from your logos, colors and fonts. | [Releases](https://github.com/peterchester/design-tools/releases) |

## Install an extension

1. Open [Releases](https://github.com/peterchester/design-tools/releases) and download the latest zip for the extension.
2. Unzip it.
3. Double-click **Install &lt;Extension&gt;**. If macOS says it can't be opened, go to **System Settings > Privacy & Security**, click **Open Anyway**, and run it again.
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

Releasing, sharing and installing: see [RELEASING.md](RELEASING.md). In short, a tag named `<name>-v<version>` on the release commit makes GitHub Actions build the installer and publish the release.

## License

Copyright (c) 2026 Peter Chester. All rights reserved. The code is public to read; no license to use, copy or modify it is granted at this time.
