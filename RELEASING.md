# Releasing, sharing and installing

The checklist for shipping any extension in this repo. Replace `<name>` with the extension's folder name (for example `brand-guide-builder`) and `X.Y.Z` with the version.

## 1. Prepare the release (Claude does this)

1. Set the version in `extensions/<name>/panel/CSXS/manifest.xml`, in both `ExtensionBundleVersion` and the Extension `Version`.
2. In `extensions/<name>/CHANGELOG.md`, rename `## X.Y.Z (in progress)` to `## X.Y.Z (<date>)` and make sure every user-facing change has a bullet. The workflow uses this section as the release notes.
3. Commit as `Release <Extension> X.Y.Z`. This is the commit that gets tagged.
4. Bump the manifest to the next version, add `## <next> (in progress)` to the changelog, and commit as `Start <Extension> <next>`.
5. Push both commits to `main`.

Before tagging, check the release commit: the manifest version matches the tag, the changelog section has notes, and `scripts/build.sh <name>` builds `dist/<name>-X.Y.Z.zip`.

## 2. Tag it (Peter does this in GitHub Desktop)

Claude can't create tags on GitHub, and Terminal on Peter's Mac has no GitHub login. GitHub Desktop does.

1. Open the **Design Tools** repository and go to **History**.
2. Right-click the **Release <Extension> X.Y.Z** commit. It is usually the second commit from the top, under "Start ... <next>". Don't tag the top commit.
3. Choose **Create Tag...** and name it `<name>-vX.Y.Z`.
4. Click **Push origin**.

Desktop only pushes tags it created. If a tag with the same name was made in Terminal, delete it first: `git tag -d <name>-vX.Y.Z`.

## 3. Check it

Pushing the tag runs the **Release** workflow (repo > Actions). In under a minute:

- The release appears at `https://github.com/peterchester/design-tools/releases/tag/<name>-vX.Y.Z` with `<name>-X.Y.Z.zip` attached.
- If the workflow fails with a version mismatch, the tag is on the wrong commit. Nothing is published. Delete the tag on GitHub (repo > Tags) and in Terminal (`git tag -d <name>-vX.Y.Z`), then tag the right commit.

## 4. Share it

Send the release link. Copy-ready message:

> Here's the installer: <release link>
>
> 1. Download the .zip under **Assets** and unzip it.
> 2. Double-click **Install**. If macOS says it can't be opened, go to **System Settings > Privacy & Security**, scroll down and click **Open Anyway**, then run it again.
> 3. Restart Illustrator and open **Window > Extensions > <Extension>**.
>
> Needs Illustrator 2021 or newer on a Mac. To remove it, double-click **Uninstall** from the same zip.

## Updating

Users install a new version the same way; the installer replaces the old one. Peter's own Mac doesn't need installers: it runs straight from the repo via `scripts/dev-link.sh <name>`, and the panel's reload button picks up changes.

## Notes

- Release tags are permanent once shared; fix mistakes with a new patch version (X.Y.Z+1) rather than moving a published tag.
- A version that was never published (no release page) can be redone freely: move the release commit and tag the new one.
- The panel footer shows `vX.Y.Z · build N`, so a user can report exactly what they're running.
