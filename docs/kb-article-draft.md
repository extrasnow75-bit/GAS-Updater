# **GAS Updater Desktop App**

## Draft KB Article

*Draft written November 2026 for the first working version. Parts marked ⏳ are not built yet. Links marked **(add link)** are still to be filled in. Figures are placeholders for screenshots to be taken during testing.*

# **Introduction**

This desktop app saves whoever maintains Blueprint Tools the work of opening every blueprint's Apps Script editor and pasting new script files in by hand.

Every blueprint carries its own copy of the Blueprint Tools scripts: 13 or more files (a `.gs` file and an `.html` file for each tool, plus `appsscript.json`). When a tool is fixed or improved, every blueprint made before the change keeps the old version. GAS Updater does four things:

  - **Checks** any number of blueprints and says which ones are out of date, file by file, compared with the **Main Repo** and the **Experimental Repo** on GitHub.
  - **Updates** the ones you tick, from the repo you choose, either for the whole document or tool by tool.
  - **Backs up** each document's current script before changing it, and records every update in the **update history** sheet.
  - **Undoes** an update from that backup, for one document or a whole run.

The app changes **only the script** attached to a document. It never changes a document's text, never deletes a document, and never touches a document you did not tick. **Practice run** is on by default, so a run shows what *would* happen without changing anything.

**Who it is for:** the people who maintain Blueprint Tools and the blueprint and quiz templates. Most IDCs never need it: the blueprints they work in are kept current by whoever runs it.

**Figure 1:** The app's opening screen

## **Why use this app instead of updating scripts by hand?**

This app has been built to:

  - compare every file by its **content**, not just its date, so a file someone edited inside a document is still caught;
  - let you choose tool by tool, and warn you when a choice would break a tool (for example, a tool with no menu item);
  - back up every document before changing it, and read the script back afterwards to confirm it matches what you chose;
  - refuse to change anything that has changed since you checked it;
  - keep a record of every change in a Google Sheet.

## **How many documents can it update at a time?**

There is no set limit: the app works through the ticked documents one at a time and shows each one in the timeline as it goes. Each document takes a few seconds. ⏳ The largest batch has not been tested yet; this section will be updated after the first real runs.

# **What changed in the latest version**

