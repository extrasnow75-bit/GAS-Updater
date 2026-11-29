/**
 * Putting together the script an update will write, from the document's current files, the
 * person's choice for each file, and the repo snapshots this session loaded. Pure, so it can be
 * tested; the main process uses it right before writing.
 */
import type { Choice, RepoKey } from './compare'
import type { FileRow } from './apiTypes'
import { fingerprint, parseStamp, type ScriptFile } from './scriptFiles'

const VALID: Choice[] = ['main', 'exp', 'keep', 'remove']

export function assemble(current: ScriptFile[], choices: Record<string, Choice>, sources: Partial<Record<RepoKey, ScriptFile[]>>): { final: ScriptFile[]; rows: FileRow[] } {
  const cur = new Map(current.map((f) => [f.name, f]))
  const final: ScriptFile[] = []
  const rows: FileRow[] = []
  for (const name of new Set([...cur.keys(), ...Object.keys(choices)])) {
    const ch = choices[name] ?? 'keep'
    if (!VALID.includes(ch)) throw new Error(`Unexpected choice for ${name}.`)
    let next: ScriptFile | undefined
    if (ch === 'keep') next = cur.get(name)
    else if (ch === 'main' || ch === 'exp') {
      const src = sources[ch]
      if (!src) throw new Error('The repos were not loaded in this session. Run Check again.')
      next = src.find((f) => f.name === name)
    }
    const before = cur.get(name)
    if (!before && !next) continue
    if (next) final.push(next)
    const res: FileRow['res'] = !next ? 'removed' : !before ? 'added' : fingerprint(before.source) === fingerprint(next.source) ? 'unchanged' : 'updated'
    rows.push({ f: name, res, src: ch, stamp: parseStamp((next ?? before)!.source) })
  }
  if (!final.some((f) => f.type === 'JSON')) throw new Error('Not changed: the result would have no appsscript.json, which every script needs.')
  return { final, rows }
}
