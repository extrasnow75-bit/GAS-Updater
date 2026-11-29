/**
 * Turning real script files into the facts the comparison uses. Pure functions, shared by the
 * main process (which reads GitHub and Google) and the tests.
 *
 * File names are always written as in GitHub (Code.gs, Sidebar.html, appsscript.json). Apps
 * Script stores them without the extension plus a type; these helpers convert both ways.
 */
import type { FileSet, FileVersion } from './compare'

export type ScriptType = 'SERVER_JS' | 'HTML' | 'JSON'
export interface ScriptFile {
  /** As in GitHub, e.g. "Code9.gs". */
  name: string
  type: ScriptType
  source: string
}

/** Only these kinds of file belong in a script project. */
export function isScriptFileName(name: string): boolean {
  return /^[^/\\]+\.(gs|html)$/i.test(name) || name === 'appsscript.json'
}

export function fromRepoName(name: string): { name: string; type: ScriptType } {
  if (name === 'appsscript.json') return { name: 'appsscript', type: 'JSON' }
  if (/\.gs$/i.test(name)) return { name: name.replace(/\.gs$/i, ''), type: 'SERVER_JS' }
  return { name: name.replace(/\.html$/i, ''), type: 'HTML' }
}

export function toRepoName(name: string, type: ScriptType | string): string {
  if (type === 'JSON') return 'appsscript.json'
  if (type === 'HTML') return `${name}.html`
  return `${name}.gs`
}

/** Line endings and trailing blank space differ between Windows, GitHub and Apps Script. */
export function normalise(source: string): string {
  return source.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '\n')
}

/** JSON with its keys in a fixed order, so spacing and key order do not count as a change. */
function canonicalJson(source: string): string | null {
  try {
    const sort = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v
    return JSON.stringify(sort(JSON.parse(source)))
  } catch {
    return null
  }
}

/** What counts as "the same content": settings files by meaning, code by text. */
export function contentKey(file: { type: ScriptType | string; source: string }): string {
  return fingerprint(file.type === 'JSON' ? canonicalJson(file.source) ?? file.source : file.source)
}

/** A short fingerprint of a file's content (FNV-1a, 2 x 32-bit), for comparing only. */
export function fingerprint(source: string): string {
  const s = normalise(source)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193 ^ s.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}

/** "2026-09-12 21:14 MDT" from "Last updated on 2026-09-12 at 21:14 MDT", or "". */
export function parseStamp(source: string): string {
  const m = /Last updated on (\d{4}-\d{2}-\d{2}) at (\d{1,2}:\d{2})(?:\s*([A-Z]{2,5}))?/.exec(source.slice(0, 4000))
  if (!m) return ''
  const time = m[2].length === 4 ? '0' + m[2] : m[2]
  return `${m[1]} ${time}${m[3] ? ' ' + m[3] : ''}`
}

/** Plain-language names for the permissions in appsscript.json. */
const SCOPE_NAMES: [RegExp, string][] = [
  [/\/auth\/documents/, 'Edit this document'],
  [/\/auth\/script\.container\.ui/, 'Menus and sidebars'],
  [/\/auth\/script\.external_request/, 'Connect to outside services'],
  [/\/auth\/spreadsheets/, 'Google Sheets'],
  [/\/auth\/drive/, 'Google Drive'],
  [/\/auth\/calendar/, 'Google Calendar'],
  [/\/auth\/script\.send_mail|\/auth\/gmail/, 'Send email'],
  [/\/auth\/forms/, 'Google Forms'],
  [/\/auth\/presentations/, 'Google Slides'],
]

export function scopeNames(manifest: string): string[] {
  try {
    const scopes = (JSON.parse(manifest).oauthScopes ?? []) as string[]
    const out = new Set<string>()
    for (const sc of scopes) {
      const hit = SCOPE_NAMES.find(([re]) => re.test(sc))
      out.add(hit ? hit[1] : sc.replace(/^https:\/\/www\.googleapis\.com\/auth\//, ''))
    }
    return [...out]
  } catch {
    return []
  }
}

/** Which permissions a piece of code obviously needs, by the Google services it uses. */
const NEEDS: [RegExp, string][] = [
  [/\bSpreadsheetApp\b/, 'Google Sheets'],
  [/\bCalendarApp\b/, 'Google Calendar'],
  [/\bUrlFetchApp\b/, 'Connect to outside services'],
  [/\bFormApp\b/, 'Google Forms'],
  [/\bSlidesApp\b/, 'Google Slides'],
]

export function facts(file: ScriptFile): FileVersion {
  const v: FileVersion = { s: parseStamp(file.source), v: contentKey(file) }
  if (file.type === 'JSON') {
    v.scopes = scopeNames(file.source)
    return v
  }
  if (file.type === 'SERVER_JS') {
    // Comments are removed first so a commented-out menu item or call does not count.
    const code = file.source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    v.defines = [...code.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1])
    const items = [...code.matchAll(/\.addItem\(\s*(['"`])((?:(?!\1).)*)\1\s*,\s*(['"`])([\w$.]+)\3/g)]
    if (items.length) {
      v.menu = items.map((m) => m[4])
      v.labels = Object.fromEntries(items.map((m) => [m[4], m[2]]))
    }
    const needs = NEEDS.filter(([re]) => re.test(code)).map(([, n]) => n)
    if (needs.length) v.needs = needs
  }
  return v
}

export function toFileSet(files: ScriptFile[]): FileSet {
  return Object.fromEntries(files.filter((f) => isScriptFileName(f.name)).map((f) => [f.name, facts(f)]))
}
