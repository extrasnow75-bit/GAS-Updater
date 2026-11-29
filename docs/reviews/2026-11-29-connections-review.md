# Review of the real connections (2026-11-29)

Four read-only reviews ran on commit f47c31a: code and efficiency, WCAG 2.2 AA accessibility, usability, and security. axe-core found 0 violations on the signed-out screen; `npm audit --omit=dev` found 0 vulnerabilities. Everything else was reviewed from the code. Fixed in the commit that adds this file unless listed under "Not fixed yet".

## Fixed

**Wrong writes and misleading results**
- Undo now trusts a backup only if it is in the script backups folder, is tagged for that document, was last changed by a signed-in account, was not edited after it was saved, and contains only script files of the right type and size. Before, any JSON file ID was accepted.
- Once a backup is saved and the write has started, the app never says "No files were changed". A timeout or failed read-back says the change may have happened and to run Check.
- An update refuses if the script was edited after Check, if the repo commit changed since Check, or if the document was checked on the other tab.
- An update that adds permissions (appsscript.json scopes) is refused unless "I approve the permissions change" is ticked in the confirm window. This is enforced in the main process.
- An earlier Check stops counting as soon as a new Check of that document fails.
- A failure to write the update history sheet is now reported instead of hidden.
- After an update or undo, the documents are read again before the run finishes, and the new status shows in the timeline.

**Sign-in**
- A saved sign-in is removed only when Google says `invalid_grant`. Before, any 400 or 401 (for example a wrong client secret) deleted both accounts.
- Token refresh has a 30-second timeout, runs once per account at a time, and no longer overwrites a sign-in or sign-out that happened while it waited.
- A second sign-in stops the first. Sign-out revocation sends the token in the body, not the address.
- Redaction now removes Google refresh tokens and sign-in codes.

**Drive**
- Folder listings and backup listings follow every page (up to 1,000 and 500 items). Responses over 20 MB are refused.
- A Docs API error while looking for a recorded script ID is shown as an error, not as "Script not found".

**First-test usability**
- "Script not found" now gives the steps (Extensions → Apps Script, copy the address, paste it). The button is "Save", shows "Checking…", reports errors in the row, re-ticks the document and announces the result.
- Check keeps "Script not found" documents ticked.
- The confirm window counts documents blocked by the safety switch as skipped, before "I understand".
- Practice run turns back on after every real update. The red button says "Update selected (for real)".
- The document tag is "Protected by safety switch: no TEST COPY in name". The banner explains that practice runs work on any document.
- Update and undo runs list what went wrong, grouped by cause.
- The undo window title says "Practice undo" or "for real".
- Setup's file field button is "Use this" (it was "Check", which clashed with Check selected).
- "By design cycle" says "(coming later)". "Copy logs" is sentence case. Timeline wording is "updated and confirmed".
- Help lists the 7 first-test steps, including the script address step.

**Accessibility**
- The confirm and undo dialogs return focus to the document list heading when the button that opened them is gone.
- Clear list and Save move focus on purpose.
- Setup errors, backup errors and script address errors are announced (`role="alert"`), and the address field gets `aria-invalid`.
- Run start is announced. The busy note sits outside the tab list and is announced. Tabs support Home and End.
- Each tab panel has an h2. The "Scripts and template" heading is no longer inside `<summary>`. RunPanel heading IDs are unique per tab.
- The timeline is `role="log"`. The progress bar has value text and a 3:1 fill colour.
- The setup toggle's name has a separator. The script address field has a focus ring. The sticky bar no longer covers focused rows (`scroll-padding-bottom`).

## Not fixed yet

- Client secret in the public CI download: move the secret to a protected GitHub Environment limited to manual runs or tags, and sign real builds. While the Google consent screen is in Testing, only the two test users can sign in. Needs a decision from Greg.
- Protect the default branch of all three script repos (required review, no force-push). Outside the code.
- An approved-commit list or signed release tags before updating many documents.
- Confirm turning the safety switch off with a native dialog.
- Accept only fine-grained GitHub tokens (classic `ghp_` tokens are still accepted).
- Run Google calls about 4 at a time; fetch private-repo files in parallel.
- Undo link for documents that are not checked, or show it only when backups exist.
- Focus handling after Sign in / Sign out / Save token / Remove in Initial setup, the ToolTable fix buttons and the reset confirmation; the DrivePicker status after a load error.
- A `.gs` and `.html` with the same base name (Apps Script rejects them).
