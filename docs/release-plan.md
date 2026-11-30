# Plan for the official GitHub releases page

Not built yet. Read this before writing `.github/workflows/release.yml`.

## Model to follow

Copy `.github/workflows/release.yml` from `extrasnow75-bit/canvas-extractor-tools`:

- It runs when a `v*` tag is pushed, and it can also be run by hand from the Actions tab, which only builds.
- It builds on `windows-latest` and `macos-latest`. The Google client secret comes from the repository secret `MAIN_VITE_GOOGLE_CLIENT_SECRET`.
- It checks that `RELEASE_NOTES.md` starts with "What's new in vX.Y.Z".
- It renames the installers to `GAS-Updater-WINDOWS-<ver>.exe`, `GAS-Updater-MAC-APPLE-SILICON-<ver>.dmg` and `GAS-Updater-MAC-INTEL-<ver>.dmg`.
- It writes `notes.md` from a quoted heredoc template, then fills it in with `sed`, using `__VER__` for the version and `__REPO__` for the repository.
- It publishes with `gh release create`, and a tag containing a hyphen becomes a pre-release.

Change "Canvas Extractor Tools" to **GAS Updater** throughout. That is the `productName` in `package.json`, and it is the name macOS shows in the Applications folder. Also change the Help Center link and the "Canvas token" wording to fit this app.

## Required: Mac installation section (Greg, 2026-11-30)

The Mac section is written by Brian Martin. It is based on his notes in this Google Doc: https://docs.google.com/document/d/1QzS9MO3qloWCivD1MrISsRSrQWPjS6esVJ0p6IxhWHA/edit

- **Use the text word for word.** Only two changes are allowed:
  - APP NAME becomes **GAS Updater**.
  - REPO becomes the repository. In the workflow template, write `__REPO__`; the workflow's `sed` step turns it into `extrasnow75-bit/GAS-Updater`.
- **Placement:** after "Installing on Windows" and before "Already have an earlier version?".
- **This section replaces the shorter Mac section in the Extractor Tools template.** The Extractor workflow's Mac section is not in this format yet.
- **Put it in the workflow's release-notes template**, so that every release gets it automatically. Do not put it in `RELEASE_NOTES.md`, which is rewritten for every version.
- **Indentation:** inside the workflow's `run: |` block, indent these lines like the rest of the heredoc. YAML removes that shared indentation, so the published text comes out exactly as below.
- **Before the first release, check that `__REPO__` was replaced:** run `cat notes.md` in the workflow log, or open the release page.

### Text for the workflow template

````markdown
## Installing on a Mac

1. Go to GitHub to download latest release of the GAS Updater: https://github.com/__REPO__/releases
2. Look at the two download options for Mac, and download the .dmg file to your computer.
   - **Note from Brian:** I had to download the Intel version. The other one (for M1 processors and later) didn’t allow me to bypass security settings, so you may need to do the same. Then click on the .dmg file to open it.
3. Move the downloaded file over into the Applications folder.
4. Click on the app (now located in your Applications folder).
5. You’ll see the following message appear: “Apple could not verify “GAS Updater” is free of malware that may harm your Mac or compromise your privacy.” Click **Done**.
6. Within the System Settings, do a search for Gatekeeper.
7. Under Security, you’ll see the following message: “GAS Updater” was blocked to protect your Mac.” Click the button that says **Open Anyway.**
8. A warning message will appear, asking “Open “GAS Updater”?” Click **Open Anyway.**
9. Enter your computer’s (Administrator’s) username and password.
10. The app’s dashboard will then appear.

**If macOS says the app "is damaged and can't be opened"** (this is common on Mac computers with Apple Silicon, M1 or later), the steps above will not get past it. Instead, open **Terminal** (in Applications → Utilities), paste this line, and press Return:

```
xattr -dr com.apple.quarantine "/Applications/GAS Updater.app"
```

Then open the app normally. You will need to do this once per version you install.

Note: You may need to sign out of your Google account, then sign in again for this to function properly. You’ll need to do this periodically because we don’t pay Google to have these apps recognized as an official, recognized app.

*Mac instructions by Brian Martin.*
````

### Text to paste into a release page by hand

This is the same text with the repository filled in. Use it if a release is ever edited on GitHub directly.

````markdown
## Installing on a Mac

1. Go to GitHub to download latest release of the GAS Updater: https://github.com/extrasnow75-bit/GAS-Updater/releases
2. Look at the two download options for Mac, and download the .dmg file to your computer.
   - **Note from Brian:** I had to download the Intel version. The other one (for M1 processors and later) didn’t allow me to bypass security settings, so you may need to do the same. Then click on the .dmg file to open it.
3. Move the downloaded file over into the Applications folder.
4. Click on the app (now located in your Applications folder).
5. You’ll see the following message appear: “Apple could not verify “GAS Updater” is free of malware that may harm your Mac or compromise your privacy.” Click **Done**.
6. Within the System Settings, do a search for Gatekeeper.
7. Under Security, you’ll see the following message: “GAS Updater” was blocked to protect your Mac.” Click the button that says **Open Anyway.**
8. A warning message will appear, asking “Open “GAS Updater”?” Click **Open Anyway.**
9. Enter your computer’s (Administrator’s) username and password.
10. The app’s dashboard will then appear.

**If macOS says the app "is damaged and can't be opened"** (this is common on Mac computers with Apple Silicon, M1 or later), the steps above will not get past it. Instead, open **Terminal** (in Applications → Utilities), paste this line, and press Return:

```
xattr -dr com.apple.quarantine "/Applications/GAS Updater.app"
```

Then open the app normally. You will need to do this once per version you install.

Note: You may need to sign out of your Google account, then sign in again for this to function properly. You’ll need to do this periodically because we don’t pay Google to have these apps recognized as an official, recognized app.

*Mac instructions by Brian Martin.*
````

## Also when releases are set up

- In `docs/kb-article-draft.md`, replace the ⏳ Mac line under Installing with the steps above, or a link to them. Also replace the ⏳ release-page links.
- First decide where the client secret is kept: see the open item in `docs/reviews/2026-11-29-connections-review.md`.