⏳ Changes will be listed on the [release page](https://github.com/extrasnow75-bit/GAS-Updater/releases/latest), so this article does not carry version history.

-----

# **Installing the App**

**GAS Updater is a desktop app that you install on your computer**, like Canvas Extractor Tools and Canvas Rubric Creator, and it looks and works the same way. It does not require any coding tools or know-how to use.

Download it from the following GitHub page: [GAS Updater releases page](https://github.com/extrasnow75-bit/GAS-Updater/releases/latest) ⏳

**Until the first release:** test builds for Windows are on the repo's [Actions page](https://github.com/extrasnow75-bit/GAS-Updater/actions). Open the latest **Test build** run and download **GAS-Updater-Windows** under **Artifacts** (you need to be signed in to GitHub). Unzip it to get the installer.

## **Different Versions**

  - **Windows:** GAS-Updater-WINDOWS-\<version\>.exe
  - **Mac:** ⏳ Mac versions will follow, with the same two files (newer Apple Silicon and older Intel) and the same install steps as Canvas Rubric Creator.

Ignore the two **"Source code"** links on the release page. GitHub adds those to every release automatically, and they are not the app.

-----

## **Installing the Windows Version**

Double-click the `.exe` to install. Windows will show a blue screen saying **"Windows protected your PC."** Click **More info**, then **Run anyway**. It appears because the app was built in-house rather than distributed through the Microsoft Store, not because anything is wrong with it. You will see it again each time you install a new version.

**Figure 2a:** "Windows protected your PC"

**Figure 2b:** More info → Run anyway

## **Help with Installing**

If you have trouble installing the app, contact Greg Snow (gregsnow@boisestate.edu or extrasnow75@gmail.com).

-----

# **Initial Setup (After Installation)**

Before using the app, you need to complete **Initial setup**. Everything you set is remembered, so you only do this once. The panel shows how many required items are left, closes by itself once they are done, and can be reopened from its blue header at any time.

**Figure 3:** Initial setup

**1. Your Google account must be on the app's test-user list — ask before your first use.** While the app is in Google's testing mode, only listed accounts can sign in. **Contact Greg Snow to be added**, or sign-in will fail with a message about the app not being verified.

**2. Turn on the Apps Script API — once for each Google account.** Without it, Google refuses every check and update.

> Open [script.google.com/home/usersettings](https://script.google.com/home/usersettings) while signed in to the account, turn on **Google Apps Script API**, and wait a minute.

**3. Sign in with Google — required.** Click **Sign in with Google**. Your normal browser opens; sign in there and leave every box ticked on Google's screen. The app picks it up. You can add a **second Google account** (for example your Boise State account and a personal one) and switch between them from the account button at the top of the window. The account must be able to **edit** the documents you want to update.

The first time, Google may show a warning screen. Click **Advanced**, then **Go to GAS Updater**. The app has not been through Google's public review, which is not required for internal use.

**4. Choose the Script backups folder — required.** Nothing is ever changed without a backup, so the app needs a folder to save them in. Click **Choose from Drive**, or paste the folder's address and click **Use this**. The eCampus folder is in **Key Documents** below.

**5. A GitHub token — only for the Experimental Repo.** The Main Repo is public and needs no token.

> On GitHub, open **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. Give it a name such as "GAS Updater", **set an expiry date**, choose **Only select repositories** and pick **blueprint-tools-script-private**, and under **Repository permissions** set **Contents** to **Read-only**. Click **Generate token** and **copy it immediately**: GitHub will not show it again.

Paste it into **GitHub token** and click **Save token**. It is stored encrypted on your own computer and is sent only to GitHub. **Remove** in the app clears the copy on your computer; deleting the token on GitHub is what kills the token itself.

**6. Optional files.** **Update history** (a Google Sheet: if left empty, the app creates "GAS Updater update history" in the backups folder the first time it updates something), the **Multi-semester list** (⏳ for **By design cycle**), and the **Blueprint** and **Quiz questions templates**.

**7. Safety while testing — on by default.** With **Only change documents with "TEST COPY" in their name** ticked, the app will check and practise on any document, but a real update or undo only changes documents whose name contains **TEST COPY**. A yellow banner at the top of the window reminds you it is on. Turn it off only when you are ready to update live documents.

## **Why a Desktop App and Not a Website?**

The primary reason is security.

To update scripts, the app holds a Google sign-in that can change the code in every document your account can edit, and possibly a GitHub token. In a browser, those would sit alongside everything else the browser stores, where extensions and other pages could try to reach them. In this app they live in your computer's own keychain (Windows Credential Manager or the macOS Keychain), and the visible part of the app is never given them. The window cannot make network requests at all; every call to Google and GitHub is made by the app's background half.

Being honest about the limit: this closes the *browser* risk, which is the realistic one. It does not defend against malware already running as you on your own computer.

-----

# **What The App Does**

## **Two tabs**

The app has one tab for each set of scripts it keeps up to date. Each tab has its own documents, choices and results, and only one run happens at a time.

  - **Blueprint Tools:** the scripts behind the Blueprint Tools menu in every blueprint. Most of this article is about this tab.
  - **Quiz Formatter:** the script behind the Quiz Formatter menu in quiz question documents made from Template Quiz. ⏳ The Quiz Formatter is being rewritten to fix quiz questions the way Canvas Quiz Creator does. Until then, this tab can check quiz documents but not update them.

**Figure 4:** The two tabs

## **Words used in the app**

| Term | Meaning |
| :---- | :---- |
| **Main Repo** | The public GitHub repository holding the released Blueprint Tools scripts. |
| **Experimental Repo** | The private GitHub repository holding tools still being tried out, such as Create Video List. |
| **Tool** | One item in the Blueprint Tools menu. Most tools are a pair of files (for example `Code9.gs` and `Sidebar9.html`), and the pair always moves together. |
| **Permissions** | The `appsscript.json` file, which says what the tools are allowed to do (for example, use Google Sheets). |
| **Practice run** | Goes through every step but changes nothing. On by default, and turned back on after every real run. |
| **"Last updated" stamp** | The date and time near the top of every Blueprint Tools file, e.g. *Last updated on 2026-09-12 at 21:14 MDT*. |
| **Safety switch** | The **TEST COPY** setting in Initial setup. |

## **Adding documents**

The **Update GAS in Documents** card offers three ways in, and they all go into one list with no duplicates:

  - **By design cycle** ⏳ (coming later): every blueprint in a design cycle, from the multi-semester list.
  - **Choose blueprints from Drive:** browse My Drive, Shared drives and Shared with me. Tick single files or whole folders; step 2 shows what is inside the folders so you can untick anything you do not want. Long names wrap, and every item has an **Open** link.
  - **Paste document addresses**, one per line, then click **Add**.

**Figure 5:** Choosing blueprints from Drive

## **Check**

**Check selected** reads each ticked document's script and compares it with the Main Repo and the Experimental Repo (untick either under **Check compares with**). It always uses the latest commit of each repo, and the timeline says which commit.

Each document gets a status:

| Status | Meaning |
| :---- | :---- |
| **Up to date** | Matches the Main Repo exactly. |
| **Out of date** | Differs from the repos it was compared with. A line underneath says how. |
| **Script not found** | The app could not find the document's script. Paste its address in the row (see **Script not found** below). |
| **No permission** | You can view the document but not edit it. |
| **Problem** | Something went wrong reading it. The row says what, with **Show technical details** for support. |

Documents that are out of date or need their script address stay ticked; up-to-date ones are unticked. The **Check Timeline** at the bottom lists each document in green, amber or red, and **What went wrong** groups any problems by cause, so ten documents failing for one reason are explained once.

## **Script not found**

The app finds a document's script in one of two ways: the document has recorded its own script ID (⏳ blueprints made from an updated template will do this by themselves), or you paste it once. For any other document:

> In the document choose **Extensions → Apps Script**. When the editor opens, copy the address from the browser's address bar (it contains **/projects/**). Paste it into the box in that document's row and click **Save**.

**A document with no script yet** (for example, a blueprint that never had Blueprint Tools) works the same way. Choosing **Extensions → Apps Script** creates an empty script, which is fine. Paste its address, click **Save**, and run **Check**. The update then adds every tool from the repo you choose.

The app checks that the script really belongs to that document before using it, and remembers it from then on.

## **Choose where each document updates from**

Under each out-of-date blueprint:

  - **Update from: Main Repo · Experimental Repo** sets the choice for the whole document. To set many at once, use **Update every ticked document from** at the top of the list.
  - **Tools and files** opens a table with one block per tool, showing each file's "Last updated" date in the document, in the Main Repo and in the Experimental Repo. Each tool has a choice of **Keep · Main Repo · Experimental Repo** (or **Don't add**, if the document does not have that tool yet). Once tools are mixed, the line says **Mixed**.

**Figure 6:** The Tools and files table

Tags in the table say what kind of difference each file has:

| Tag | Meaning |
| :---- | :---- |
| **Newer in GitHub** | The document is behind. The usual case. |
| **Not in document** | A newer tool the document does not have yet. |
| **Not in Main Repo** | The document has a file the Main Repo does not. |
| **Document is newer** | Updating would go backwards. The app starts these on **Keep**. |
| **Same date, different content** | Someone edited the file inside the document without changing its date. |

**Warnings:** if a choice would break a tool, an amber box explains the problem and offers buttons that fix it. For example, choosing the Experimental Repo's Create Video List with the Main Repo's menu would leave the tool with no menu item. A document with an unfixed warning is skipped.

## **Update**

**Update selected (practice)** opens a summary of exactly what will change in each document: which tools come from which repo, what is kept and what is removed. Documents that cannot be updated are listed with the reason: **Needs a choice** (with a **Go to** link), **Nothing to change**, or **Skipped** (for example, protected by the safety switch).

With **Practice run** off, the window turns red, says **for real**, and asks you to tick **I understand**. If the update changes **Permissions**, a second box asks you to approve that too: people who open those blueprints will be asked by Google to allow the new access the next time they use the menu.

**Figure 7:** The confirm window for a real update

For each document the app then:

1.  Checks that the script still belongs to the document, and has not been edited since you checked it.
2.  Saves a backup of the current script in the Script backups folder, named like *BIOL 1010 Blueprint script backup 2026-11-25 14.14*.
3.  Replaces the script with the files you chose.
4.  Reads the script back and confirms every file matches.
5.  Adds a row per file to the update history sheet.

If anything goes wrong after the backup is saved, the app does **not** say "nothing was changed": it says the update may not have finished and asks you to run Check, and the backup is there either way.

The **Update Timeline** shows one line per file per document (updated, added, removed or unchanged, which repo it came from, and its "Last updated" stamp), then each document's new status.

## **Results**

  - **Copy results** copies a table (one row per file per document) that pastes into any Google Sheet or Doc.
  - **Export to Google Sheet** adds a tab with the same table to the update history sheet.
  - **Open the update history** and **Open backup** links take you to the sheet and the backups.
  - **Update for real…** (after a practice run) and **Undo from backup** (after a real run) start the next step with the same documents.

## **Undo from backup**

  - **Undo a whole update:** after a real update, click **Undo from backup** in the results. Every document that update changed goes back to the backup that update made.
  - **Undo one document, from any backup:** click **Undo from backup…** beside a checked blueprint's **Open** link and choose a backup (newest first). This lets you go back further than the last update.

The window lists what will happen, file by file. Practice is on by default; a real undo turns the window red and asks you to tick **I understand**. The app saves the current script before undoing, so an undo can itself be undone.

**For safety, the app only uses a backup that** is in the Script backups folder, is tagged as one of that document's backups, was last changed by an account signed in to the app, and has not been edited since it was saved. Anything else is refused with the reason.

If the backup has older **Permissions**, they go back too, and any tool that needed the newer permissions stops working until the document is updated again.

# **What The App Does Not Do**

  - **It does not change a document's text**, formatting or tabs. Only the attached script changes.
  - **It does not delete documents**, or touch documents you did not tick.
  - **It does not add a script to a document that has none.**
  - **It does not update quiz documents yet.** ⏳ Not until the Quiz Formatter rewrite is done.
  - **It does not judge whether a tool works.** It puts the files you chose into the document; testing the tools is still up to you.

# **What You Have To Do After**

  - **Open one updated blueprint** and try the Blueprint Tools menu, especially after a Permissions change.
  - **Tell the people who use those blueprints** if Permissions changed: they will be asked to click **Allow** once.

-----

# **How To Use The App**

**First run only:** complete **Initial setup** (above): get added as a test user, turn on the Apps Script API, sign in with Google, choose the Script backups folder, and add a GitHub token if you need the Experimental Repo.

**Every run:**

1.  On the **Blueprint Tools** tab, add blueprints with **Choose blueprints from Drive** or by pasting their addresses.
2.  Click **Check selected** in the bar at the bottom of the window.
3.  For any **Script not found**, paste the Apps Script editor address in its row and click **Save**.
4.  Look at each out-of-date document. Change **Update from**, or open **Tools and files** to choose tool by tool. Fix any amber warning.
5.  Leave **Practice run** on and click **Update selected (practice)**. Read the summary and the timeline.
6.  When it looks right, click **Update for real…** in the results, tick **I understand** (and the permissions box, if shown), and click **Update for real**.
7.  Use **Copy results** or **Export to Google Sheet** if you want a record beyond the automatic update history.

**Trying it for the first time:** keep the safety switch on, make a copy of a blueprint with **TEST COPY** in its name, and go through the steps above on that copy, ending with **Undo from backup** and another **Check**. The same steps are in the app under **Help Center & More**.

Every document in the app has an **Open** link that opens it in your web browser, so you can make sure it is the right one. Opening a link never ticks or changes anything.

# **Troubleshooting**

| What you see | What to do |
| :---- | :---- |
| **Script not found** | In the document choose **Extensions → Apps Script**, copy the address from the browser's address bar, paste it in the document's row and click **Save**. |
| **No permission**: "You can view this document but not edit it" | Ask the document's owner for edit access, or switch to the Google account that has it, then run Check again. |
| "The Apps Script API is switched off for this Google account" | Turn on **Google Apps Script API** at [script.google.com/home/usersettings](https://script.google.com/home/usersettings) for that account, wait a minute, and try again. |
| "Not changed: … does not have TEST COPY in its name" | The safety switch is on. Use a TEST COPY, or turn the switch off in **Initial setup** when you are ready for live documents. |
| "Not changed: the script … was edited after you checked it" or "the … Repo changed after you checked" | Run **Check selected** again, review the choices, and update. |
| "Not changed: this update would give the script new permissions" | Tick the permissions box in the confirm window if you meant it. |
| "The update may not have finished" | Run Check on that document. The backup was saved first, so **Undo from backup** is available if needed. |
| An amber warning under a document | Choose one of the buttons in the warning. The document is skipped until you do. |
| "The GitHub token saved in Initial setup cannot open…" or "…no longer works" | The token was made without access to the Experimental Repo, or it has expired. On GitHub, make a new fine-grained token: under **Repository access** choose **Only select repositories** and pick blueprint-tools-script-private; under **Permissions** set **Contents** to **Read-only**. In **Initial setup**, choose **Remove** next to the saved token, paste the new one, and run **Check** again. |
| "Your Google sign-in has expired", about once a week | Expected while the app is in Google's testing mode. Sign in again from **Initial setup**. |
| Google sign-in fails saying the app is not verified, with no **Advanced** link | Your account is not on the test-user list. Contact Greg Snow. |
| "Google signed you in, but not every permission … was allowed" | Sign out of that account in **Initial setup**, sign in again, and leave every box ticked on Google's screen. |
| Text is too small to read | Use the **Text size** buttons at the top of the window. **Ctrl** and **+** or **−** do the same, and **Ctrl 0** resets. |
| Something failed and you need help | Click **Copy logs** in the timeline, or **Show technical details** under the error, and send it to Greg Snow (gregsnow@boisestate.edu or extrasnow75@gmail.com). Tokens are removed from the copied text. |

# **Updates**

⏳ The app will check for a newer version when it starts and show a bar at the top if one exists, as the other eCampus apps do. Updates are never installed automatically. Download the new version and install it over the top of the old one; your Google sign-ins, GitHub token and settings are kept.

**On Windows: do not uninstall the old version first, and accept the folder the installer offers.** The installer finds the existing copy and replaces it. **Close GAS Updater before you run the installer**, or Windows reports that files are in use and the install fails.

# **Key Documents, Folders and Links**

| What | Link | Notes |
| :---- | :---- | :---- |
| GAS Updater (download) | [Releases page](https://github.com/extrasnow75-bit/GAS-Updater/releases/latest) | ⏳ No release yet. Test builds: [Actions page](https://github.com/extrasnow75-bit/GAS-Updater/actions) |
| GAS Updater (code) | [github.com/extrasnow75-bit/GAS-Updater](https://github.com/extrasnow75-bit/GAS-Updater) | |
| Main Repo | [github.com/extrasnow75-bit/blueprint-tools-script](https://github.com/extrasnow75-bit/blueprint-tools-script) | Public. The released Blueprint Tools. |
| Experimental Repo | [github.com/extrasnow75-bit/blueprint-tools-script-private](https://github.com/extrasnow75-bit/blueprint-tools-script-private) | Private. Needs a GitHub token. |
| Quiz Formatter repo | [github.com/extrasnow75-bit/canvas-classic-quiz-question-formatting-GAS](https://github.com/extrasnow75-bit/canvas-classic-quiz-question-formatting-GAS) | ⏳ Updates disabled until the rewrite. |
| Script backups folder | [Script backups folder](https://drive.google.com/drive/folders/1F4ixX07w9DEl9qOyLopGjYYKHLPULdbL) | A copy of each document's script is saved here before every change. |
| Update history (Google Sheet) | **(add link)** | Created by the app in the backups folder on the first real update, if none is chosen. |
| Multi-semester list (Google Sheet) | **(add link)** | ⏳ For **By design cycle**. |
| Blueprint template | [Template Blueprint (TEST COPY)](https://docs.google.com/document/d/1KKlxnDcBXZJ1vrNrVsb_k03CJM7sS8i_m-Bm7LDz4_A/edit) | A test copy for now. Replace with the live template once testing is done. |
| Quiz questions template | [Template Quiz](https://docs.google.com/document/d/140akYR1xZSXZq-2mk0zt5LP0uDtKmCth9BX8Hfs73Bo/edit) | |
| Apps Script API setting | [script.google.com/home/usersettings](https://script.google.com/home/usersettings) | Turn on once per Google account. |
| GitHub token instructions | [Creating a fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token) | Only needed for the Experimental Repo. |
| Google Cloud project | [GAS Updater credentials](https://console.cloud.google.com/apis/credentials?project=gen-lang-client-0057747186) | Sign-in settings and the test-user list. Maintainers only. |
| Blueprint Tools KB article | [Blueprint Tools](https://boisestateecampus.atlassian.net/wiki/spaces/EKB/pages/5133959171/Blueprint+Tools) | What each tool in the menu does. |

# **Related References**

  - [Blueprint Tools](https://boisestateecampus.atlassian.net/wiki/spaces/EKB/pages/5133959171/Blueprint+Tools): the tools whose scripts this app keeps up to date
  - Canvas Extractor Tools and Canvas Rubric Creator: the other eCampus desktop apps, which install and work the same way
  - Template Blueprint (live) **(add link)**

# **Feedback**

If you would like to request a new feature or need to report a bug, use the App Suggestions Document **(add link)**, which will also be linked from inside the app under **Help Center & More**. Then tag gregsnow@boisestate.edu.

-----

# **Maintenance**

*Audience: whoever takes over this app. You do not need a computer science degree — you need to be comfortable installing things, running commands, and reading code with an AI assistant's help. This section explains* ***why*** *things are the way they are.*

## **Getting it running**

**Repo:** [github.com/extrasnow75-bit/GAS-Updater](https://github.com/extrasnow75-bit/GAS-Updater)

You need [Node.js](https://nodejs.org) (the LTS version) and git. Then:

```
git clone https://github.com/extrasnow75-bit/GAS-Updater.git
cd GAS-Updater
npm install
npm run dev
```

| Command | What it does |
| :---- | :---- |
| `npm run dev` | Run the app locally with live reload |
| `npm run typecheck` | Check both halves for type errors. **Run before committing.** |
| `npm test` | Run the tests once. **Also run before committing.** |
| `npm run build` | Build a real installer into `release/` |

Every push to a `claude/` branch builds a Windows test installer on GitHub Actions (`.github/workflows/test-build.yml`). ⏳ A release workflow, triggered by a version tag, will follow the one in Canvas Rubric Creator.

## **Where to change things**

| If you want to change... | Start here |
| :---- | :---- |
| Which repos and branches each tab uses | `REPO_SETS` in `electron/ipc/workspace.ts` |
| Check, update, undo, backups and the update history | `electron/ipc/workspace.ts` |
| The Google requests themselves (Apps Script, Drive, Docs, Sheets) | `electron/ipc/google.ts` |
| Google sign-in and the two accounts | `electron/ipc/googleAuth.ts`, `electron/ipc/googleConfig.ts` |
| Reading the repos from GitHub | `electron/ipc/github.ts` |
| Error wording and the support contact | `electron/ipc/googleMessages.ts` |
| How files are compared, tools are recognised, and warnings are raised | `src/logic/compare.ts`, `src/logic/scriptFiles.ts` |
| How the final script is put together from the choices | `src/logic/assemble.ts` |
| Timeline wording and statuses | `src/logic/run.ts` |
| A tab's screen | `src/components/TabPanel.tsx` |
| Initial setup | `src/components/SetupPanel.tsx` |
| Which hosts a link may open | `electron/ipc/externalUrls.ts` |
| This article | `docs/kb-article-draft.md` |

## **How the app is put together**

It is an **Electron** app, built the same way as Canvas Extractor Tools and Canvas Rubric Creator:

| | What it is | Where it lives |
| :---- | :---- | :---- |
| **Main process** | The Node.js half. Holds sign-ins and tokens; makes every Google and GitHub call; puts together everything written to a script. | `electron/` |
| **Window (renderer)** | The user interface: React and Tailwind. Sandboxed, with no network access. | `src/` |

The window asks the main process to do things through a short, fixed list of requests in `electron/preload.ts`, and every request is checked in `electron/main.ts`. **The window sends document IDs and choices, never script content.** The main process builds the new script from the repo snapshot it loaded and the document's current script.

## **The rules not to break**

Each one is load-bearing, and removing any of them fails **silently**: the app keeps working and just becomes unsafe.

**1. Tokens never reach the window.** Google and GitHub tokens stay in the main process. The window's security policy (`connect-src 'none'`) means it cannot make network calls at all; keep it that way.

**2. Only write to documents checked in this session, and only as checked.** Before writing, the app confirms the script still belongs to the document (the Apps Script API's `parentId`), that it has not changed since Check, that the repo commit is the one shown at Check, and that the document was checked on the same tab. Then it backs up, writes, and reads back.

**3. Update from a fixed commit, not "whatever is on main right now".** Each Check pins each repo to one commit, and the update history records it. Keep all three repos' main branches protected (required review, no force-pushes): a bad push would otherwise reach every blueprint after one Check and one Update.

**4. New permissions need their own approval.** The main process refuses an update that adds `oauthScopes` to `appsscript.json` unless the person ticked the permissions box.

**5. Undo only trusts the app's own backups.** A backup must be in the backups folder, tagged for the document, last changed by a signed-in account, unedited since it was saved, and contain only script files. A shared folder means colleagues can write there, so do not loosen this.

**6. Keychain or nothing.** If the computer's secure storage is not available, the app refuses to store a sign-in or token. There is no plain-text fallback.

**7. Keep the Electron fuses** in `package.json` (`electronFuses`). They stop other programs on the computer from running code as GAS Updater.

## **Secrets and the Google consent screen**

**This is the part most likely to go wrong under a new maintainer.**

The Google client secret is **not** in the repo. Locally it lives in `.env.local` (gitignored) as `MAIN_VITE_GOOGLE_CLIENT_SECRET`; GitHub builds inject a **GitHub Actions secret** of the same name. Two consequences:

1.  **Actions secrets do not follow a repository when it moves.** If this repo is transferred to the eCampus org, add the secret again on the other side, or builds will ship with Google sign-in broken ("This copy of the app was not set up for Google sign-in").
2.  **Anyone can extract the client secret from a downloaded build.** Treat it as public. The real boundary is the control below.

**Do not publish the OAuth consent screen. It must stay in "Testing."** Every user is added by hand under **Test users** in the Google Cloud project — that is what onboarding someone means, and it is what stops an extractable client ID and secret from being usable by anyone else. The cost is the weekly re-sign-in, which is a Google rule for testing-mode apps and not a bug.

Google sign-in needs a **Desktop app** OAuth client; a web client will not work with the loopback sign-in desktop apps use. The scopes are `script.projects` (read and replace scripts), `drive` (find documents, save backups, write the history sheet), and `openid email profile`.

## **Things that only break in the real build**

  - **The Content-Security-Policy is only applied in the built app.** Check a packaged build's console is clean before releasing.
  - **The Electron binary** sometimes needs `node node_modules/electron/install.js` after `npm ci` on a fresh machine.
  - **Nothing can load from a CDN.** Fonts and libraries are bundled.

## **Where decisions are recorded**

  - `docs/decisions.md`: every design decision, with the reason.
  - `docs/reviews/`: code, accessibility, security and usability reviews, and what was fixed.
  - `mockups/`: the clickable design mockups the app was built from.

## **Keeping this article**

The source of truth is `docs/kb-article-draft.md`. To get it into Google Docs, convert it the same way as the Canvas Rubric Creator article. **When this article is published, put its URL in the Help Center & More window** (`src/App.tsx`); until then the app says the article comes later, which is deliberate — a dead link is worse than no link. Use the short Confluence `/wiki/x/` form, which survives the page being renamed or moved.

## **Known gaps and open items**

  - **Nobody has yet updated a real document with this build.** Everything that talks to Google is unverified until the first test on a TEST COPY. It is the first thing to test.
  - **Builds are unsigned**, hence the Windows warning.
  - **The client secret is in public test builds.** Before the app is used beyond the two test accounts, limit the secret to a protected GitHub Environment used only by manual or tagged builds.
  - **Recording the script ID in the template**, so new blueprints never show "Script not found", needs a small change to the Blueprint Tools scripts.
  - **By design cycle** waits on the live multi-semester list.
  - **The Quiz Formatter tab** waits on the rewrite.
  - **Mac builds** and the in-app update check.
  - **Transfer to the eCampus GitHub org** — remember the Actions secret.
