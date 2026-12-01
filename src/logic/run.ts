/**
 * What a document's status means, what Check and Update report, and the rows for Copy results
 * and Export. Plain functions, shared by the app and the tests. The wording and colours follow
 * the Rubric Creator app's Analyze & Deploy timeline (green success, red failure, amber advice).
 */
import { SUPPORT_CONTACT } from './exampleData'
import { DEFAULT_CHOICE, REPO_LONG, REPO_NAME, cmpCounts, plan, warnings, type Choice, type DocChoice, type FileSet, type PlanRow, type RepoKey, type Repos } from './compare'
import type { FileRow, UndoResult, UpdateResult } from './apiTypes'

export type LineKind = 'info' | 'success' | 'error' | 'warning'
export interface Line {
  /** Empty for detail lines, which sit under their document's line. */
  ts: string
  msg: string
  kind: LineKind
}

/** A document in the list. */
export interface Doc {
  id: string
  name: string
  url: string
  account: string
  type: 'Blueprint' | 'Quiz'
  /** Has Check looked at it since it was added (or last changed)? */
  checked: boolean
  state?: 'ok' | 'none' | 'error'
  canEdit?: boolean
  message?: string
  files?: FileSet
  scriptId?: string
  /** Example data only: a plain note shown under the name. */
  note?: string
}

export type DocStatus = 'wait' | 'ok' | 'out' | 'none' | 'perm' | 'error'

/** The repo a document's "Up to date" is measured against: the Main Repo when it is compared. */
export const primaryRepo = (compared: RepoKey[]): RepoKey => (compared.includes('main') || !compared.length ? 'main' : compared[0])

export function statusOf(d: Doc, repos: Repos, compared: RepoKey[]): DocStatus {
  if (!d.checked) return 'wait'
  if (d.state === 'error') return 'error'
  if (d.state === 'none' || !d.files) return 'none'
  if (d.canEdit === false) return 'perm'
  return cmpCounts(d.files, repos[primaryRepo(compared)]).length ? 'out' : 'ok'
}

export function noteOf(d: Doc, repos: Repos, compared: RepoKey[]): string {
  const st = statusOf(d, repos, compared)
  if (st === 'wait') return ''
  if (st === 'error' || st === 'none') return d.message ?? (st === 'none' ? 'Its script was not found.' : 'Something went wrong.')
  if (st === 'perm') return 'You can view this document but not edit it, so its script cannot be changed. Ask its owner for edit access, or switch to the account that has it.'
  const primary = primaryRepo(compared)
  if (st === 'ok') return `Matches the ${REPO_NAME[primary]} exactly`
  const match = compared.find((r) => r !== primary && !cmpCounts(d.files!, repos[r]).length)
  if (match) return `Matches the ${REPO_NAME[match]} exactly, but is behind the ${REPO_NAME[primary]}`
  if (d.note) return d.note
  const behind = compared.map((r) => `${REPO_NAME[r]}: ${cmpCounts(d.files!, repos[r]).join(', ') || 'matches'}`)
  return `Out of date. ${behind.join(' · ')}`
}

export interface CheckCounts {
  total: number
  need: number
  upToDate: number
  cannot: number
  perm: string[]
  none: string[]
  error: string[]
}

export function checkCounts(docs: Doc[], repos: Repos, compared: RepoKey[]): CheckCounts {
  const c: CheckCounts = { total: docs.length, need: 0, upToDate: 0, cannot: 0, perm: [], none: [], error: [] }
  for (const d of docs) {
    const st = statusOf(d, repos, compared)
    if (st === 'ok') c.upToDate++
    else if (st === 'out') c.need++
    else if (st === 'perm' || st === 'none' || st === 'error') {
      c.cannot++
      c[st].push(d.name)
    }
  }
  return c
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

export function checkSentence(c: CheckCounts): string {
  const parts = [`${c.need} need${c.need === 1 ? 's' : ''} updating`]
  if (c.upToDate) parts.push(`${c.upToDate} up to date`)
  if (c.cannot) parts.push(`${c.cannot} could not be checked or changed`)
  return `Checked ${plural(c.total, 'document')}: ${parts.join(', ')}.`
}

export const localStamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
export const clock = (d = new Date()) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })

