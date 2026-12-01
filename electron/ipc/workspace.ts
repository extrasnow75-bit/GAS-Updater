/**
 * The app's real work: loading the repos, checking documents, updating and undoing, and writing
 * the update history. Runs only in the main process. The window sends document IDs and choices;
 * everything that is written to a script is put together here, from the repo snapshot this
 * session loaded and the document's current script, never from content sent by the window.
 */
import { loadRepo, type RepoRef, type RepoSnapshot } from './github'
import * as G from './google'
import { readSecure, writeSecure, clearSecure } from './secureStore'
import { readSettings, updateSettings } from './settings'
import { details, SUPPORT_CONTACT } from './googleMessages'
import { contentKey, toFileSet, parseStamp, scopeNames, isScriptFileName, fromRepoName, type ScriptFile } from '../../src/logic/scriptFiles'
import { accountsStatus } from './googleAuth'
import { assemble } from '../../src/logic/assemble'
import type { Choice, RepoKey } from '../../src/logic/compare'
import type { BackupInfo, ChosenFile, DriveItem, DriveKind, FileField, FileRow, InspectedDoc, ReposResult, Settings, SetKey, UndoResult, UpdateRequest, UpdateResult } from '../../src/logic/apiTypes'

const OWNER = 'extrasnow75-bit'
export const REPO_SETS: Record<SetKey, Partial<Record<RepoKey, RepoRef>>> = {
  bp: {
    main: { owner: OWNER, repo: 'blueprint-tools-script', branch: 'master', private: false },
    exp: { owner: OWNER, repo: 'blueprint-tools-script-private', branch: 'main', private: true },
  },
  qz: { main: { owner: OWNER, repo: 'canvas-classic-quiz-question-formatting-GAS', branch: 'main', private: false } },
}

// ── Settings and the GitHub token ───────────────────────────────────────────

const TOKEN_FILE = 'github-token.enc'
const githubToken = (): string | null => readSecure<{ token: string }>(TOKEN_FILE)?.token ?? null

export function getSettings(): Settings {
  const s = readSettings()
  return { files: s.files ?? {}, testCopyOnly: s.testCopyOnly ?? true, githubTokenSaved: !!githubToken() }
}
export function setFile(field: FileField, file: ChosenFile | null): Settings {
  const files = { ...(readSettings().files ?? {}) }
  if (file) files[field] = { id: String(file.id), name: String(file.name) }
  else delete files[field]
  updateSettings({ files })
  return getSettings()
}
export function setTestCopyOnly(on: boolean): Settings {
  updateSettings({ testCopyOnly: !!on })
  return getSettings()
}
export function saveGithubToken(token: string): Settings {
  const t = token.trim()
  if (!/^(github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}$/.test(t)) throw new Error('That does not look like a GitHub token. A fine-grained token starts with “github_pat_”.')
  writeSecure(TOKEN_FILE, { token: t })
  snapshots.clear()
  return getSettings()
}
export function clearGithubToken(): Settings {
  clearSecure(TOKEN_FILE)
  snapshots.clear()
  return getSettings()
}

// ── Drive picker ────────────────────────────────────────────────────────────

function kindOf(mime: string): DriveKind {
  if (mime === 'application/vnd.google-apps.folder') return 'folder'
  if (mime === 'application/vnd.google-apps.document') return 'doc'
  if (mime === 'application/vnd.google-apps.spreadsheet') return 'sheet'
  if (mime === 'application/vnd.google-apps.presentation') return 'slides'
  if (mime === 'application/vnd.google-apps.form') return 'form'
  return 'other'
}
const urlOf = (f: G.DriveFile) => f.webViewLink ?? (kindOf(f.mimeType) === 'folder' ? `https://drive.google.com/drive/folders/${f.id}` : `https://drive.google.com/file/d/${f.id}/view`)
const toItem = (f: G.DriveFile): DriveItem => ({ id: f.id, name: f.name, kind: kindOf(f.mimeType), url: urlOf(f) })

export async function driveList(account: string, where: 'folder' | 'shared-with-me' | 'drives', id: string | null, search: string): Promise<DriveItem[]> {
  return (await G.listFolder(account, where, id, String(search ?? ''))).map(toItem)
}

