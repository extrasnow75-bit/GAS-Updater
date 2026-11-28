/**
 * The Quiz Formatter tab. Much simpler than Blueprint Tools: one repo, one file (Code.gs), so a
 * document is Up to date, Old version or No script. Until the rewritten Quiz Formatter is in its
 * repo, Check works but Update is not available. TEST BUILD: example data only.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, FileText, Folder, Plus } from 'lucide-react'
import { ActionButton, AccountBadge, FOCUS_RING, OpenLink, Pill } from './ui'
import { RunPanel, type RunSummary } from './RunPanel'
import { DOCS, QUIZ_FORMATTER } from '../logic/exampleData'
import { parsePasted, type Line, type ListDoc } from '../logic/run'

const TICK_MS = 110
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
const clock = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })

const STATUS: Record<'wait' | 'old' | 'none' | 'ok', [string, string]> = {
  wait: ['Not checked', 'bg-gray-100 text-gray-800'],
  old: ['Old version', 'bg-amber-100 text-amber-900'],
  none: ['No script', 'bg-gray-100 text-gray-800'],
  ok: ['Up to date', 'bg-green-100 text-green-800'],
}

export function QuizTab({
  docs,
  onAddDocs,
  onClearDocs,
  onOpenPicker,
  busyElsewhere,
  onBusyChange,
  announce,
  scriptsCard,
}: {
  docs: ListDoc[]
  onAddDocs(ids: string[]): string
  onClearDocs(): void
  onOpenPicker(): void
  busyElsewhere: boolean
  onBusyChange(busy: boolean): void
  announce(text: string): void
  scriptsCard: React.ReactNode
}) {
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [lines, setLines] = useState<Line[]>([])
  const [shown, setShown] = useState(0)
  const [runKey, setRunKey] = useState(0)
  const [started, setStarted] = useState(0)
  const [practice, setPractice] = useState(true)
  const [note, setNote] = useState('')
  const [pasted, setPasted] = useState('')

  // New documents start ticked.
  const ids = docs.map((d) => d.id).join()
  useEffect(() => {
    setTicked((t) => new Set([...[...t].filter((id) => docs.some((d) => d.id === id)), ...docs.filter((d) => !checked.has(d.id)).map((d) => d.id)]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  const running = lines.length > 0 && shown < lines.length
  useEffect(() => onBusyChange(running), [running, onBusyChange])
  useEffect(() => {
    if (!running) return
    const t = setTimeout(() => setShown((n) => n + 1), TICK_MS)
    return () => clearTimeout(t)
  }, [running, shown])

  const tickedDocs = docs.filter((d) => ticked.has(d.id))
  const state = (d: ListDoc) => (checked.has(d.id) ? d.quizState ?? 'none' : 'wait')
  const checkedDocs = docs.filter((d) => checked.has(d.id))
  const counts = useMemo(() => {
    const c = { old: 0, none: 0, ok: 0 }
    for (const d of checkedDocs) c[d.quizState ?? 'none']++
    return c
  }, [checkedDocs])
  const sentence = `Checked ${plural(checkedDocs.length, 'quiz document')}: ${[
    counts.old ? `${counts.old} ${counts.old === 1 ? 'has' : 'have'} the old Quiz Formatter` : '',
    counts.none ? `${counts.none} ${counts.none === 1 ? 'has' : 'have'} no script` : '',
    counts.ok ? `${counts.ok} up to date` : '',
  ].filter(Boolean).join(', ')}.`

  const done = lines.length > 0 && !running
  const wasDone = React.useRef(false)
  useEffect(() => {
    if (done && !wasDone.current) announce(`Check finished. ${sentence}`)
    wasDone.current = done
  }, [done, sentence, announce])

  const runCheck = () => {
    const now = new Date()
    const ts = clock(now)
    const L: Line[] = [{ ts, msg: `Checking ${plural(tickedDocs.length, 'quiz document')} against the Quiz Formatter Repo…`, kind: 'info' }]
    for (const d of tickedDocs) {
      if (d.quizState === 'old') L.push({ ts, msg: `"${d.name}" has the old Quiz Formatter (Code.gs, no date stamp)`, kind: 'warning' })
      else if (d.quizState === 'ok') L.push({ ts, msg: `✓ "${d.name}" is up to date`, kind: 'success' })
      else L.push({ ts, msg: `"${d.name}" has no Quiz Formatter script`, kind: 'warning' })
    }
    const next = new Set([...checked, ...tickedDocs.map((d) => d.id)])
    const after = docs.filter((d) => next.has(d.id))
    const o = after.filter((d) => d.quizState === 'old').length
    const n = after.filter((d) => (d.quizState ?? 'none') === 'none').length
    L.push({ ts, msg: `${plural(tickedDocs.length, 'quiz document')} checked: ${o} with the old version, ${n} with no script. Update will be available when the new Quiz Formatter is ready.`, kind: 'success' })
    setChecked(next)
    setLines(L)
    setShown(1)
    setStarted(Date.now())
    setRunKey((k) => k + 1)
  }

  const summary: RunSummary | null = lines.length
    ? {
        headline: running ? 'Checking…' : counts.old + counts.none ? `${plural(counts.old + counts.none, 'quiz document')} will need the new Quiz Formatter` : 'Every checked quiz document is up to date',
        tone: counts.old + counts.none ? 'attention' : 'good',
        done,
        progress: Math.min(1, shown / lines.length),
        elapsed: `Elapsed: 0:${String(Math.round(((done ? lines.length : shown) * TICK_MS) / 1000)).padStart(2, '0')}`,
        wrong: [],
      }
    : null

  const pasteAdd = () => {
    const { ok, bad } = parsePasted(pasted)
    const msgs: string[] = []
    if (ok.length) msgs.push(`${plural(ok.length, 'address', 'addresses')} recognised. Test build: pasted addresses are not looked up.`)
    if (bad.length) msgs.push(`${bad.length === 1 ? 'This line is not a Google file address' : 'These lines are not Google file addresses'}: ${bad.map((b) => `“${b.length > 60 ? b.slice(0, 57) + '…' : b}”`).join(', ')}.`)
    setNote(msgs.join(' '))
    setPasted(bad.join('\n'))
  }

  return (
    <>
      <section className="max-w-2xl mx-auto pt-4 pb-4 px-6 space-y-3.5" aria-labelledby="qz-docs-heading">
        {!QUIZ_FORMATTER.ready && (
          <div className="flex items-start gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            <p>
              <b>Not ready for updates yet.</b> The Quiz Formatter script is being rewritten to fix quiz questions the way Canvas Quiz Creator does. Until then you can <b>check</b> which quiz documents have the old version, but not update them.
            </p>
          </div>
        )}

        {scriptsCard}

        <fieldset disabled={running} className="space-y-3.5 min-w-0">
          <div className="rounded-2xl border-2 p-4 border-gray-200 bg-white">
            <div className="flex items-center gap-2 mb-1">
              <FileText className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />
              <h3 className="font-black text-[15px]">Update GAS in Documents</h3>
            </div>
            <p className="text-[13px] text-gray-600 mb-2.5">Choose the quiz question documents (made from Template Quiz) whose Quiz Formatter script you want to check and update. They all go into the one list below, without duplicates.</p>
            <label className="text-[13px] font-bold block mb-1" htmlFor="qcycle">By design cycle</label>
            <div className="flex gap-2">
              <select id="qcycle" className="flex-1 min-w-0 border-2 border-gray-500 rounded-xl px-3 py-2.5 text-sm bg-white">
                <option>Spring 2027 (example projects)</option>
              </select>
              <button type="button" onClick={() => setNote(onAddDocs(DOCS.filter((d) => d.type === 'Quiz').map((d) => d.id)))} aria-describedby="qcycle" className={`flex-shrink-0 px-4 rounded-xl border-2 border-[#0033a0] text-[#0033a0] font-black text-sm hover:bg-blue-50 ${FOCUS_RING}`}>
                Add
              </button>
            </div>
            <button type="button" onClick={() => setNote('Test build: the quiz template is not added to the list yet.')} className={`inline-flex items-center gap-1 mt-2 text-[12.5px] font-bold text-blue-700 underline rounded ${FOCUS_RING}`}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add the quiz template
            </button>
            <div className="flex items-center gap-3 my-3 text-xs text-gray-600" aria-hidden="true"><span className="flex-1 border-t border-gray-200" />or<span className="flex-1 border-t border-gray-200" /></div>
            <button type="button" onClick={onOpenPicker} className={`w-full flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#0033a0] text-[#0033a0] hover:bg-blue-50 font-black text-sm px-4 py-2.5 ${FOCUS_RING}`}>
              <Folder className="w-4 h-4" aria-hidden="true" />
              Choose quiz documents from Drive
            </button>
            <div className="flex items-center gap-3 my-3 text-xs text-gray-600" aria-hidden="true"><span className="flex-1 border-t border-gray-200" />or paste document addresses<span className="flex-1 border-t border-gray-200" /></div>
            <div className="flex gap-2 items-stretch">
              <textarea rows={2} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Quiz document addresses, one per line" placeholder="One address per line: https://docs.google.com/document/d/…" className="flex-1 min-w-0 border-2 border-gray-500 rounded-xl px-3.5 py-2 text-sm resize-none focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200" />
              <ActionButton enabled={!!pasted.trim()} onClick={pasteAdd} variant="outline" why="paste an address first" className="flex-shrink-0 px-4">
                Add<span className="sr-only"> pasted addresses</span>
              </ActionButton>
            </div>
            <p role="status" className="text-xs text-[#0a2a6b] mt-2 empty:hidden">{note}</p>
          </div>

          <h3 id="qz-docs-heading" tabIndex={-1} className="text-[12px] text-gray-700 uppercase tracking-wide font-black px-1 pt-1 focus:outline-none">Quiz documents</h3>
          {docs.length > 0 && (
            <div className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[12.5px] ${checkedDocs.length ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-green-50 border-green-200 text-green-900'}`}>
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${checkedDocs.length ? 'bg-amber-500' : 'bg-green-600'}`} aria-hidden="true" />
              <span className="flex-1">{checkedDocs.length ? sentence : `${plural(docs.length, 'quiz document')} in the list. Tick the ones to check, then choose Check selected.`}</span>
            </div>
          )}
          {docs.length === 0 ? (
            <p className="text-[13px] text-gray-600 px-1">No quiz documents yet. Add some above.</p>
          ) : (
            <div className="rounded-xl border-2 border-gray-200 overflow-hidden bg-white">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-gray-50 border-b border-gray-200">
                <label className="flex items-center gap-2 text-[13px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ticked.size === docs.length}
                    ref={(el) => { if (el) el.indeterminate = ticked.size > 0 && ticked.size < docs.length }}
                    onChange={(e) => setTicked(e.target.checked ? new Set(docs.map((d) => d.id)) : new Set())}
                    className="w-4 h-4 accent-[#0033a0]"
                  />
                  Select all
                </label>
                <span className="ml-auto text-[11px] text-gray-600 tabular-nums">{ticked.size} of {docs.length} selected</span>
                <button type="button" onClick={() => { onClearDocs(); setChecked(new Set()); setTicked(new Set()); setLines([]); setShown(0) }} className={`text-[11px] font-bold text-gray-700 underline rounded ${FOCUS_RING}`}>
                  Clear list
                </button>
              </div>
              <ul aria-label="Quiz documents">
                {docs.map((d) => {
                  const st = state(d)
                  return (
                    <li key={d.id} className="flex items-start gap-2.5 border-t border-gray-100 first:border-t-0 px-3 py-2.5">
                      <input type="checkbox" checked={ticked.has(d.id)} onChange={() => setTicked((t) => { const n = new Set(t); if (n.has(d.id)) n.delete(d.id); else n.add(d.id); return n })} className="w-4 h-4 mt-0.5 accent-[#0033a0] flex-shrink-0" aria-label={d.name} />
                      <FileText className="w-4 h-4 mt-0.5 text-blue-600 flex-shrink-0" aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h4 className="text-[13.5px] font-black [overflow-wrap:anywhere]">{d.name}</h4>
                          <Pill className="bg-purple-100 text-purple-900">Quiz</Pill>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-gray-600 mt-0.5">
                          <AccountBadge who={d.account} />
                          <OpenLink url={d.url} label={d.name} />
                        </div>
                        {st !== 'wait' && <p className="text-xs text-gray-700 mt-0.5">{d.note}</p>}
                      </div>
                      <span className="flex-shrink-0">
                        <Pill className={STATUS[st][1]}>{STATUS[st][0]}</Pill>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </fieldset>

        {summary && <RunPanel key={runKey} title="Check" summary={summary} lines={lines.slice(0, shown)} onClear={() => { setLines([]); setShown(0) }} />}
      </section>

      {docs.length > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-gray-300 bg-white/95 backdrop-blur shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
          <div className="max-w-2xl mx-auto px-6 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2 text-[13px] cursor-pointer">
              <input type="checkbox" checked={practice} disabled={running} onChange={(e) => setPractice(e.target.checked)} className="w-4 h-4 accent-[#0033a0]" />
              <span><b>Practice run</b> <span className="text-gray-600">(changes nothing)</span></span>
            </label>
            <span className="text-xs text-gray-700 tabular-nums">{running ? 'Checking…' : busyElsewhere ? 'Blueprint Tools is busy…' : `${ticked.size} ticked`}</span>
            <div className="ml-auto flex gap-2">
              <ActionButton enabled={ticked.size > 0 && !running && !busyElsewhere} onClick={runCheck} variant="outline" why={busyElsewhere ? 'wait for Blueprint Tools to finish' : running ? 'wait for the current check to finish' : 'tick at least one document'} className="px-4 py-2">
                Check selected
              </ActionButton>
              <ActionButton enabled={false} onClick={() => undefined} variant="primary" why="the new Quiz Formatter is not in its repo yet" className="px-4 py-2">
                Update selected
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
