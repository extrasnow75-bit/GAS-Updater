import { describe, expect, it } from 'vitest'
import { cmpCounts, normalise, plan, shownDoc, summary, toolsFor, warnings, type DocChoice } from './compare'
import { DOCS, REPOS, exampleDocs } from './exampleData'
import { checkCounts, checkDocLines, choicesFor, exportRowsFor, noteOf, outcomeFor, parsePasted, resultLines, statusOf } from './run'
import type { UpdateResult } from './apiTypes'
import type { RepoKey } from './compare'
import { permDiff } from './compare'

const doc = (id: string) => DOCS.find((d) => d.id === id)!.files!
const main: DocChoice = { doc: 'main', t: {} }

describe('comparing a document with the repos', () => {
  it('counts differences against each repo', () => {
    expect(cmpCounts(doc('biol'), REPOS.main)).toEqual(['3 files differ', '2 missing'])
    expect(cmpCounts(doc('psyc'), REPOS.exp)).toEqual([])
  })

  it('updates only what differs, and adds missing tools', () => {
    const p = plan(doc('biol'), REPOS, main)
    const changed = p.filter((r) => r.res !== 'unchanged').map((r) => `${r.f}:${r.res}`)
    expect(changed).toEqual(['Code2.gs:updated', 'Code8.gs:updated', 'Sidebar8.html:updated', 'Code9.gs:added', 'Sidebar9.html:added'])
    expect(summary(doc('biol'), REPOS, main)).toBe('Will update: 3 tools from Main Repo · 1 not added')
  })

  it('never goes backwards by default: a newer copy in the document is kept', () => {
    const p = plan(doc('psyc'), REPOS, main)
    expect(p.find((r) => r.f === 'appsscript.json')!.res).toBe('unchanged')
  })

  it('keeps files that are not in GitHub unless told to remove them', () => {
    expect(plan(doc('hlth'), REPOS, main).find((r) => r.f === 'MyNotes.gs')!.res).toBe('unchanged')
    expect(plan(doc('hlth'), REPOS, { doc: 'main', t: { other: 'remove' } }).find((r) => r.f === 'MyNotes.gs')!.res).toBe('removed')
  })
})

describe('warnings', () => {
  it('flags a tool the chosen menu cannot open, and offers only fixes that work', () => {
    const w = warnings(doc('psyc'), REPOS, main)
    expect(w).toHaveLength(1)
    expect(w[0].fixes.map((f) => f.label)).toEqual(['Keep this document’s menu', 'Take the menu from the Experimental Repo'])
  })

  it('flags missing permissions when Create Video List is added on its own', () => {
    const w = warnings(doc('biol'), REPOS, { doc: 'main', t: { t10: 'exp' } })
    expect(w.map((x) => x.id)).toEqual(['menu:t10', 'perm:t10'])
    // Keeping BIOL's own menu would not help: it has no Create Video List item either.
    expect(w[0].fixes.map((f) => f.label)).not.toContain('Keep this document’s menu')
  })
})

describe('the whole-document toggle', () => {
  it('shows Mixed once tools come from different repos', () => {
    expect(shownDoc(doc('biol'), REPOS, { doc: 'main', t: { t10: 'exp' } })).toBe('mixed')
  })

  it('lights up again when every choice agrees with one repo', () => {
    const t = Object.fromEntries(toolsFor(doc('biol'), REPOS).filter((x) => x.k !== 't3' && x.k !== 't5').map((x) => [x.k, 'exp' as const]))
    expect(normalise(doc('biol'), REPOS, { doc: 'main', t }).doc).toBe('exp')
  })

  it('treats a tool that is identical in both repos as agreeing with either', () => {
    expect(shownDoc(doc('biol'), REPOS, { doc: 'main', t: { t2: 'exp' } })).toBe('main')
  })
})

describe('statuses and reports', () => {
  const both: RepoKey[] = ['main', 'exp']
  const docs = exampleDocs().filter((d) => d.type === 'Blueprint')
  const get = (id: string) => docs.find((d) => d.id === id)!
  it('gives every document one status, and the counts agree', () => {
    const c = checkCounts(docs, REPOS, both)
    expect(c.total).toBe(c.need + c.upToDate + c.cannot)
    expect(statusOf(get('nurs'), REPOS, both)).toBe('perm')
    expect(statusOf(get('hist'), REPOS, both)).toBe('none')
    expect(checkDocLines(get('nurs'), REPOS, both).some((l) => l.kind === 'error')).toBe(true)
  })
  it('measures "up to date" against the Main Repo, or the Experimental Repo when only it is compared', () => {
    expect(statusOf(get('psyc'), REPOS, both)).toBe('out')
    expect(noteOf(get('psyc'), REPOS, both)).toContain('Matches the Experimental Repo exactly')
    expect(statusOf(get('psyc'), REPOS, ['exp'])).toBe('ok')
  })
  it('skips a document with an unfixed warning and one that cannot be edited', () => {
    expect(outcomeFor(get('psyc'), REPOS).result).toBe('blocked')
    expect(outcomeFor(get('nurs'), REPOS).result).toBe('error')
    expect(outcomeFor(get('hist'), REPOS).result).toBe('skipped')
  })
  it('sends the main process one choice per file', () => {
    const o = outcomeFor(get('biol'), REPOS)
    expect(o.result).toBe('done')
    const ch = choicesFor(o.rows)
    expect(ch['Code2.gs']).toBe('main')
    expect(ch['Code10.gs']).toBeUndefined()
  })
  it('reports each file of an update and one export row per file', () => {
    const r: UpdateResult = { result: 'done', verified: true, backup: { id: 'b', name: 'BIOL backup', url: '' }, rows: [{ f: 'Code2.gs', res: 'updated', src: 'main', stamp: '2026-09-25 14:25 MDT' }, { f: 'Code3.gs', res: 'unchanged', src: 'main', stamp: '' }] }
    const L = resultLines('BIOL', r, false)
    expect(L.filter((l) => l.ts === '' && /^[✓·]/.test(l.msg))).toHaveLength(2)
    expect(L[L.length - 1].msg).toContain('updated and confirmed')
    expect(exportRowsFor('2026-11-29 10:00', get('biol'), r.rows, false, 'BIOL backup')).toHaveLength(2)
  })
})