const ID_RE = /(?:\/d\/|\/folders\/|[?&]id=)([A-Za-z0-9_-]{15,})/
export function idFromText(text: string): string | null {
  const t = text.trim()
  const m = ID_RE.exec(t)
  if (m) return m[1]
  return /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null
}

/** Looks up pasted addresses. Lines that are not Google file addresses are returned as `bad`. */
export async function driveResolve(account: string, lines: string[]): Promise<{ items: DriveItem[]; bad: string[]; errors: string[] }> {
  const items: DriveItem[] = []
  const bad: string[] = []
  const errors: string[] = []
  for (const line of lines.map((l) => l.trim()).filter(Boolean).slice(0, 200)) {
    const id = idFromText(line)
    if (!id) {
      bad.push(line)
      continue
    }
    try {
      items.push(toItem(await G.getFile(account, id, 'looking up a pasted address')))
    } catch (e) {
      errors.push(`${line}: ${(e as Error).message}`)
    }
  }
  return { items, bad, errors }
}

// ── Repos ───────────────────────────────────────────────────────────────────

const snapshots = new Map<string, RepoSnapshot>()
const snapKey = (set: SetKey, key: RepoKey) => `${set}:${key}`

export async function loadRepos(set: SetKey): Promise<ReposResult> {
  const out: ReposResult = { repos: {}, errors: [] }
  for (const [key, ref] of Object.entries(REPO_SETS[set]) as [RepoKey, RepoRef][]) {
    try {
      const snap = await loadRepo(ref, githubToken())
      snapshots.set(snapKey(set, key), snap)
      out.repos[key] = { key, repo: `${ref.owner}/${ref.repo}`, branch: ref.branch, sha: snap.sha, files: toFileSet(snap.files) }
    } catch (e) {
      snapshots.delete(snapKey(set, key))
      out.errors.push({ key, repo: `${ref.owner}/${ref.repo}`, message: (e as Error).message })
    }
  }
  return out
}

// ── Documents ───────────────────────────────────────────────────────────────

/** Documents this session has checked: only these can be updated (no free-form IDs). */
interface Inspected {
  name: string
  url: string
  account: string
  scriptId: string
  /** The tab that checked it: its repos are the only ones that may be written into it. */
  set: SetKey
  /** Each file's content when it was checked, so an update refuses if the script changed since. */
  keys: Record<string, string>
  /** The repo commits loaded when it was checked, so an update writes only what was shown. */
  shas: Partial<Record<RepoKey, string>>
}
const inspected = new Map<string, Inspected>()
const keysOf = (files: ScriptFile[]) => Object.fromEntries(files.map((f) => [f.name, contentKey(f)]))
const shasOf = (set: SetKey) => Object.fromEntries((['main', 'exp'] as RepoKey[]).flatMap((k) => { const sn = snapshots.get(snapKey(set, k)); return sn ? [[k, sn.sha]] : [] }))

export function scriptIdFromText(text: string): string | null {
  const t = text.trim()
  const m = /\/projects\/([A-Za-z0-9_-]{20,})/.exec(t)
  if (m) return m[1]
  return /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null
}

export function setScriptId(docId: string, text: string): void {
  const id = scriptIdFromText(text)
  if (!id) throw new Error('That is not a script ID. Open the document, choose Extensions → Apps Script, and copy the address of the editor page (it contains “/projects/”).')
  updateSettings({ scriptIds: { ...(readSettings().scriptIds ?? {}), [docId]: id } })
}

export const NOT_FOUND = 'The app could not find a script in this document. Open the document and choose Extensions → Apps Script. (If the document has no script yet, this creates an empty one, which is fine: the update fills it in.) Copy the address from the browser’s address bar, paste it into the box below, and click Save.'

