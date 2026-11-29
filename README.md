# GAS Updater

A desktop app (Windows and Mac) that pushes the latest Blueprint Tools Apps Script from GitHub
into many Google documents at once, checks which documents are out of date, and keeps a record
of every update.

## Status: first working version (testing)

The app now signs in to Google and reads the real Blueprint Tools repos on GitHub. Check reads
each document's real script, Update replaces it (after saving a backup), and Undo from backup
puts it back. While testing, a **safety switch** (Initial setup, on by default) lets Update and
Undo change only documents with **TEST COPY** in their name. Check works on any document.

Not yet connected: *By design cycle* (needs the live multi-semester list), and updates on the
Quiz Formatter tab (the Quiz Formatter script is being rewritten).

### First test, step by step

1. **Initial setup:** Sign in with Google (an account on the app's test-user list), choose the
   **Script backups folder**, and leave the safety switch on.
2. **Blueprint Tools tab:** *Choose blueprints from Drive* and add your TEST COPY blueprint.
3. **Check selected.** If it says *Script not found*, open the document, choose
   Extensions → Apps Script, copy the editor's address, paste it in the row and choose
   *Save script ID*.
4. Look at **Tools and files**, then **Update selected (practice)**: nothing changes.
5. **Update for real** on the TEST COPY. Check again: it should say *Up to date*.
6. **Undo from backup**, practice first, then for real. Check again.
7. Open the **update history** sheet and the backup in the script backups folder.

## Getting it on Windows

1. Open the repo on GitHub, choose **Actions**, then the latest **Test build** run with a green tick.
2. Under **Artifacts**, download **GAS-Updater-Windows** (you need to be signed in to
   GitHub). It is a .zip file holding the installer.
3. Unzip it and double-click the `.exe`. Windows will say **"Windows protected your PC"**: choose
   **More info**, then **Run anyway**. This appears because the app is built in-house.

## For developers

- `npm install`, then `npm run dev` to run it, `npm test` for the tests, `npm run typecheck`.
- Same stack and layout as Canvas Extractor Tools: Electron, React and Tailwind, built with
  electron-vite and electron-builder.
- `src/logic/compare.ts` holds the comparison and choice rules (pure functions, tested in
  `compare.test.ts`). `src/logic/exampleData.ts` holds the test build's example data.
- `mockups/` holds the clickable design mockups; `spike/` holds the Phase 0 feasibility test
  script; `docs/decisions.md` records every design decision.