describe('pasted addresses', () => {
  it('keeps Google file addresses and lists the other lines', () => {
    const r = parsePasted('https://docs.google.com/document/d/1KKlxnDcBXZJ1vrNrVsb_k03CJM7sS8i_m-Bm7LDz4_A/edit\nhello world\n\nhttps://example.com/x')
    expect(r.ok).toEqual(['1KKlxnDcBXZJ1vrNrVsb_k03CJM7sS8i_m-Bm7LDz4_A'])
    expect(r.bad).toEqual(['hello world', 'https://example.com/x'])
  })
})

describe('permissions', () => {
  it('says in plain words what a repo would add', () => {
    expect(permDiff(DOCS.find((d) => d.id === 'biol')!.files!, REPOS)).toBe('Experimental Repo adds Google Sheets')
  })
})

import { scopeNames, parseStamp, facts, fingerprint, contentKey } from './scriptFiles'

describe('reading real script files', () => {
  it('reads the "Last updated" stamp near the top', () => {
    expect(parseStamp('/**\n * Last updated on 2026-09-12 at 21:14 MDT\n */')).toBe('2026-09-12 21:14 MDT')
    expect(parseStamp('<!-- Blueprint Tools — Sidebar.html | Last updated on 2026-09-07 at 9:28 MDT -->')).toBe('2026-09-07 09:28 MDT')
    expect(parseStamp('no stamp')).toBe('')
  })
  it('ignores line-ending and trailing-space differences when comparing content', () => {
    expect(fingerprint('a\r\nb  \n\n')).toBe(fingerprint('a\nb\n'))
    expect(fingerprint('a\nb')).not.toBe(fingerprint('a\nc'))
  })
  it('finds the menu, the functions and what the code needs, ignoring comments', () => {
    const f = facts({ name: 'Code.gs', type: 'SERVER_JS', source: "function onOpen(){ ui.createMenu('X')\n.addItem('Time Estimator', 'showTime')\n// .addItem('Old', 'oldFn')\n} function showTime(){ SpreadsheetApp.create('x') }" })
    expect(f.menu).toEqual(['showTime'])
    expect(f.labels).toEqual({ showTime: 'Time Estimator' })
    expect(f.defines).toEqual(['onOpen', 'showTime'])
    expect(f.needs).toEqual(['Google Sheets'])
  })
  it('compares the settings file by meaning, so Google re-spacing it is not a change', () => {
    const a = { type: 'JSON', source: '{"timeZone":"America/Denver","oauthScopes":["x","y"]}' }
    const b = { type: 'JSON', source: '{\n  "oauthScopes": [\n    "x",\n    "y"\n  ],\n  "timeZone": "America/Denver"\n}' }
    expect(contentKey(a)).toBe(contentKey(b))
    expect(contentKey(a)).not.toBe(contentKey({ type: 'JSON', source: '{"timeZone":"America/Denver","oauthScopes":["x"]}' }))
  })
  it('names the permissions in plain words', () => {
    expect(scopeNames(JSON.stringify({ oauthScopes: ['https://www.googleapis.com/auth/documents', 'https://www.googleapis.com/auth/spreadsheets'] }))).toEqual(['Edit this document', 'Google Sheets'])
  })
})

describe('a document whose script is new and empty', () => {
  it('gets every tool from the chosen repo, and its starter Code.gs replaced', () => {
    const starter = { 'Code.gs': { ...Object.values(doc('biol'))[0], v: 'function myFunction() {\n  \n}\n', s: '', defines: ['myFunction'], menu: undefined } }
    for (const repo of ['main', 'exp'] as const) {
      const p = plan(starter as never, REPOS, { doc: repo, t: {} })
      const want = Object.keys(REPOS[repo])
      expect(p.filter((r) => r.res === 'added').map((r) => r.f).sort()).toEqual(want.filter((f) => f !== 'Code.gs').sort())
      expect(p.find((r) => r.f === 'Code.gs')!.res).toBe('updated')
    }
  })
})