/** The timeline lines for one checked document. */
export function checkDocLines(d: Doc, repos: Repos, compared: RepoKey[], ts = clock()): Line[] {
  const st = statusOf(d, repos, compared)
  if (st === 'error') return [{ ts, msg: `✗ "${d.name}" could not be checked`, kind: 'error' }, { ts: '', msg: d.message ?? '', kind: 'warning' }]
  if (st === 'none') return [{ ts, msg: `✗ "${d.name}": its script was not found`, kind: 'error' }, { ts: '', msg: 'To fix it: open the document and choose Extensions → Apps Script. If the document has no script yet, this creates an empty one, which is fine. Copy the address from the browser’s address bar, find this document in the list below, paste the address into the box in its row, and click Save.', kind: 'warning' }]
  if (st === 'perm') return [{ ts, msg: `✗ "${d.name}": you can view it but not edit it`, kind: 'error' }, { ts: '', msg: 'Ask the document’s owner for edit access, then run Check again.', kind: 'warning' }]
  if (st === 'ok') return [{ ts, msg: `✓ "${d.name}" ${noteOf(d, repos, compared).replace(/^M/, 'm')}`, kind: 'success' }]
  const behind = compared.filter((r) => cmpCounts(d.files!, repos[r]).length).map((r) => `the ${REPO_NAME[r]} (${cmpCounts(d.files!, repos[r]).join(', ')})`)
  return [{ ts, msg: `"${d.name}" is out of date with ${behind.join(' and ')}`, kind: 'warning' }]
}

// ── Planning an update (what the confirm dialog shows) ──────────────────────

export type DocResult = 'done' | 'blocked' | 'nochange' | 'error' | 'skipped'
export interface UpdateOutcome {
  id: string
  result: DocResult
  message?: string
  rows: PlanRow[]
}

export function outcomeFor(d: Doc, repos: Repos, choice: DocChoice = DEFAULT_CHOICE): UpdateOutcome {
  if (d.type === 'Quiz') return { id: d.id, result: 'skipped', message: 'Skipped: the Quiz Formatter is not ready for updates yet.', rows: [] }
  if (d.state !== 'ok' || !d.files) return { id: d.id, result: 'skipped', message: `Skipped: ${d.message ?? 'its script was not found.'}`, rows: [] }
  if (d.canEdit === false) return { id: d.id, result: 'error', message: 'You can view this document but not edit it.', rows: [] }
  const W = warnings(d.files, repos, choice)
  if (W.length) return { id: d.id, result: 'blocked', message: W[0].msg, rows: [] }
  const rows = plan(d.files, repos, choice)
  if (!rows.some((r) => r.res !== 'unchanged')) return { id: d.id, result: 'nochange', rows }
  return { id: d.id, result: 'done', rows }
}

/** Per file, where it comes from: what the main process is asked to do. */
export function choicesFor(rows: PlanRow[]): Record<string, Choice> {
  return Object.fromEntries(rows.map((r) => [r.f, r.src]))
}

// ── Reporting results ───────────────────────────────────────────────────────

export function resultLines(name: string, r: UpdateResult, practice: boolean, ts = clock()): Line[] {
  if (r.result === 'refused') return [{ ts, msg: `"${name}" not changed`, kind: 'warning' }, { ts: '', msg: r.message ?? '', kind: 'warning' }]
  if (r.result === 'error')
    return r.backup
      ? [{ ts: '', msg: `Backup saved: "${r.backup.name}"`, kind: 'info' }, { ts, msg: `✗ "${name}": the update may not have finished. Run Check to see where it stands.`, kind: 'error' }, { ts: '', msg: r.message ?? '', kind: 'warning' }]
      : [{ ts, msg: `✗ "${name}" failed. No files were changed.`, kind: 'error' }, { ts: '', msg: r.message ?? '', kind: 'warning' }]
  if (r.result === 'nochange') return [{ ts, msg: `"${name}": nothing to update with the choices made`, kind: 'info' }]
  const L: Line[] = []
  if (r.backup) L.push({ ts: '', msg: `Backup saved: "${r.backup.name}"`, kind: 'info' })
  let n = 0
  for (const row of r.rows) {
    const ch = row.res !== 'unchanged'
    if (ch) n++
    const from = ch && row.res !== 'removed' && (row.src === 'main' || row.src === 'exp') ? ` from the ${REPO_NAME[row.src]}` : ''
    L.push({ ts: '', msg: `${ch ? '✓' : '·'} ${row.f}: ${ch ? (practice ? 'would be ' : '') + row.res + from : 'unchanged'} (${row.stamp ? 'last updated ' + row.stamp : 'no date stamp'})`, kind: ch ? 'success' : 'info' })
  }
  L.push(
    practice
      ? { ts, msg: `✓ "${name}" practice run finished: ${plural(n, 'file')} would change, ${r.rows.length - n} unchanged`, kind: 'success' }
      : r.verified
        ? { ts, msg: `✓ "${name}" updated and confirmed: ${plural(n, 'file')} changed, ${r.rows.length - n} unchanged`, kind: 'success' }
        : { ts, msg: `"${name}" was updated, but it could not be confirmed. Run Check again.`, kind: 'warning' },
  )
  if (!practice && r.message) L.push({ ts: '', msg: r.message, kind: 'warning' })
  return L
}

