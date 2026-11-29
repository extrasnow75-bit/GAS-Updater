/**
 * Every Google request the app makes, for one signed-in account at a time. Requests go only to
 * Google's API hosts, with that account's access token, from the main process.
 */
import { getAccessToken } from './googleAuth'
import { googleApiMessage, MSG_UNREACHABLE } from './googleMessages'
import { toRepoName, fromRepoName, type ScriptFile, type ScriptType } from '../../src/logic/scriptFiles'

const MAX_RESPONSE_CHARS = 20_000_000

async function g<T>(email: string, url: string, doing: string, service: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken(email)
  let res: Response
  try {
    res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(60_000) })
  } catch {
    throw new Error(MSG_UNREACHABLE)
  }
  const text = await res.text()
  if (text.length > MAX_RESPONSE_CHARS) throw new Error(`Google sent back more than the app expects while ${doing}, so it was not used.`)
  if (!res.ok) throw Object.assign(new Error(googleApiMessage(service, doing, res.status, text)), { status: res.status })
  return (text ? JSON.parse(text) : {}) as T
}
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const q = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

// ── Apps Script ─────────────────────────────────────────────────────────────

const SCRIPT = 'https://script.googleapis.com/v1/projects'

export async function getProject(email: string, scriptId: string, doing: string): Promise<{ scriptId: string; title?: string; parentId?: string }> {
  return g(email, `${SCRIPT}/${encodeURIComponent(scriptId)}`, doing, 'Apps Script API')
}

export async function getContent(email: string, scriptId: string, doing: string): Promise<ScriptFile[]> {
  const r = await g<{ files?: { name: string; type: ScriptType; source: string }[] }>(email, `${SCRIPT}/${encodeURIComponent(scriptId)}/content`, doing, 'Apps Script API')
  return (r.files ?? []).map((f) => ({ name: toRepoName(f.name, f.type), type: f.type, source: f.source }))
}

/** Replaces EVERY file in the script project with `files`. */
export async function updateContent(email: string, scriptId: string, files: ScriptFile[], doing: string): Promise<void> {
  const body = { files: files.map((f) => ({ name: fromRepoName(f.name).name, type: f.type, source: f.source })) }
  await g(email, `${SCRIPT}/${encodeURIComponent(scriptId)}/content`, doing, 'Apps Script API', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

// ── Drive ───────────────────────────────────────────────────────────────────

const DRIVE = 'https://www.googleapis.com/drive/v3'
export interface DriveFile {
  id: string
  name: string
  mimeType: string
  capabilities?: { canEdit?: boolean }
  appProperties?: Record<string, string>
  createdTime?: string
  webViewLink?: string
  parents?: string[]
}
const FIELDS = 'id,name,mimeType,capabilities(canEdit),webViewLink,parents'
const ALL = 'supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives'

export async function getFile(email: string, id: string, doing: string): Promise<DriveFile> {
  return g(email, `${DRIVE}/files/${encodeURIComponent(id)}?fields=${FIELDS}&supportsAllDrives=true`, doing, 'Drive API')
}

export async function listFolder(email: string, where: 'folder' | 'shared-with-me' | 'drives', id: string | null, search: string): Promise<DriveFile[]> {
  if (where === 'drives') {
    const r = await g<{ drives?: { id: string; name: string }[] }>(email, `${DRIVE}/drives?pageSize=100`, 'listing your shared drives', 'Drive API')
    return (r.drives ?? []).map((d) => ({ id: d.id, name: d.name, mimeType: 'application/vnd.google-apps.folder' }))
  }
  const parts = ['trashed = false']
  if (where === 'shared-with-me' && !id) parts.push('sharedWithMe = true')
  else parts.push(`'${q(id ?? 'root')}' in parents`)
  if (search.trim()) parts.push(`name contains '${q(search.trim())}'`)
  const url = `${DRIVE}/files?q=${encodeURIComponent(parts.join(' and '))}&fields=nextPageToken,files(${FIELDS})&pageSize=200&orderBy=folder,name&${ALL}`
  return pages(email, url, 'listing the files in a Drive folder', 1000)
}

/** Saves a backup as a JSON file in the script backups folder, tagged so it can be found again. */
export async function createJsonFile(email: string, folderId: string, name: string, content: unknown, appProperties: Record<string, string>): Promise<DriveFile> {
  const boundary = 'gas-updater-' + Math.random().toString(36).slice(2)
  const meta = { name, mimeType: 'application/json', parents: [folderId], appProperties }
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(content, null, 1)}\r\n--${boundary}--`
  return g(email, `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}&supportsAllDrives=true`, `saving the backup “${name}”`, 'Drive API', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
}

export async function listBackups(email: string, folderId: string, docId: string): Promise<DriveFile[]> {
  const query = `'${q(folderId)}' in parents and trashed = false and appProperties has { key='gasUpdaterDocId' and value='${q(docId)}' }`
  return pages(email, `${DRIVE}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(${FIELDS},appProperties,createdTime)&orderBy=createdTime desc&pageSize=100&${ALL}`, 'listing the backups', 500)
}

/** Follows Drive's pages until there are no more, or `max` files. */
async function pages(email: string, url: string, doing: string, max: number): Promise<DriveFile[]> {
  const out: DriveFile[] = []
  let token: string | undefined
  do {
    const r = await g<{ files?: DriveFile[]; nextPageToken?: string }>(email, token ? `${url}&pageToken=${encodeURIComponent(token)}` : url, doing, 'Drive API')
    out.push(...(r.files ?? []))
    token = r.nextPageToken
  } while (token && out.length < max)
  return out.slice(0, max)
}

/** What Undo needs to know about a backup before trusting it. */
export async function getBackupMeta(email: string, id: string): Promise<DriveFile & { modifiedTime?: string; size?: string; lastModifyingUser?: { emailAddress?: string } }> {
  return g(email, `${DRIVE}/files/${encodeURIComponent(id)}?fields=id,name,mimeType,parents,appProperties,createdTime,modifiedTime,size,lastModifyingUser(emailAddress)&supportsAllDrives=true`, 'checking the backup', 'Drive API')
}

export async function downloadJson<T>(email: string, id: string, doing: string): Promise<T> {
  return g(email, `${DRIVE}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, doing, 'Drive API')
}