async function findScript(account: string, doc: G.DriveFile): Promise<{ scriptId: string } | { message: string; error?: boolean }> {
  const pasted = readSettings().scriptIds?.[doc.id]
  let scriptId = pasted ?? null
  if (!scriptId && kindOf(doc.mimeType) === 'doc') {
    try {
      scriptId = await G.stampedScriptId(account, doc.id, doc.name)
    } catch (e) {
      // Only "not found" means there is simply no recorded script; anything else is a real problem.
      if ((e as { status?: number }).status !== 404) return { message: (e as Error).message, error: true }
    }
  }
  if (!scriptId) return { message: NOT_FOUND }
  try {
    const p = await G.getProject(account, scriptId, `opening the script of “${doc.name}”`)
    if (p.parentId !== doc.id) return { message: `The script ID on record belongs to a different document, so it was not used. Paste this document’s own script ID.${details(`script ${scriptId} parent ${p.parentId ?? 'none'}`)}` }
    return { scriptId }
  } catch (e) {
    const err = e as Error & { status?: number }
    // A 404 means the ID points at nothing: treat it as "not found" so a new ID can be pasted.
    return err.status === 404 ? { message: `The script ID on record could not be opened. Paste this document’s script ID again.${details(err.message)}` } : { message: err.message, error: true }
  }
}

export async function inspect(account: string, docIds: string[], set: SetKey): Promise<InspectedDoc[]> {
  const out: InspectedDoc[] = []
  for (const id of docIds.slice(0, 500)) {
    // Whatever happens below, an earlier check no longer counts.
    inspected.delete(id)
    let file: G.DriveFile
    try {
      file = await G.getFile(account, id, 'looking up a document')
    } catch (e) {
      out.push({ id, name: id, url: '', account, canEdit: false, state: 'error', message: (e as Error).message })
      continue
    }
    const base = { id, name: file.name, url: urlOf(file), account, canEdit: !!file.capabilities?.canEdit }
    const found = await findScript(account, file)
    if ('message' in found) {
      out.push({ ...base, state: found.error ? 'error' : 'none', message: found.message })
      continue
    }
    try {
      const files = await G.getContent(account, found.scriptId, `reading the script in “${file.name}”`)
      inspected.set(id, { name: file.name, url: base.url, account, scriptId: found.scriptId, set, keys: keysOf(files), shas: shasOf(set) })
      out.push({ ...base, state: 'ok', scriptId: found.scriptId, files: toFileSet(files) })
    } catch (e) {
      out.push({ ...base, state: 'error', message: (e as Error).message })
    }
  }
  return out
}