export function describeUndoChange(c: UndoResult['changes'][number]): string {
  const when = c.stamp ? `last updated ${c.stamp}` : 'no date stamp'
  if (c.what === 'back') return `${c.f} goes back to the backup’s version (${when})`
  if (c.what === 'restored') return `${c.f} is put back (${when})`
  return `${c.f} is removed (it was not in the backup)`
}

export function undoResultLines(name: string, from: string, r: UndoResult, practice: boolean, ts = clock()): Line[] {
  const head: Line = { ts, msg: `Undoing "${name}" from "${from}"…`, kind: 'info' }
  if (r.result === 'refused') return [head, { ts: '', msg: r.message ?? '', kind: 'warning' }]
  if (r.result === 'error')
    return r.backup
      ? [head, { ts: '', msg: `Current script saved first: "${r.backup.name}"`, kind: 'info' }, { ts, msg: `✗ "${name}": the undo may not have finished. Run Check to see where it stands.`, kind: 'error' }, { ts: '', msg: r.message ?? '', kind: 'warning' }]
      : [head, { ts, msg: `✗ "${name}" failed. No files were changed.`, kind: 'error' }, { ts: '', msg: r.message ?? '', kind: 'warning' }]
  if (r.result === 'nochange') return [head, { ts: '', msg: 'Nothing to undo: the script already matches this backup.', kind: 'info' }]
  const L: Line[] = [head]
  if (r.backup) L.push({ ts: '', msg: `Current script saved first: "${r.backup.name}"`, kind: 'info' })
  for (const c of r.changes) L.push({ ts: '', msg: `✓ ${describeUndoChange(c)}`, kind: 'success' })
  L.push({ ts, msg: practice ? `✓ "${name}" practice run finished: ${plural(r.changes.length, 'file')} would change` : `✓ "${name}" put back from backup${r.verified ? ' and confirmed' : ''}`, kind: 'success' })
  if (!practice && r.message) L.push({ ts: '', msg: r.message, kind: 'warning' })
  return L
}

export const EXPORT_HEADERS = ['Uploaded', 'Google account', 'Document', 'Address', 'Repo', 'File', 'File’s “Last updated”', 'Result', 'Backup']

export function exportRowsFor(when: string, d: Doc, rows: FileRow[], practice: boolean, backup?: string, repoLabel?: (c: Choice) => string): string[][] {
  return rows.map((r) => [
    when,
    d.account,
    d.name,
    d.url,
    repoLabel ? repoLabel(r.src) : REPO_LONG[r.src],
    r.f,
    r.stamp || '(none)',
    practice && r.res !== 'unchanged' ? `Would be ${r.res}` : r.res[0].toUpperCase() + r.res.slice(1),
    practice ? '(practice run: no backup)' : backup ?? '',
  ])
}

const DOC_URL = /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation|forms)\/d\/([A-Za-z0-9_-]{10,})/

/** Splits pasted text into Google file addresses and lines that are not addresses. */
export function parsePasted(text: string): { ok: string[]; bad: string[] } {
  const ok: string[] = []
  const bad: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = DOC_URL.exec(line)
    if (m) ok.push(m[2])
    else bad.push(line)
  }
  return { ok: [...new Set(ok)], bad }
}

export const supportContact = SUPPORT_CONTACT