export async function createSpreadsheet(email: string, folderId: string, name: string): Promise<DriveFile> {
  return g(email, `${DRIVE}/files?fields=${FIELDS}&supportsAllDrives=true`, `creating “${name}”`, 'Drive API', json({ name, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [folderId] }))
}

// ── Docs ────────────────────────────────────────────────────────────────────

/** The script ID a document recorded in itself (named range "GAS_UPDATER_SCRIPT_ID:<id>"), if any. */
export async function stampedScriptId(email: string, docId: string, docName: string): Promise<string | null> {
  const r = await g<{ namedRanges?: Record<string, unknown> }>(email, `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}?fields=namedRanges`, `reading “${docName}”`, 'Docs API')
  const key = Object.keys(r.namedRanges ?? {}).find((k) => k.startsWith('GAS_UPDATER_SCRIPT_ID:'))
  return key ? key.slice('GAS_UPDATER_SCRIPT_ID:'.length) : null
}

// ── Sheets ──────────────────────────────────────────────────────────────────

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets'

export async function sheetTitles(email: string, id: string): Promise<string[]> {
  const r = await g<{ sheets?: { properties: { title: string } }[] }>(email, `${SHEETS}/${encodeURIComponent(id)}?fields=sheets.properties.title`, 'opening the update history sheet', 'Sheets API')
  return (r.sheets ?? []).map((s) => s.properties.title)
}

export async function addSheet(email: string, id: string, title: string): Promise<void> {
  await g(email, `${SHEETS}/${encodeURIComponent(id)}:batchUpdate`, `adding the tab “${title}”`, 'Sheets API', json({ requests: [{ addSheet: { properties: { title } } }] }))
}

export async function appendRows(email: string, id: string, tab: string, rows: string[][]): Promise<void> {
  const range = encodeURIComponent(`'${tab.replace(/'/g, "''")}'!A1`)
  await g(email, `${SHEETS}/${encodeURIComponent(id)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, 'writing to the update history sheet', 'Sheets API', json({ values: rows }))
}
