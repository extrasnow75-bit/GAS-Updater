import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import type { ScriptFile } from './scriptFiles'

const f = (name: string, source: string): ScriptFile => ({ name, type: name === 'appsscript.json' ? 'JSON' : name.endsWith('.html') ? 'HTML' : 'SERVER_JS', source })
const current = [f('Code.gs', 'old code'), f('Code2.gs', 'same'), f('MyNotes.gs', 'notes'), f('appsscript.json', '{}')]
const main = [f('Code.gs', '// Last updated on 2026-09-12 at 21:14 MDT\nnew code'), f('Code2.gs', 'same'), f('Code9.gs', 'nine'), f('appsscript.json', '{}')]

describe('putting together the script to write', () => {
  it('takes chosen files from the repo, keeps the rest, and reports each file', () => {
    const { final, rows } = assemble(current, { 'Code.gs': 'main', 'Code2.gs': 'main', 'Code9.gs': 'main' }, { main })
    expect(final.map((x) => x.name).sort()).toEqual(['Code.gs', 'Code2.gs', 'Code9.gs', 'MyNotes.gs', 'appsscript.json'])
    expect(Object.fromEntries(rows.map((r) => [r.f, r.res]))).toEqual({ 'Code.gs': 'updated', 'Code2.gs': 'unchanged', 'MyNotes.gs': 'unchanged', 'appsscript.json': 'unchanged', 'Code9.gs': 'added' })
    expect(rows.find((r) => r.f === 'Code.gs')!.stamp).toBe('2026-09-12 21:14 MDT')
  })
  it('removes a file only when asked', () => {
    const { final, rows } = assemble(current, { 'MyNotes.gs': 'remove' }, { main })
    expect(final.some((x) => x.name === 'MyNotes.gs')).toBe(false)
    expect(rows.find((r) => r.f === 'MyNotes.gs')!.res).toBe('removed')
  })
  it('refuses to write a script without appsscript.json, or from a repo that was not loaded', () => {
    expect(() => assemble(current, { 'appsscript.json': 'remove' }, { main })).toThrow(/appsscript\.json/)
    expect(() => assemble(current, { 'Code.gs': 'exp' }, { main })).toThrow(/not loaded/)
  })
})

