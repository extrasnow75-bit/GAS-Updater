# GAS Updater: decisions and requirements so far

Changes to the original plan ("Blueprint Script Updater"), as agreed with Greg.

- **Name:** the app is **GAS Updater**. It lives in this repo (`extrasnow75-bit/GAS-Updater`),
  not in Blueprint Tools. Work happens on a branch, not `main`.
- **Look, feel and error handling:** based on the Canvas Extractor Tools desktop app
  (`extrasnow75-bit/canvas-extractor-tools`). Error messages follow its rules
  (`electron/ipc/googleMessages.ts`, `src/components/ErrorText.tsx`): say what happened in plain
  words, what it means, and what to do next; no status codes; the technical cause comes last after
  "Details for support:", behind a "Show technical details" toggle with a Copy button; web
  addresses in a message are clickable; "Initial setup" appears in italics.
- **Drive picker:**
  - Choose individual files of any type that can hold a script (Docs, Sheets, Slides, Forms
    and so on) **and** whole folders.
  - Tick boxes, so several files and folders can be chosen at once.
- **Desktop app**, built like Extractor Tools (Electron + React + Tailwind), not an Apps Script
  web app.
- **Public repo:** anyone can download the app. That is fine: Google's own sharing decides who
  can change which documents. No client secret or token goes in the repo (same pattern as
  Extractor Tools' `googleConfig.ts`). A user allowlist is not needed.
- **Script sources:** main = `extrasnow75-bit/blueprint-tools-script` (public); experimental =
  `extrasnow75-bit/blueprint-tools-script-private` (private, needs a read-only GitHub token).
  To be confirmed.

## Google files found so far (extrasnow75 Drive connector)

- Blueprint template test copy: "Copy of Template Blueprint 6.0 for GAS Test (Nov 2026)",
  `1KKlxnDcBXZJ1vrNrVsb_k03CJM7sS8i_m-Bm7LDz4_A` (owned by extrasnow75). Good candidate for the
  Phase 0 test copy.
- Multi-semester list: only an Excel copy was found, "Copy of Multi-Semester List
  (11_02_2026.xlsx", `1GlhVqQUkVePmkxVPyA1GjNewxIAXxlQl`. The app needs the live Google Sheet.
- Quiz templates: Google Docs (the Quiz Creator app reads quizzes from Docs; "Quiz Questions
  Extraction Template" is a Doc). Whether they have their own script is to be confirmed.

## Test files

- For now, all work and testing uses **copies** of key documents in the extrasnow75 Drive.
  Greg will provide the addresses of the live documents later. Nothing touches live documents
  until then.

## Reuse from the Rubric Creator app (`extrasnow75-bit/Rubric-Creator-Desktop-App`)

- **Update Timeline:** copy the Deployment Timeline in `src/components/AnalyzeDeploySection.tsx`
  (the Analyze & Deploy screen), not the one in `Part3Upload.tsx`. A summary card ("N updated
  successfully" in green, "N failed" in red, progress bar, time taken, "What went wrong" grouped
  by cause), then the dark text log: one plain line per document, grey timestamp, green
  `✓ "name" updated successfully`, red `✗ "name" failed: reason`, an amber line saying what to do,
  and closing lines with the count and time. Copy Logs and Clear. The log sheet stays the
  permanent record.
- **Drive picker:** start from `src/components/DriveBrowser.tsx`, the app's own Drive browser
  (Google's Picker cannot run in a packaged desktop app). It needs multi-select with tick boxes
  for files of any type and folders.

## Initial setup: Templates card

- Holds the addresses of the **blueprint template** and the **quiz questions template** (both
  Google Docs), each set with Choose from Drive or by pasting. The main screen has a one-click
  link to add both templates to the documents list.

## One script source per kind of document

- Each script source is tied to one kind of document (Blueprints or Quizzes). A blueprint script is
  never pushed into a quiz, and the reverse.
- The quiz questions template has no script yet; Greg is working on one. Until a quiz script source
  is set, quizzes in the list are skipped, with the reason shown in the row and the Update Timeline.
- Later option: the Apps Script API can create a new script attached to a document that has none,
  so the app could add the quiz script to existing quizzes. To be confirmed in testing.

## Check compares with several sources at once

- "Check selected" compares each ticked document with every ticked source (for blueprints: Main
  and Experimental) in one pass, by file content. Each row says where the document stands against
  each source, e.g. "Main: out of date (3 files differ) · Experimental: matches exactly".
- Read-only: Check never changes anything. The same comparison code is meant for the planned
  "Blueprint Tools Version Check" in the blueprint menu.

## Per-file results, copy and export

- A blueprint has 13+ script files (a .gs and an .html per tool, plus appsscript.json). The Update
  Timeline lists, under each document, one line per file: updated or unchanged, with the file's
  "Last updated on YYYY-MM-DD at HH:MM TZ" stamp read from the top of the file. All main-repo code
  files carry it; appsscript.json cannot (JSON has no comments); Code10.gs and Sidebar10.html in the
  private repo have none yet.
- "Updated" vs "Unchanged": Google replaces every file on each upload, so the app compares
  content to say which files actually changed.
- **Copy results** (tab-separated, pastes as a table) and **Export to Google Sheet** (a new tab in
  the log sheet named "Update YYYY-MM-DD HH.MM"). Google Sheet chosen over CSV: the organisation
  works in Google, and a Sheet can be shared, filtered and sorted without a download/upload step.
- Export columns, one row per file per document: uploaded (date and time), Google account,
  document name, document address, script source (repo and branch), file, file's "Last updated"
  stamp, result (Updated / Unchanged / Failed: reason), backup link.
- Check also shows stamps ("document has 2026-09-12, Main has 2026-09-25") but decides by content.

## Choosing where each document updates from (by tool)

- Each checked blueprint gets **Update from: Main · Experimental** (Custom appears when any tool
  is changed). It sets the starting choice for every tool; the main screen's "For blueprints"
  source is the starting choice for every document. The row's tick box still decides whether the
  document is included, so there is no "Don't update" option.
- The **Tools and files** table is grouped by tool, not by file: a tool's .gs and .html files
  always move together. Each tool has one pick-one choice: Keep (or Don't add) · Main ·
  Experimental. A source without the tool is greyed out. Files not in GitHub get Keep · Remove.
- Safe defaults: a tool that is newer in the document than in the chosen source starts on Keep.
- Dependency warnings with one-click fixes (only fixes that actually clear the problem are
  offered). A document with an unfixed warning is skipped. Known dependencies: Code.gs builds the
  menu (must list every tool present); appsscript.json holds permissions (Create Video List needs
  Google Sheets access). The list of dependencies will be confirmed from the code when building.
- Confirm screen, Update Timeline and export all show which source each file came from.

## appsscript.json

- Checked like every other file, by content, with its own "Permissions" row. The row says in
  plain words what each source would add or remove (e.g. "Experimental adds Google Sheets access").
- Date stamp: JSON has no comments. To test in Phase 0 whether Google accepts an extra field in
  the manifest. If it does not, the stamp goes on a line in Code.gs's header
  ("appsscript.json last updated on ..."), and the app can also date it from the GitHub commit
  that last changed it. To be added when building (the user asked for it).

## Naming and layout changes (after mockup review)

- Repos are called **Main Repo** (blueprint-tools-script) and **Experimental Repo**
  (blueprint-tools-script-private) everywhere. The branch name "(main)" is no longer shown: it
  repeated the word Main and confused the two meanings. Branch only shown if it is ever not main.
- The **Script source** card on the main screen is removed: the per-document "Update from" choice
  replaces it. Every document starts on the Main Repo. A bar at the top of the list after Check,
  "Update every ticked blueprint from: Main Repo · Experimental Repo", switches many at once.
  The Initial setup card is renamed **GitHub repos** (Main Repo, Experimental Repo, Quiz Repo).
- "Log (Google Sheet)" renamed **Update history (Google Sheet)**: the permanent record, one row per
  document per update, plus a tab for each "Export to Google Sheet".
- Per-document toggle: once tools are mixed, the Update from buttons fade and the line says
  "Mixed". They stay clickable as a one-click reset (not disabled). When the choices again match
  one repo (counting tools where both repos are identical, and safe Keep defaults), that repo's
  button lights up again.

## Open links in the Drive picker

- Every file in the picker (and in step 2, "What's inside the folders") has an **Open ↗** link that
  opens it in the default web browser (Drive gives each file's web address; Electron's
  shell.openExternal opens it). Read-only: it does not tick, untick or change anything, and the
  picker stays open. The link is separate from the file name so clicking the name still ticks.
- The folder action is renamed **Look inside ›** so "Open" always means "open in the browser".
- Long file names wrap onto more lines in the picker (never cut off with "…"), including names
  with no spaces. The type label, Open link and Look inside stay on the first line, at the right.

## Test build (2026-11-26)

- First runnable app: the agreed screens in Electron + React + Tailwind, using example data only.
  No Google or GitHub connections, no tokens stored, nothing changes any real document. A yellow
  "Test build" note at the top of the window says so.
- Copied from Canvas Extractor Tools: title bar, ribbon, zoom control, error text and "Details
  for support" handling, window security settings, build tooling.
- Windows installer built by GitHub Actions (`.github/workflows/test-build.yml`) on every push to
  a claude/ branch, kept as a downloadable file on the run's page for 30 days. No release is
  published.
- "Up to date" means up to date with the Main Repo (every document starts on it). A document that
  matches the Experimental Repo exactly says so, and still shows as out of date with Main.
- Real updates (practice run off) need an extra "I understand" tick in the confirm dialog.

## After the four reviews (2026-11-26)

- Check / Update buttons and Practice run moved to a bar pinned to the bottom of the window.
  "Check compares with" sits above the list. Tool tables start closed (Open all / Close all).
- "Mixed" Update from: dashed border, readable text; choosing a repo asks before replacing the
  tool-by-tool choices.
- Tags: "Not in document" (was "Missing"); "Same date, different content" is amber, not red.
  A document is "Out of date" or "Up to date" against the Main Repo; extra files are a note.
- Real update: red header and button, "for real" title, and an "I understand" tick. After a
  practice run the main button is "Update for real…".
- Warnings say cause, then "Choose one:" with real buttons; a document with a warning is
  skipped; the confirm dialog links to it ("Go to …").
- Facts the warnings need (menu items in Code.gs, permissions in appsscript.json) are now read
  from each file's data instead of example markers, ready for real files.

## Support contacts (2026-11-28)

- gregsnow@boisestate.edu and extrasnow75@gmail.com stay public in the repo and the app as the
  support contacts, as in the other eCampus apps. Confirmed by the owner.

## Quiz questions template (2026-11-28)

- The quiz questions template is the "Template Quiz" Google Doc,
  https://docs.google.com/document/d/140akYR1xZSXZq-2mk0zt5LP0uDtKmCth9BX8Hfs73Bo/edit
  (the same document Canvas Extractor Tools' quiz settings link to). Confirmed by the owner.
  It is not visible to the extrasnow75 Drive, so it is probably owned by the Boise State account;
  a TEST COPY in the extrasnow75 Drive is needed before any quiz testing.
- The test build shows it as the example value in Initial setup and in the example Drive.

## Tabs per script set (mockup, 2026-11-28)

- Two tabs under Initial setup: **Blueprint Tools** and **Quiz Formatter** (named as in the
  Google Docs menus), each with its own documents, choices and results. One run at a time.
- Initial setup keeps only shared items (Google accounts, GitHub token, multi-semester list,
  backup folder, update history). Repos and templates move to a folded "Scripts and template"
  card at the top of each tab.
- Quiz Formatter tab: one repo (canvas-classic-quiz-question-formatting-GAS), one file, Template
  Quiz; statuses Up to date / Old version / No script; no tool table. Update stays unavailable
  until the rewritten Quiz Formatter (modelled on Canvas Quiz Creator's fixes) is in the repo.
- The "Add documents" card is renamed **Update GAS in Documents** on both tabs.

## Tabs built into the test build; naming (2026-11-28)

- The app now has the Blueprint Tools and Quiz Formatter tabs as designed in the mockup.
  Documents added from anywhere go to the tab they belong on (the note says where).
- "Backup folder" is renamed **Script backups folder**, with a line saying what it is for.
- Picker rows: the file type, "Blueprint"/"Quiz" chip and "Goes on the … tab" note sit under
  the file name, so the name always has the full width (it was squeezed to one letter per line
  on narrow screens).

## Undo from backup (2026-11-28)

- Named **Undo from backup** everywhere (the owner's choice of wording).
- After a real update, the results offer "Undo from backup" for the whole update, using the
  backups that update made. Each blueprint with backups has "Undo from backup…" beside its Open
  link, to choose any backup (newest first).
- Same safety as an update: shows the file-by-file changes first, practice run by default, red
  confirm and "I understand" for a real undo, and the current script is backed up first so an
  undo can itself be undone. Recorded in the timeline and update history.
- Quiz Formatter tab: no undo until updates exist there.

## Real connections (2026-11-29)

- Google Cloud project "GAS Updater" (ID gen-lang-client-0057747186), External, Testing, test
  users gregsnow@boisestate.edu and extrasnow75@gmail.com. Desktop OAuth client; the client ID is
  in electron/ipc/googleConfig.ts, the secret is the repository secret
  MAIN_VITE_GOOGLE_CLIENT_SECRET (compiled into the main process only).
- Scopes: script.projects (read and replace scripts) and drive (browse in the app's own picker,
  read edit access, save backups and the history in folders the person chooses). drive.file was
  not enough for browsing and for user-chosen folders. Docs and Sheets requests use the drive scope.
- GitHub: each run pins every repo to one commit; files read at that commit; the commit is
  recorded in the update history. Main Repo blueprint-tools-script@master, Experimental Repo
  blueprint-tools-script-private@main (token), Quiz Formatter Repo
  canvas-classic-quiz-question-formatting-GAS@main.
- Finding a document's script: the named range GAS_UPDATER_SCRIPT_ID:<id> if the template
  records it, otherwise a script ID pasted in the document's row (saved). Every use checks the
  script's parentId is that document.
- Update order: only documents checked this session; safety switch (TEST COPY only, on by
  default); parentId check; backup JSON in the script backups folder (tagged with the document
  ID); replace; read back and compare; update history row per file.
- Tools, menu items, permissions and "needs" are worked out from the real files (menu labels from
  Code.gs addItem, functions defined, SpreadsheetApp etc. used, oauthScopes), not a fixed list.
- Not yet: By design cycle (needs the live multi-semester list), Quiz Formatter updates.

## Releases page: Mac installation section (2026-11-30)

- When the release workflow is built, its release-notes template must include Brian Martin's
  "Installing on a Mac" section word for word, after "Installing on Windows" and before "Already
  have an earlier version?". Only APP NAME (GAS Updater) and REPO (__REPO__ in the template) change.
  Full text and the rest of the plan: docs/release-plan.md.
