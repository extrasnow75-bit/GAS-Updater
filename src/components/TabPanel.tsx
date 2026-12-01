/**
 * One tab: a set of scripts (Blueprint Tools or Quiz Formatter) and the documents that carry
 * them. Check reads every ticked document's script and compares it with the repos; Update and
 * Undo from backup change scripts, one document at a time, through the main process.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, FileText, Folder, Loader2, Check, ListChecks } from 'lucide-react'
import { ToolTable } from './ToolTable'
import { RunPanel, type RunSummary } from './RunPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { UndoDialog, type UndoItem } from './UndoDialog'
import { ScriptsCard, type RepoRow } from './ScriptsCard'
import { ActionButton, FOCUS_RING, OpenLink, Pill } from './ui'
import { ErrorText, ErrorDetails, cleanErrorMessage, splitDetails } from './ErrorText'
import { DEFAULT_CHOICE, REPO_KEYS, REPO_NAME, type DocChoice, type RepoKey, type Repos } from '../logic/compare'
import {
  checkCounts,
  checkDocLines,
  checkSentence,
  choicesFor,
  clock,
  exportRowsFor,
  localStamp,
  noteOf,
  outcomeFor,
  resultLines,
  statusOf,
  undoResultLines,
  type Doc,
  type DocStatus,
  type Line,
} from '../logic/run'
import type { BackupInfo, ChosenFile, ReposResult, SetKey, UndoResult, UpdateResult } from '../logic/apiTypes'

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
const EMPTY_REPOS: Repos = { main: {}, exp: {} }

const PILLS: Record<DocStatus, [string, string]> = {
  wait: ['Not checked', 'bg-gray-100 text-gray-800'],
  ok: ['Up to date', 'bg-green-100 text-green-800'],
  out: ['Out of date', 'bg-amber-100 text-amber-900'],
  none: ['Script not found', 'bg-gray-200 text-gray-900'],
  perm: ['No permission', 'bg-red-100 text-red-800'],
  error: ['Problem', 'bg-red-100 text-red-800'],
}

interface Run {
  kind: 'check' | 'update' | 'undo'
  practice: boolean
  total: number
  done: number
  started: number
  finished?: number
  lines: Line[]
  label: string
  updates: Map<string, UpdateResult>
  undos: Map<string, { r: UndoResult; backup: BackupInfo }>
}

export interface TabConfig {
  set: SetKey
  title: string
  docType: 'Blueprint' | 'Quiz'
  canUpdate: boolean
  notReadyNote?: string
  repoNames: Partial<Record<RepoKey, { label: string; repo: string; detail?: string }>>
  templateField: 'blueprintTemplate' | 'quizTemplate'
  templateLabel: string
}

export function TabPanel({
  cfg,
  docs,
  setDocs,
  account,
  testCopyOnly,
  template,
  historyId,
  busyElsewhere,
  onBusyChange,
  announce,
  onOpenPicker,
  onChooseTemplate,
  onPaste,
  onAfterRun,
}: {
  cfg: TabConfig
  docs: Doc[]
  setDocs(update: (all: Doc[]) => Doc[]): void
  account: string | undefined
  testCopyOnly: boolean
  template?: ChosenFile
  historyId?: string
  busyElsewhere: boolean
  onBusyChange(busy: boolean): void
  announce(text: string): void
  onOpenPicker(): void
  onChooseTemplate(): void
  onPaste(text: string): Promise<string>
  /** Called after a run that may have created the update history sheet. */
  onAfterRun(): void
}) {
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [choices, setChoices] = useState<Record<string, DocChoice>>({})
  const [wantCompare, setWantCompare] = useState<Set<RepoKey>>(new Set(Object.keys(cfg.repoNames) as RepoKey[]))
  const [practice, setPractice] = useState(true)
  const [reposRes, setReposRes] = useState<ReposResult | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [runKey, setRunKey] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [undoReq, setUndoReq] = useState<{ items: UndoItem[]; practice: boolean } | null>(null)
  const [openTables, setOpenTables] = useState<Set<string>>(new Set())
  const [pasted, setPasted] = useState('')
  const [note, setNote] = useState('')
  const [scriptDrafts, setScriptDrafts] = useState<Record<string, string>>({})
  const [sidState, setSidState] = useState<Record<string, { saving?: boolean; error?: string }>>({})
  const [now, setNow] = useState(Date.now())

  const running = !!run && run.finished === undefined
  useEffect(() => onBusyChange(running), [running, onBusyChange])
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [running])

  // New documents start ticked.
  const known = useRef(new Set<string>())
  useEffect(() => {
    const fresh = docs.filter((d) => !known.current.has(d.id)).map((d) => d.id)
    fresh.forEach((id) => known.current.add(id))
    if (fresh.length) setTicked((t) => new Set([...t, ...fresh]))
  }, [docs])

  const repos: Repos = useMemo(() => (reposRes ? { main: reposRes.repos.main?.files ?? {}, exp: reposRes.repos.exp?.files ?? {} } : EMPTY_REPOS), [reposRes])
  const loaded = REPO_KEYS.filter((k) => reposRes?.repos[k])
  const compared = useMemo(() => loaded.filter((k) => wantCompare.has(k)), [loaded.join(), wantCompare])
  const choiceOf = useCallback((id: string) => choices[id] ?? DEFAULT_CHOICE, [choices])
  const tickedDocs = useMemo(() => docs.filter((d) => ticked.has(d.id)), [docs, ticked])
  const checkedDocs = useMemo(() => docs.filter((d) => d.checked), [docs])
  const isProtected = useCallback((d: Doc) => testCopyOnly && !/TEST COPY/i.test(d.name), [testCopyOnly])
  const counts = useMemo(() => checkCounts(checkedDocs, repos, compared), [checkedDocs, repos, compared])
  const isBp = cfg.set === 'bp'

  const patchDoc = (id: string, p: Partial<Doc>) => setDocs((all) => all.map((d) => (d.id === id ? { ...d, ...p } : d)))
  const push = (ls: Line[], step = 0) => setRun((r) => (r ? { ...r, lines: [...r.lines, ...ls], done: r.done + step } : r))
  const startRun = (kind: Run['kind'], total: number, first: string, prac = false): void => {
    setRunKey((k) => k + 1)
    announce(first)
    setRun({ kind, practice: prac, total, done: 0, started: Date.now(), lines: [{ ts: clock(), msg: first, kind: 'info' }], label: localStamp(new Date()), updates: new Map(), undos: new Map() })
  }
  const finish = (ls: Line[]) => setRun((r) => (r ? { ...r, lines: [...r.lines, ...ls], done: r.total, finished: Date.now() } : r))

  /** Reads documents' scripts again, without a timeline (after an update or undo). Returns the new states. */
  const refresh = async (ids: string[]): Promise<Doc[]> => {
    const out: Doc[] = []
    for (const d of docs.filter((x) => ids.includes(x.id))) {
      let next: Doc
      try {
        const [res] = await window.api.docs.inspect(d.account, [d.id], cfg.set)
        next = { ...d, checked: true, state: res.state, canEdit: res.canEdit, message: res.message, files: res.files, scriptId: res.scriptId, name: res.name }
      } catch (e) {
        next = { ...d, checked: true, state: 'error', files: undefined, message: `The script could not be read again after the change, so its status is not known. Run Check again. ${cleanErrorMessage(String((e as Error)?.message ?? e))}` }
      }
      patchDoc(d.id, next)
      out.push(next)
    }
    return out
  }

  const loadRepos = async (): Promise<ReposResult> => {
    const rr = await window.api.repos.load(cfg.set)
    setReposRes(rr)
    return rr
  }

  const runCheck = async () => {
    const ds = tickedDocs
    startRun('check', ds.length + 1, `Checking ${plural(ds.length, 'document')}…`)
    let rr: ReposResult
    try {
      rr = await loadRepos()
    } catch (e) {
      finish([{ ts: clock(), msg: `✗ The repos could not be loaded: ${cleanErrorMessage(String((e as Error)?.message ?? e))}`, kind: 'error' }])
      return
    }
    const lines: Line[] = []
    for (const k of REPO_KEYS) {
      const info = rr.repos[k]
      if (info) lines.push({ ts: clock(), msg: `✓ ${REPO_NAME[k]} loaded: ${info.repo} (${info.branch}) at commit ${info.sha.slice(0, 7)}, ${plural(Object.keys(info.files).length, 'file')}`, kind: 'success' })
    }
    for (const e of rr.errors) lines.push({ ts: clock(), msg: `✗ ${REPO_NAME[e.key]} could not be loaded`, kind: 'error' }, { ts: '', msg: cleanErrorMessage(e.message), kind: 'warning' })
    push(lines, 1)
    const reposNow: Repos = { main: rr.repos.main?.files ?? {}, exp: rr.repos.exp?.files ?? {} }
    const cmp = REPO_KEYS.filter((k) => rr.repos[k] && wantCompare.has(k))
    const after: Doc[] = []
    for (const d of ds) {
      let next: Doc
      try {
        const [res] = await window.api.docs.inspect(d.account, [d.id], cfg.set)
        next = { ...d, checked: true, state: res.state, canEdit: res.canEdit, message: res.message, files: res.files, scriptId: res.scriptId, name: res.name, url: res.url || d.url }
      } catch (e) {
        next = { ...d, checked: true, state: 'error', message: cleanErrorMessage(String((e as Error)?.message ?? e)), files: undefined }
      }
      after.push(next)
      patchDoc(d.id, next)
      push(checkDocLines(next, reposNow, cmp), 1)
    }
    const c = checkCounts(after, reposNow, cmp)
    finish([{ ts: clock(), msg: checkSentence(c), kind: c.cannot ? 'warning' : 'success' }])
    // Keep ticked what still needs something from the person: out of date, or its script ID to paste.
    setTicked(new Set(after.filter((d) => ['out', 'none'].includes(statusOf(d, reposNow, cmp))).map((d) => d.id)))
    announce(`Check finished. ${checkSentence(c)}`)
  }

  const pendingOutcomes = useMemo(
    () =>
      new Map(
        tickedDocs.map((d) => {
          const o = outcomeFor(d, repos, choiceOf(d.id))
          // The safety switch: say so before "I understand", not one refusal at a time afterwards.
          return [d.id, !practice && o.result === 'done' && isProtected(d) ? { ...o, result: 'skipped' as const, message: 'Protected by the safety switch: there is no “TEST COPY” in its name, so only a practice run is allowed.' } : o]
        }),
      ),
    [tickedDocs, repos, choiceOf, practice, isProtected],
  )

  const runUpdate = async (permApproved = false) => {
    setConfirming(false)
    const ds = tickedDocs.filter((d) => pendingOutcomes.get(d.id)?.result === 'done')
    const prac = practice
    startRun('update', ds.length, `${prac ? 'Practice run: nothing will be changed. ' : ''}Updating ${plural(ds.length, 'document')}, using your choices…`, prac)
    const label = localStamp(new Date())
    let ok = 0
    let failed = 0
    const changed: string[] = []
    for (const d of ds) {
      push([{ ts: clock(), msg: `Updating "${d.name}"…`, kind: 'info' }])
      const o = pendingOutcomes.get(d.id)!
      let r: UpdateResult
      try {
        r = await window.api.run.update({ set: cfg.set, docId: d.id, choices: choicesFor(o.rows), practice: prac, runLabel: label, allowPermChange: permApproved })
      } catch (e) {
        r = { result: 'error', message: cleanErrorMessage(String((e as Error)?.message ?? e)), rows: [] }
      }
      if (r.result === 'done') ok++
      if (r.result === 'error' || r.result === 'refused') failed++
      // A failed write still has a backup, so the document may have changed: read it again too.
      if (!prac && (r.result === 'done' || r.backup)) changed.push(d.id)
      setRun((x) => (x ? { ...x, updates: new Map(x.updates).set(d.id, r) } : x))
      push(resultLines(d.name, r, prac), 1)
    }
    if (changed.length) {
      push([{ ts: clock(), msg: 'Reading the changed scripts again…', kind: 'info' }])
      const now = await refresh(changed)
      push(now.map((x) => ({ ts: '', msg: `"${x.name}" now: ${PILLS[statusOf(x, repos, compared)][0]}`, kind: 'info' as const })))
    }
    if (!prac) setPractice(true)
    finish([
      { ts: clock(), msg: prac ? `Practice run: ${plural(ok, 'document')} would be updated. Nothing was changed.` : `${plural(ok, 'document')} updated.`, kind: 'success' },
      ...(failed ? [{ ts: clock(), msg: `${plural(failed, 'document')} not updated.`, kind: 'warning' as const }] : []),
    ])
    announce(prac ? `Practice run finished: ${plural(ok, 'document')} would be updated.` : `Update finished: ${plural(ok, 'document')} updated. Practice run is on again.`)
    onAfterRun()
  }

  const runUndo = async (picks: { doc: Doc; backup: BackupInfo }[], prac: boolean) => {
    setUndoReq(null)
    startRun('undo', picks.length, `${prac ? 'Practice run: nothing will be changed. ' : ''}Undo from backup: ${plural(picks.length, 'document')}…`, prac)
    const label = localStamp(new Date())
    let ok = 0
    const changed: string[] = []
    for (const { doc, backup } of picks) {
      let r: UndoResult
      try {
        r = await window.api.run.undo(doc.id, backup.id, prac, label)
      } catch (e) {
        r = { result: 'error', message: cleanErrorMessage(String((e as Error)?.message ?? e)), changes: [] }
      }
      if (r.result === 'done') ok++
      if (!prac && (r.result === 'done' || r.backup)) changed.push(doc.id)
      setRun((x) => (x ? { ...x, undos: new Map(x.undos).set(doc.id, { r, backup }) } : x))
      push(undoResultLines(doc.name, backup.name, r, prac), 1)
    }
    if (changed.length) {
      push([{ ts: clock(), msg: 'Reading the changed scripts again…', kind: 'info' }])
      const now = await refresh(changed)
      push(now.map((x) => ({ ts: '', msg: `"${x.name}" now: ${PILLS[statusOf(x, repos, compared)][0]}`, kind: 'info' as const })))
    }
    finish([{ ts: clock(), msg: prac ? `Practice run: ${plural(ok, 'document')} would be put back. Nothing was changed.` : `${plural(ok, 'document')} put back from backup.`, kind: 'success' }])
    announce(prac ? 'Undo practice run finished.' : 'Undo from backup finished.')
    onAfterRun()
  }

  const exportRows = useMemo(() => {
    if (!run || run.finished === undefined) return []
    const rows: string[][] = []
    for (const [id, r] of run.updates) {
      const d = docs.find((x) => x.id === id)
      if (d && r.result === 'done') rows.push(...exportRowsFor(run.label, d, r.rows, run.practice, r.backup?.name))
    }
    for (const [id, { r, backup }] of run.undos) {
      const d = docs.find((x) => x.id === id)
      if (d && r.result === 'done')
        rows.push(...r.changes.map((c) => [run.label, d.account, d.name, d.url, `Undo from backup (${backup.name})`, c.f, c.stamp || '(none)', run.practice ? `Would be ${c.what === 'removed' ? 'removed' : 'put back'}` : c.what === 'removed' ? 'Removed' : 'Put back', run.practice ? '(practice run: no backup)' : r.backup?.name ?? '']))
    }
    return rows
  }, [run, docs])

  const summary: RunSummary | null = (() => {
    if (!run) return null
    const done = run.finished !== undefined
    const elapsedMs = (run.finished ?? now) - run.started
    const s = Math.round(elapsedMs / 1000)
    const elapsed = `Elapsed: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
    const progress = run.total ? Math.min(1, run.done / run.total) : 1
    if (run.kind === 'check') {
      return {
        headline: !done ? 'Checking…' : counts.need ? `${plural(counts.need, 'document')} need${counts.need === 1 ? 's' : ''} updating` : counts.cannot ? 'Check finished' : 'Every checked document is up to date',
        tone: counts.need || counts.cannot ? 'attention' : 'good',
        bad: done && counts.cannot ? `${counts.cannot} could not be checked or changed` : undefined,
        done,
        progress,
        elapsed,
        wrong: [
          ...(done ? (reposRes?.errors ?? []).map((e) => ({ cause: `The ${REPO_NAME[e.key]} could not be loaded, so documents were not compared with it.`, fix: splitDetails(e.message).plain, docs: [] as string[] })) : []),
          ...(counts.perm.length ? [{ cause: 'You can view these documents but not edit them.', fix: 'Ask the owner for edit access, or switch to the account that has it, then run Check again.', docs: counts.perm }] : []),
          ...(counts.none.length ? [{ cause: 'Their script was not found.', fix: 'In each document choose Extensions → Apps Script. If a document has no script yet, this creates an empty one, which is fine: the update fills it in. Copy the address from the browser’s address bar, paste it into the box in that document’s row below, and click Save.', docs: counts.none }] : []),
          ...(counts.error.length ? [{ cause: 'Something went wrong reading them.', fix: 'See the message in each row below.', docs: counts.error }] : []),
        ],
      }
    }
    const results = run.kind === 'update' ? [...run.updates.values()] : [...run.undos.values()].map((u) => u.r)
    const ok = results.filter((r) => r.result === 'done').length
    const bad = results.filter((r) => r.result === 'error' || r.result === 'refused').length
    const realUpdateBackups = run.kind === 'update' && !run.practice ? [...run.updates.entries()].filter(([, r]) => r.result === 'done' && r.backup) : []
    return {
      headline: !done ? (run.practice ? 'Practice run…' : run.kind === 'undo' ? 'Undoing…' : 'Updating…') : run.practice ? `Practice run: ${plural(ok, 'document')} would ${run.kind === 'undo' ? 'be put back' : 'be updated'}` : `${plural(ok, 'document')} ${run.kind === 'undo' ? 'put back from backup' : 'updated'}`,
      tone: bad ? 'attention' : 'good',
      bad: done && bad ? `${bad} not ${run.kind === 'undo' ? 'put back' : 'updated'}` : undefined,
      done,
      progress,
      elapsed,
      wrong: (() => {
        const entries = run.kind === 'update' ? [...run.updates.entries()].map(([id, r]) => [id, r] as const) : [...run.undos.entries()].map(([id, u]) => [id, u.r] as const)
        const names = (pick: (r: UpdateResult | UndoResult) => boolean) => entries.filter(([, r]) => pick(r)).map(([id]) => docs.find((d) => d.id === id)?.name ?? id)
        const refused = names((r) => r.result === 'refused')
        const failed = names((r) => r.result === 'error')
        return [
          ...(refused.length ? [{ cause: 'These were not changed, on purpose.', fix: 'The reason is in each document’s row below (for example the safety switch, or the script changed since Check).', docs: refused }] : []),
          ...(failed.length ? [{ cause: 'Something went wrong with these.', fix: 'See the message in each document’s row below. Where a backup was saved, the script may have changed: Check shows where it stands.', docs: failed }] : []),
        ]
      })(),
      exportRows,
      practice: run.practice,
      historyUrl: historyId ? `https://docs.google.com/spreadsheets/d/${historyId}/edit` : undefined,
      onExport: account
        ? async (rows: string[][]) => {
            const url = (await window.api.run.exportRun(account, `${run.kind === 'undo' ? 'Undo' : 'Update'} ${run.label.replace(':', '.')}`, rows)).url
            onAfterRun()
            return url
          }
        : undefined,
      onUpdateForReal:
        run.kind === 'update' && run.practice && cfg.canUpdate
          ? () => {
              setPractice(false)
              setTicked(new Set(run.updates.keys()))
              setConfirming(true)
            }
          : undefined,
      onUndoForReal:
        run.kind === 'undo' && run.practice
          ? () => setUndoReq({ items: [...run.undos.entries()].map(([id, u]) => ({ doc: docs.find((d) => d.id === id)!, fixed: u.backup })).filter((i) => i.doc), practice: false })
          : undefined,
      onUndo: realUpdateBackups.length
        ? () =>
            setUndoReq({
              items: realUpdateBackups
                .map(([id, r]) => ({ doc: docs.find((d) => d.id === id)!, fixed: { id: r.backup!.id, name: r.backup!.name, url: r.backup!.url, when: new Date().toISOString(), reason: 'update' as const } }))
                .filter((i) => i.doc),
              practice: true,
            })
        : undefined,
    }
  })()

  const statusLine = (() => {
    if (!docs.length) return null
    if (running) return { tone: 'blue', text: run!.kind === 'check' ? 'Checking…' : run!.kind === 'undo' ? 'Undoing…' : 'Updating…' }
    if (checkedDocs.length) return { tone: 'amber', text: checkSentence(counts) + (reposRes?.errors.length ? ` ${reposRes.errors.map((e) => `${REPO_NAME[e.key]} not loaded.`).join(' ')}` : '') }
    return { tone: 'green', text: `${plural(docs.length, 'document')} in the list. Tick the ones to check, then choose Check selected.` }
  })()

  const updatable = tickedDocs.filter((d) => statusOf(d, repos, compared) === 'out' || (d.checked && d.state === 'ok'))
  const canCheck = tickedDocs.length > 0 && !running && !busyElsewhere && !!account
  const canUpdate = cfg.canUpdate && updatable.length > 0 && !running && !busyElsewhere && !!reposRes
  const tableDocs = isBp ? docs.filter((d) => d.checked && d.files && statusOf(d, repos, compared) === 'out') : []
  const onToggleTable = useCallback((id: string) => setOpenTables((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }), [])
  const onChoice = useCallback((id: string, c: DocChoice) => setChoices((cur) => ({ ...cur, [id]: c })), [])
  const runUpdates = run?.kind === 'update' && run.finished !== undefined ? run.updates : null
  const runUndos = run?.kind === 'undo' && run.finished !== undefined ? run.undos : null

  const saveScriptId = async (d: Doc) => {
    const text = scriptDrafts[d.id] ?? ''
    setSidState((s) => ({ ...s, [d.id]: { saving: true } }))
    try {
      await window.api.docs.setScriptId(d.id, text)
      announce(`Script saved for ${d.name}. Checking it…`)
      const [now] = await refresh([d.id])
      setScriptDrafts((s) => ({ ...s, [d.id]: '' }))
      setSidState((s) => ({ ...s, [d.id]: {} }))
      setTicked((t) => new Set(t).add(d.id))
      const label = now ? PILLS[statusOf(now, repos, compared)][0] : 'Not checked'
      announce(`${d.name}: ${label}.`)
      // The paste box goes away once the script is found: keep focus on this document's tick box.
      setTimeout(() => document.getElementById(`tick-${d.id}`)?.focus(), 50)
    } catch (e) {
      setSidState((s) => ({ ...s, [d.id]: { error: cleanErrorMessage(String((e as Error)?.message ?? e)) } }))
    }
  }

  const repoRows: RepoRow[] = (Object.entries(cfg.repoNames) as [RepoKey, { label: string; repo: string; detail?: string }][]).map(([k, r]) => {
    const info = reposRes?.repos[k]
    const err = reposRes?.errors.find((e) => e.key === k)
    return {
      name: r.label,
      repo: r.repo,
      url: `https://github.com/${r.repo}`,
      detail: info ? `${plural(Object.keys(info.files).length, 'file')} at commit ${info.sha.slice(0, 7)}` : err ? 'could not be loaded (see the Check timeline)' : r.detail ?? 'loaded when you run Check',
      badge: info ? ['Loaded', 'bg-green-100 text-green-800'] : err ? ['Not loaded', 'bg-red-100 text-red-800'] : ['Not loaded yet', 'bg-gray-100 text-gray-800'],
    }
  })

  return (
    <>
      <section className="max-w-2xl mx-auto pt-4 pb-4 px-6 space-y-3.5" aria-labelledby={`${cfg.set}-docs-heading`}>
        <h2 className="sr-only">{cfg.title}</h2>
        {cfg.notReadyNote && (
          <div className="flex items-start gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            <p>{cfg.notReadyNote}</p>
          </div>
        )}
        <ScriptsCard summary={`${Object.values(cfg.repoNames).map((r) => r!.label).join(' · ')} · ${cfg.templateLabel}`} repos={repoRows} templateLabel={cfg.templateLabel} template={template?.name ?? ''} onChooseTemplate={onChooseTemplate} attention={!!reposRes?.errors.length} />

        <fieldset disabled={running} className="space-y-3.5 min-w-0">
          <div className="rounded-2xl border-2 p-4 border-gray-200 bg-white">
            <div className="flex items-center gap-2 mb-1">
              {isBp ? <FileText className="w-4 h-4 text-[#0033a0]" aria-hidden="true" /> : <ListChecks className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />}
              <h3 className="font-black text-[15px]">Update GAS in Documents</h3>
            </div>
            <p className="text-[13px] text-gray-600 mb-2.5">
              Choose the {isBp ? 'blueprints whose Blueprint Tools scripts' : 'quiz question documents whose Quiz Formatter script'} you want to check and update. They all go into the one list below, without duplicates.
            </p>
            <label className="text-[13px] font-bold block mb-1" htmlFor={`${cfg.set}-cycle`}>By design cycle <span className="font-normal text-gray-600">(coming later)</span></label>
            <div className="flex gap-2">
              <select id={`${cfg.set}-cycle`} disabled className="flex-1 min-w-0 border-2 border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-gray-50 text-gray-600">
                <option>Comes once the live multi-semester list is connected</option>
              </select>
            </div>
            <div className="flex items-center gap-3 my-3 text-xs text-gray-600" aria-hidden="true"><span className="flex-1 border-t border-gray-200" />or<span className="flex-1 border-t border-gray-200" /></div>
            <ActionButton enabled={!!account} onClick={onOpenPicker} variant="outline" why="sign in to Google first" className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5">
              <Folder className="w-4 h-4" aria-hidden="true" />
              {isBp ? 'Choose blueprints from Drive' : 'Choose quiz documents from Drive'}
            </ActionButton>
            <div className="flex items-center gap-3 my-3 text-xs text-gray-600" aria-hidden="true"><span className="flex-1 border-t border-gray-200" />or paste document addresses<span className="flex-1 border-t border-gray-200" /></div>
            <div className="flex gap-2 items-stretch">
              <textarea rows={2} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Document addresses, one per line" placeholder="One address per line: https://docs.google.com/document/d/…" className="flex-1 min-w-0 border-2 border-gray-500 rounded-xl px-3.5 py-2 text-sm resize-none focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200" />
              <ActionButton
                enabled={!!pasted.trim() && !!account}
                onClick={async () => {
                  const msg = await onPaste(pasted)
                  setNote(msg)
                  setPasted('')
                }}
                variant="outline"
                why={account ? 'paste an address first' : 'sign in to Google first'}
                className="flex-shrink-0 px-4"
              >
                Add<span className="sr-only"> pasted addresses</span>
              </ActionButton>
            </div>
            <p role="status" className="text-xs text-[#0a2a6b] mt-2 empty:hidden">{note}</p>
          </div>

          <h3 id={`${cfg.set}-docs-heading`} tabIndex={-1} className="text-[12px] text-gray-700 uppercase tracking-wide font-black px-1 pt-1 focus:outline-none">
            {isBp ? 'Blueprints' : 'Quiz documents'}
          </h3>

          {docs.length > 0 && isBp && (
            <fieldset className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-[13px]">
              <legend className="sr-only">Check compares with</legend>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-bold" aria-hidden="true">Check compares with:</span>
                {(Object.keys(cfg.repoNames) as RepoKey[]).map((r) => (
                  <label key={r} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={wantCompare.has(r)} onChange={(e) => setWantCompare((c) => { const n = new Set(c); if (e.target.checked) n.add(r); else n.delete(r); return n })} className="w-4 h-4 accent-[#0033a0]" />
                    {REPO_NAME[r]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {statusLine && (
            <div className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[12.5px] ${statusLine.tone === 'green' ? 'bg-green-50 border-green-200 text-green-900' : statusLine.tone === 'amber' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-blue-50 border-blue-200 text-[#0a2a6b]'}`}>
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${statusLine.tone === 'green' ? 'bg-green-600' : statusLine.tone === 'amber' ? 'bg-amber-500' : 'bg-[#0033a0]'}`} aria-hidden="true" />
              <span className="flex-1">{statusLine.text}</span>
            </div>
          )}

          {docs.length === 0 ? (
            <p className="text-[13px] text-gray-600 px-1">Nothing here yet. Add documents above.</p>
          ) : (
            <div className="rounded-xl border-2 border-gray-200 overflow-hidden bg-white">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-gray-50 border-b border-gray-200">
                <label className="flex items-center gap-2 text-[13px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tickedDocs.length === docs.length}
                    ref={(el) => { if (el) el.indeterminate = tickedDocs.length > 0 && tickedDocs.length < docs.length }}
                    onChange={(e) => setTicked(e.target.checked ? new Set(docs.map((d) => d.id)) : new Set())}
                    className="w-4 h-4 accent-[#0033a0]"
                  />
                  Select all
                </label>
                <span className="ml-auto text-[11px] text-gray-600 tabular-nums">{tickedDocs.length} of {docs.length} selected</span>
                {tableDocs.length > 0 && (
                  <button type="button" onClick={() => setOpenTables(openTables.size >= tableDocs.length ? new Set() : new Set(tableDocs.map((d) => d.id)))} className={`text-[11px] font-bold text-blue-700 underline rounded ${FOCUS_RING}`}>
                    {openTables.size >= tableDocs.length ? 'Close all tool tables' : 'Open all tool tables'}
                  </button>
                )}
                <button type="button" onClick={() => { setDocs((all) => all.filter((d) => d.type !== cfg.docType)); setTicked(new Set()); known.current.clear(); setRun(null); announce('List cleared.'); setTimeout(() => document.getElementById(`${cfg.set}-docs-heading`)?.focus(), 50) }} className={`text-[11px] font-bold text-gray-700 underline rounded ${FOCUS_RING}`}>
                  Clear list
                </button>
              </div>
              {tableDocs.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs">
                  <span className="font-bold text-gray-800">Update every ticked document from:</span>
                  {loaded.map((r) => (
                    <button key={r} type="button" onClick={() => { const ids = tickedDocs.filter((d) => d.files).map((d) => d.id); setChoices((c) => ({ ...c, ...Object.fromEntries(ids.map((id) => [id, { doc: r, t: {} }])) })); announce(`${plural(ids.length, 'ticked document')} set to update from the ${REPO_NAME[r]}.`) }} className={`rounded-lg border-2 border-[#0033a0] text-[#0033a0] font-black px-2.5 py-1 hover:bg-blue-50 ${FOCUS_RING}`}>
                      {REPO_NAME[r]}
                    </button>
                  ))}
                  <span className="text-gray-600">Resets each one’s tool choices.</span>
                </div>
              )}

              <ul aria-label={isBp ? 'Blueprints' : 'Quiz documents'}>
                {docs.map((d) => {
                  const st = statusOf(d, repos, compared)
                  const u = runUpdates?.get(d.id)
                  const un = runUndos?.get(d.id)
                  const showTable = isBp && st === 'out' && !u && !un
                  const pill = !isBp && st === 'out' ? (['Old version', 'bg-amber-100 text-amber-900'] as [string, string]) : PILLS[st]
                  return (
                    <li key={d.id} className="border-t border-gray-100 first:border-t-0 px-3 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <input id={`tick-${d.id}`} type="checkbox" checked={ticked.has(d.id)} onChange={() => setTicked((t) => { const n = new Set(t); if (n.has(d.id)) n.delete(d.id); else n.add(d.id); return n })} className="w-4 h-4 mt-0.5 accent-[#0033a0] flex-shrink-0" aria-label={d.name} />
                        <FileText className="w-4 h-4 mt-0.5 text-blue-600 flex-shrink-0" aria-hidden="true" />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <h4 className="text-[13.5px] font-black [overflow-wrap:anywhere]">{d.name}</h4>
                            {isProtected(d) && <Pill className="bg-gray-100 text-gray-800">Protected by safety switch: no TEST COPY in name</Pill>}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-600 mt-0.5">
                            <span className="[overflow-wrap:anywhere]">{d.account}</span>
                            <OpenLink url={d.url} label={d.name} />
                            {isBp && d.state === 'ok' && !running && (
                              <button type="button" onClick={() => setUndoReq({ items: [{ doc: d }], practice: true })} className={`text-blue-700 underline font-bold rounded ${FOCUS_RING}`}>
                                Undo from backup…<span className="sr-only"> for {d.name}</span>
                              </button>
                            )}
                          </div>
                          {u ? (
                            u.result === 'error' || u.result === 'refused' ? (
                              <div className="mt-1.5 flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl text-[12.5px] text-red-800">
                                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-700" aria-hidden="true" />
                                <div className="min-w-0">
                                  <p><ErrorText message={u.message ?? ''} /></p>
                                  <ErrorDetails message={u.message ?? ''} />
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-gray-700 mt-0.5">
                                {run?.practice
                                  ? `Practice run: ${plural(u.rows.filter((r) => r.res !== 'unchanged').length, 'file')} would change. Nothing was changed.`
                                  : u.result === 'nochange'
                                    ? 'Nothing to update with the choices made.'
                                    : <>{u.verified ? 'Backed up, updated, and read back: every file matches what was chosen.' : u.message} {u.backup && <OpenLink url={u.backup.url} label={`for ${d.name}`}>Open backup</OpenLink>}</>}
                              </p>
                            )
                          ) : un ? (
                            <p className="text-xs text-gray-700 mt-0.5">{un.r.result === 'done' ? (run?.practice ? `Practice run: ${plural(un.r.changes.length, 'file')} would go back to the backup.` : 'Put back from the backup. The script before the undo was saved too.') : <ErrorText message={un.r.message ?? 'Nothing to undo.'} />}</p>
                          ) : st === 'error' ? (
                            <div className="mt-1.5 flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl text-[12.5px] text-red-800">
                              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-700" aria-hidden="true" />
                              <div className="min-w-0">
                                <p><ErrorText message={d.message ?? ''} /></p>
                                <ErrorDetails message={d.message ?? ''} />
                              </div>
                            </div>
                          ) : st !== 'wait' ? (
                            <p className={`text-xs mt-0.5 ${st === 'perm' ? 'text-red-700' : 'text-gray-700'}`}><ErrorText message={noteOf(d, repos, compared)} /></p>
                          ) : null}
                          {st === 'none' && !u && (
                            <div className="mt-1.5">
                              <div className="flex flex-wrap gap-2 items-center">
                                <label className="sr-only" htmlFor={`sid-${d.id}`}>Apps Script editor address for {d.name}</label>
                                <input
                                  id={`sid-${d.id}`}
                                  value={scriptDrafts[d.id] ?? ''}
                                  onChange={(e) => setScriptDrafts((s) => ({ ...s, [d.id]: e.target.value }))}
                                  aria-invalid={!!sidState[d.id]?.error}
                                  aria-describedby={sidState[d.id]?.error ? `sid-err-${d.id}` : undefined}
                                  placeholder="Paste the Apps Script editor address (…/projects/…/edit)"
                                  className="flex-1 min-w-[14rem] border-2 border-gray-500 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200"
                                />
                                <ActionButton enabled={!!scriptDrafts[d.id]?.trim() && !sidState[d.id]?.saving} onClick={() => void saveScriptId(d)} variant="outline" why={sidState[d.id]?.saving ? 'checking the script' : 'paste the address first'} className="px-3 py-1 text-xs inline-flex items-center gap-1">
                                  {sidState[d.id]?.saving ? <><Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />Checking…</> : <>Save<span className="sr-only"> script address for {d.name}</span></>}
                                </ActionButton>
                              </div>
                              <div role="alert">
                                {sidState[d.id]?.error && <p id={`sid-err-${d.id}`} className="mt-1 text-xs text-red-800"><ErrorText message={sidState[d.id]!.error!} /></p>}
                              </div>
                            </div>
                          )}
                        </div>
                        <span className="flex-shrink-0 text-right">
                          {u ? (
                            u.result === 'done' ? (
                              <Pill className="bg-green-100 text-green-800 inline-flex items-center gap-1"><Check className="w-3 h-3" aria-hidden="true" />{run?.practice ? 'Would update' : 'Updated'}</Pill>
                            ) : u.result === 'nochange' ? (
                              <Pill className="bg-gray-100 text-gray-800">No change</Pill>
                            ) : (
                              <Pill className="bg-red-100 text-red-800">Not updated</Pill>
                            )
                          ) : un ? (
                            <Pill className="bg-blue-100 text-[#0a2a6b]">{un.r.result === 'done' ? (run?.practice ? 'Would put back' : 'Put back') : 'Not put back'}</Pill>
                          ) : running && ticked.has(d.id) && run?.kind !== 'check' ? (
                            <Pill className="bg-blue-100 text-[#0a2a6b] inline-flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />Working</Pill>
                          ) : (
                            <Pill className={pill[1]}>{pill[0]}</Pill>
                          )}
                        </span>
                      </div>
                      {showTable && d.files && (
                        <ToolTable docId={d.id} docName={d.name} doc={d.files} repos={repos} compared={compared} choice={choiceOf(d.id)} open={openTables.has(d.id)} onToggle={onToggleTable} onChoice={onChoice} announce={announce} />
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </fieldset>

        {summary && <RunPanel key={runKey} idPrefix={cfg.set} title={run!.kind === 'check' ? 'Check' : run!.kind === 'undo' ? 'Undo' : 'Update'} summary={summary} lines={run!.lines} onClear={() => setRun(null)} />}
      </section>

      {docs.length > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-gray-300 bg-white/95 backdrop-blur shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
          <div className="max-w-2xl mx-auto px-6 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2 text-[13px] cursor-pointer">
              <input type="checkbox" checked={practice} disabled={running} onChange={(e) => setPractice(e.target.checked)} className="w-4 h-4 accent-[#0033a0]" />
              <span><b>Practice run</b> <span className="text-gray-600">(changes nothing)</span></span>
            </label>
            <span className="text-xs text-gray-700 tabular-nums">{running ? 'Working…' : busyElsewhere ? 'The other tab is busy…' : `${tickedDocs.length} ticked`}</span>
            <div className="ml-auto flex gap-2">
              <ActionButton enabled={canCheck} onClick={() => void runCheck()} variant="outline" why={!account ? 'sign in to Google first' : running || busyElsewhere ? 'wait for the current run to finish' : 'tick at least one document'} className="px-4 py-2">
                Check selected
              </ActionButton>
              <ActionButton enabled={canUpdate} onClick={() => setConfirming(true)} variant={practice ? 'primary' : 'danger'} why={!cfg.canUpdate ? 'this tab is not ready for updates yet' : running || busyElsewhere ? 'wait for the current run to finish' : !reposRes ? 'run Check first' : 'tick at least one checked document that is out of date'} className="px-4 py-2">
                {practice ? 'Update selected (practice)' : 'Update selected (for real)'}
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <ConfirmDialog
          docs={tickedDocs}
          outcomes={pendingOutcomes}
          choiceOf={choiceOf}
          repos={repos}
          practice={practice}
          onPractice={setPractice}
          onCancel={() => setConfirming(false)}
          onStart={(permApproved) => void runUpdate(permApproved)}
          fallbackFocus={() => document.getElementById(`${cfg.set}-docs-heading`)}
          onGoTo={(id) => {
            setConfirming(false)
            setOpenTables((s) => new Set(s).add(id))
            setTimeout(() => {
              const el = document.querySelector<HTMLElement>(`[data-doc-table="${id}"]`)
              el?.scrollIntoView({ block: 'center' })
              el?.querySelector<HTMLElement>('input:checked, input, button')?.focus()
            }, 80)
          }}
        />
      )}
      {undoReq && <UndoDialog items={undoReq.items} startPractice={undoReq.practice} onCancel={() => setUndoReq(null)} onStart={(p, prac) => void runUndo(p, prac)} fallbackFocus={() => document.getElementById(`${cfg.set}-docs-heading`)} />}
    </>
  )
}