// ── Update and undo ─────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0')
const stampOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}`
const backupName = (docName: string, d: Date) => `${docName} script backup ${stampOf(d)}`

function guard(docId: string, practice: boolean): Inspected {
  const doc = inspected.get(docId)
  if (!doc) throw Object.assign(new Error('Run Check on this document first.'), { refused: true })
  // A practice run changes nothing, so it is allowed on any checked document.
  if (!practice && getSettings().testCopyOnly && !/TEST COPY/i.test(doc.name))
    throw Object.assign(new Error(`Not changed: “${doc.name}” does not have TEST COPY in its name, and the safety switch in Initial setup only allows changes to test copies.`), { refused: true })
  return doc
}

async function verifyParent(doc: { name: string; account: string; scriptId: string }, docId: string): Promise<void> {
  const p = await G.getProject(doc.account, doc.scriptId, `opening the script of “${doc.name}”`)
  if (p.parentId !== docId) throw Object.assign(new Error(`Not changed: the script no longer belongs to “${doc.name}”. Run Check again.`), { refused: true })
}

function backupFolder(): ChosenFile {
  const f = getSettings().files.backupFolder
  if (!f) throw Object.assign(new Error('Choose the script backups folder in Initial setup first. Nothing is changed without a backup.'), { refused: true })
  return f
}

interface BackupBody {
  gasUpdater: 1
  docId: string
  docName: string
  scriptId: string
  when: string
  reason: 'update' | 'undo'
  files: ScriptFile[]
}

async function saveBackup(doc: { name: string; account: string; scriptId: string }, docId: string, files: ScriptFile[], reason: 'update' | 'undo', when: Date) {
  const folder = backupFolder()
  const name = backupName(doc.name, when)
  const body: BackupBody = { gasUpdater: 1, docId, docName: doc.name, scriptId: doc.scriptId, when: when.toISOString(), reason, files }
  const f = await G.createJsonFile(doc.account, folder.id, `${name}.json`, body, { gasUpdaterDocId: docId, gasUpdaterReason: reason })
  return { id: f.id, name, url: urlOf(f) }
}

async function readBackAndCompare(doc: { name: string; account: string; scriptId: string }, expected: ScriptFile[]): Promise<boolean> {
  const now = await G.getContent(doc.account, doc.scriptId, `checking the script in “${doc.name}”`)
  const want = new Map(expected.map((f) => [f.name, contentKey(f)]))
  return now.length === expected.length && now.every((f) => want.get(f.name) === contentKey(f))
}

const refuse = (msg: string) => Object.assign(new Error(msg), { refused: true })

/** Refuses when the script was changed (by anyone) after this app checked it. */
function sameAsChecked(doc: Inspected, current: ScriptFile[]): void {
  const now = keysOf(current)
  const a = Object.keys(now)
  const b = Object.keys(doc.keys)
  if (a.length !== b.length || a.some((k) => now[k] !== doc.keys[k]))
    throw refuse(`Not changed: the script in “${doc.name}” was edited after you checked it, so the choices you made may not fit any more. Run Check again.`)
}

const addedScopes = (before: ScriptFile[], after: ScriptFile[]): string[] => {
  const m = (fs: ScriptFile[]) => fs.find((f) => f.name === 'appsscript.json')?.source ?? '{}'
  const had = new Set(scopeNames(m(before)))
  return scopeNames(m(after)).filter((x) => !had.has(x))
}

export async function update(req: UpdateRequest): Promise<UpdateResult> {
  let doc: Inspected
  try {
    doc = guard(req.docId, req.practice)
    if (req.set !== doc.set) throw refuse('Not changed: this document was checked on the other tab. Run Check on this tab first.')
  } catch (e) {
    return { result: 'refused', message: (e as Error).message, rows: [] }
  }
  let rows: FileRow[] = []
  let final: ScriptFile[]
  let current: ScriptFile[]
  try {
    await verifyParent(doc, req.docId)
    current = await G.getContent(doc.account, doc.scriptId, `reading the script in “${doc.name}”`)
    sameAsChecked(doc, current)
    const sources: Partial<Record<RepoKey, ScriptFile[]>> = {}
    for (const k of ['main', 'exp'] as RepoKey[]) {
      const sn = snapshots.get(snapKey(doc.set, k))
      if (sn && sn.sha === doc.shas[k]) sources[k] = sn.files
    }
    for (const [f, c] of Object.entries(req.choices))
      if ((c === 'main' || c === 'exp') && !sources[c]) throw refuse(`Not changed: the ${c === 'main' ? 'Main' : 'Experimental'} Repo changed after you checked “${doc.name}” (needed for ${f}). Run Check again.`)
    ;({ final, rows } = assemble(current, req.choices, sources))
    if (!rows.some((r) => r.res !== 'unchanged')) return { result: 'nochange', rows }
    const widened = addedScopes(current, final)
    if (widened.length && !req.allowPermChange) throw refuse(`Not changed: this update would give the script new permissions (${widened.join(', ')}), and they were not approved. Tick the permissions box in the confirm window.`)
    if (req.practice) return { result: 'done', rows }
  } catch (e) {
    const err = e as Error & { refused?: boolean }
    return { result: err.refused ? 'refused' : 'error', message: err.message, rows: [] }
  }
  let backup: { id: string; name: string; url: string }
  try {
    backup = await saveBackup(doc, req.docId, current, 'update', new Date())
  } catch (e) {
    return { result: 'error', message: `Nothing was changed, because the backup could not be saved. ${(e as Error).message}`, rows: [] }
  }
  // From here on the script may have changed, so never say "nothing was changed".
  return afterWrite(doc, backup, rows, final, () => G.updateContent(doc.account, doc.scriptId, final, `updating the script in “${doc.name}”`), () => appendHistory(doc, req.docId, rows, { runLabel: req.runLabel, set: doc.set }, backup.name))
}

async function afterWrite<R extends { f: string }[]>(
  doc: Inspected,
  backup: { id: string; name: string; url: string },
  rows: R,
  final: ScriptFile[],
  write: () => Promise<void>,
  history: () => Promise<void>,
): Promise<{ result: 'done' | 'error'; rows: R; backup: typeof backup; verified: boolean; message?: string }> {
  const notes: string[] = []
  try {
    await write()
  } catch (e) {
    return { result: 'error', rows, backup, verified: false, message: `The change may or may not have reached Google. A backup was saved first, so nothing is lost: run Check on this document to see where it stands. ${(e as Error).message}` }
  }
  let verified = false
  try {
    verified = await readBackAndCompare(doc, final)
    if (!verified) notes.push(`The script was changed, but reading it back did not match exactly. Run Check again. If it keeps happening, contact ${SUPPORT_CONTACT}.`)
  } catch (e) {
    notes.push(`The script was changed, but it could not be read back to confirm. Run Check again. ${(e as Error).message}`)
  }
  try {
    await history()
  } catch (e) {
    notes.push(`The update history sheet could not be written, so this change is not in it. ${(e as Error).message}`)
  }
  return { result: 'done', rows, backup, verified, message: notes.join(' ') || undefined }
}

export async function listBackups(docId: string): Promise<BackupInfo[]> {
  const doc = inspected.get(docId)
  const folder = getSettings().files.backupFolder
  if (!doc || !folder) return []
  const files = await G.listBackups(doc.account, folder.id, docId)
  return files.map((f) => ({ id: f.id, name: f.name.replace(/\.json$/, ''), when: f.createdTime ?? '', reason: f.appProperties?.gasUpdaterReason === 'undo' ? 'undo' : 'update', url: urlOf(f) }))
}

const MAX_BACKUP_FILES = 200
const MAX_BACKUP_BYTES = 5_000_000

/** Opens a backup only if it is really one of this app's backups of this document, untouched since. */
async function trustedBackup(doc: Inspected, docId: string, backupId: string): Promise<BackupBody> {
  const folder = backupFolder()
  const meta = await G.getBackupMeta(doc.account, backupId)
  const signedIn = new Set(accountsStatus().accounts.map((a) => a.email.toLowerCase()))
  const createdMs = Date.parse(meta.createdTime ?? '')
  const modifiedMs = Date.parse(meta.modifiedTime ?? '')
  if (!meta.parents?.includes(folder.id) || meta.appProperties?.gasUpdaterDocId !== docId) throw refuse('That file is not one of this document’s backups in the script backups folder, so it was not used.')
  if (!signedIn.has((meta.lastModifyingUser?.emailAddress ?? '').toLowerCase())) throw refuse(`That backup was last changed by ${meta.lastModifyingUser?.emailAddress ?? 'someone else'}, not by an account signed in to this app, so it was not used.`)
  if (!(modifiedMs - createdMs < 120_000)) throw refuse('That backup was edited after it was saved, so it was not used. Choose another backup.')
  if (Number(meta.size ?? 0) > MAX_BACKUP_BYTES) throw refuse('That backup is too large to be one of this app’s backups, so it was not used.')
  const b = await G.downloadJson<BackupBody>(doc.account, backupId, 'reading the backup')
  if (b?.gasUpdater !== 1 || b.docId !== docId || !Array.isArray(b.files) || b.files.length > MAX_BACKUP_FILES) throw refuse('That backup is not one of this document’s backups, so it was not used.')
  for (const f of b.files) {
    if (typeof f?.name !== 'string' || typeof f?.source !== 'string' || !isScriptFileName(f.name) || fromRepoName(f.name).type !== f.type) throw refuse('That backup contains a file this app would never save, so it was not used.')
  }
  return b
}

export async function undo(docId: string, backupId: string, practice: boolean, runLabel: string): Promise<UndoResult> {
  let doc: Inspected
  let b: BackupBody
  let current: ScriptFile[]
  const changes: UndoResult['changes'] = []
  try {
    doc = guard(docId, practice)
    b = await trustedBackup(doc, docId, backupId)
    if (!b.files.some((f) => f.type === 'JSON')) throw refuse('That backup has no appsscript.json, so it was not used.')
    await verifyParent(doc, docId)
    current = await G.getContent(doc.account, doc.scriptId, `reading the script in “${doc.name}”`)
    sameAsChecked(doc, current)
    const cur = new Map(current.map((f) => [f.name, f]))
    const back = new Map(b.files.map((f) => [f.name, f]))
    for (const name of new Set([...cur.keys(), ...back.keys()])) {
      const c = cur.get(name)
      const bk = back.get(name)
      if (c && bk && contentKey(c) === contentKey(bk)) continue
      changes.push({ f: name, what: c && bk ? 'back' : bk ? 'restored' : 'removed', stamp: parseStamp((bk ?? c)!.source) })
    }
    if (!changes.length) return { result: 'nochange', changes }
    if (practice) return { result: 'done', changes }
  } catch (e) {
    const err = e as Error & { refused?: boolean }
    return { result: err.refused ? 'refused' : 'error', message: err.message, changes: [] }
  }
  let backup: { id: string; name: string; url: string }
  try {
    backup = await saveBackup(doc, docId, current, 'undo', new Date())
  } catch (e) {
    return { result: 'error', message: `Nothing was changed, because the current script could not be backed up first. ${(e as Error).message}`, changes: [] }
  }
  const r = await afterWrite(doc, backup, changes, b.files, () => G.updateContent(doc.account, doc.scriptId, b.files, `putting back the script in “${doc.name}”`), () =>
    appendHistory(doc, docId, changes.map((c) => ({ f: c.f, res: c.what === 'removed' ? 'removed' : 'updated', src: 'keep', stamp: c.stamp })), { runLabel, set: doc.set }, backup.name, `Undo from backup ${String(b.when).slice(0, 16).replace('T', ' ')}`),
  )
  return { result: r.result, changes: r.rows, backup: r.backup, verified: r.verified, message: r.message }
}

// ── Update history ──────────────────────────────────────────────────────────

export const HISTORY_HEADERS = ['Uploaded', 'Google account', 'Document', 'Address', 'Repo', 'File', 'File’s “Last updated”', 'Result', 'Backup']
const HISTORY_TAB = 'History'
const historyReady = new Set<string>()

async function historySheet(account: string): Promise<string> {
  const s = getSettings()
  if (s.files.history) return s.files.history.id
  const folder = backupFolder()
  const f = await G.createSpreadsheet(account, folder.id, 'GAS Updater update history')
  setFile('history', { id: f.id, name: f.name })
  return f.id
}

async function appendHistory(doc: { name: string; url: string; account: string }, _docId: string, rows: FileRow[], req: { runLabel: string; set: SetKey }, backup: string, repoLabel?: string) {
  const id = await historySheet(doc.account)
  if (!historyReady.has(id)) {
    const tabs = await G.sheetTitles(doc.account, id)
    if (!tabs.includes(HISTORY_TAB)) {
      await G.addSheet(doc.account, id, HISTORY_TAB)
      await G.appendRows(doc.account, id, HISTORY_TAB, [HISTORY_HEADERS])
    }
    historyReady.add(id)
  }
  const repoOf = (c: Choice) => {
    if (repoLabel) return repoLabel
    if (c !== 'main' && c !== 'exp') return 'Kept'
    const s = snapshots.get(snapKey(req.set, c))
    return s ? `${s.ref.owner}/${s.ref.repo} @ ${s.sha.slice(0, 7)}` : c
  }
  await G.appendRows(doc.account, id, HISTORY_TAB, rows.map((r) => [req.runLabel, doc.account, doc.name, doc.url, repoOf(r.src), r.f, r.stamp || '(none)', r.res, backup]))
}

/** "Export to Google Sheet": a new tab in the update history sheet with the run's rows. */
export async function exportRun(account: string, title: string, rows: string[][]): Promise<{ url: string }> {
  const id = await historySheet(account)
  const safe = title.replace(/[\[\]*?/\\:]/g, '.').slice(0, 90)
  const tabs = await G.sheetTitles(account, id)
  let name = safe
  for (let i = 2; tabs.includes(name); i++) name = `${safe} (${i})`
  await G.addSheet(account, id, name)
  await G.appendRows(account, id, name, [HISTORY_HEADERS, ...rows.map((r) => r.map((c) => String(c ?? '')).slice(0, HISTORY_HEADERS.length))])
  return { url: `https://docs.google.com/spreadsheets/d/${id}/edit` }
}
