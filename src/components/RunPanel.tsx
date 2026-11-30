/**
 * Summary card and timeline, copied from the Rubric Creator app's Analyze & Deploy screen:
 * what happened, a progress bar, "What went wrong" grouped by cause, then the dark timeline
 * with Copy Logs and Clear. App gives this a new `key` for every run, so nothing carries over.
 */
import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, XCircle, FileSpreadsheet, Loader2, AlertTriangle } from 'lucide-react'
import { EXPORT_HEADERS, type Line } from '../logic/run'
import { FOCUS_RING, OpenLink } from './ui'
import { splitDetails } from './ErrorText'

export interface RunSummary {
  headline: string
  tone: 'good' | 'attention'
  bad?: string
  done: boolean
  progress: number
  elapsed: string
  wrong: { cause: string; fix: string; docs: string[] }[]
  exportRows?: string[][]
  practice?: boolean
  /** After a practice run: offers the real update as the main next step. */
  onUpdateForReal?: () => void
  /** After a real update: puts every updated document back from the backup this update made. */
  onUndo?: () => void
  /** Practice undo: offers the real undo as the main next step. */
  onUndoForReal?: () => void
  /** Adds a tab with the rows to the update history sheet; returns the sheet's address. */
  onExport?: (rows: string[][]) => Promise<string>
  historyUrl?: string
}

const COLOUR = { success: 'text-green-400', error: 'text-red-400', warning: 'text-amber-400', info: 'text-gray-300' }

export function RunPanel({ title, summary, lines, onClear, idPrefix = 'run' }: { title: string; summary: RunSummary; lines: Line[]; onClear(): void; idPrefix?: string }) {
  const titleId = `${idPrefix}-run-title`
  const [note, setNote] = useState('')
  const [exported, setExported] = useState('')
  const [exporting, setExporting] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Keep the newest line in view inside the timeline box only (never scroll the whole page).
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines.length])

  const copy = async (text: string, what: string) => {
    try {
      await window.api.app.copyText(text)
      setNote(`${what} copied. Paste into any Google Sheet or Doc.`)
    } catch {
      setNote(`${what} could not be copied. Try again.`)
    }
  }
  const rows = summary.exportRows ?? []
  const tsv = [EXPORT_HEADERS, ...rows].map((r) => r.join('\t')).join('\n')
  const exportBtn = (
    <button
      type="button"
      onClick={async () => {
        if (!summary.onExport || exporting) return
        setExporting(true)
        setNote('Exporting…')
        try {
          const url = await summary.onExport(rows)
          setExported(url)
          setNote('Exported: a new tab was added to the update history sheet.')
        } catch (e) {
          setNote(`Not exported. ${String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']*':\s*(Error:\s*)?/, '')}`)
        } finally {
          setExporting(false)
        }
      }}
      aria-disabled={!summary.onExport || exporting}
      className={`flex-1 min-w-[10rem] inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-black text-sm ${summary.practice ? 'border-2 border-[#0033a0] text-[#0033a0] hover:bg-blue-50' : 'bg-[#0033a0] text-white hover:bg-[#002d8f]'} ${FOCUS_RING}`}
    >
      <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
      Export to Google Sheet
    </button>
  )

  return (
    <section className="space-y-4" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1} className="sr-only">{title} results</h2>
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            {!summary.done ? (
              <Loader2 className="w-6 h-6 text-[#0033a0] animate-spin" aria-hidden="true" />
            ) : summary.tone === 'good' ? (
              <CheckCircle2 className="w-6 h-6 text-green-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-amber-600" aria-hidden="true" />
            )}
            <span className="font-black text-gray-900">{summary.headline}</span>
          </div>
          {summary.bad && (
            <div className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-600" aria-hidden="true" />
              <span className="font-bold text-red-700">{summary.bad}</span>
            </div>
          )}
        </div>
        <div className="mt-4 h-2 bg-gray-100 rounded-full overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(summary.progress * 100)} aria-valuetext={`${Math.round(summary.progress * 100)} percent${summary.done ? ', finished' : ''}`} aria-label={`${title} progress`}>
          <div className="h-full rounded-full transition-all bg-[#0033a0]" style={{ width: `${summary.progress * 100}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-600">
          <span>{summary.elapsed}</span>
          {summary.done && summary.exportRows && !summary.practice && summary.historyUrl && <OpenLink url={summary.historyUrl} className="ml-auto text-sm">Open the update history</OpenLink>}
        </div>

        {summary.done && summary.wrong.length > 0 && (
          <div className="mt-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-4 space-y-3">
            <h3 className="font-black text-sm text-amber-900 uppercase tracking-wide">What went wrong</h3>
            {summary.wrong.map((w) => (
              <div key={w.cause} className="space-y-1">
                <p className="text-sm font-bold text-gray-900">{w.cause}</p>
                <p className="text-sm text-gray-700">{w.fix}</p>
                {w.docs.length > 0 && <p className="text-xs text-gray-600">{w.docs.join(', ')}</p>}
              </div>
            ))}
          </div>
        )}

        {summary.done && summary.exportRows && (
          <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap gap-2">
            {summary.onUndoForReal && (
              <button type="button" onClick={summary.onUndoForReal} className={`w-full py-2.5 rounded-xl bg-[#0033a0] text-white font-black text-sm hover:bg-[#002d8f] ${FOCUS_RING}`}>
                Undo for real…
              </button>
            )}
            {summary.practice && summary.onUpdateForReal && (
              <button type="button" onClick={summary.onUpdateForReal} className={`w-full py-2.5 rounded-xl bg-[#0033a0] text-white font-black text-sm hover:bg-[#002d8f] ${FOCUS_RING}`}>
                Update for real…
              </button>
            )}
            <button type="button" onClick={() => void copy(tsv, 'Results')} className={`flex-1 min-w-[10rem] inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-[#0033a0] text-[#0033a0] font-black text-sm hover:bg-blue-50 ${FOCUS_RING}`}>
              Copy results
            </button>
            {exportBtn}
            {summary.onUndo && (
              <button type="button" onClick={summary.onUndo} className={`w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border-2 border-gray-500 text-gray-800 font-black text-sm hover:bg-gray-50 ${FOCUS_RING}`}>
                Undo from backup
                <span className="font-normal text-gray-600">(puts every updated document back as it was)</span>
              </button>
            )}
            <p className="w-full text-xs text-gray-600">
              {summary.practice
                ? 'This was a practice run: nothing was changed. You can still copy or export what would have happened.'
                : 'Export adds a tab to your update history sheet. Copy results pastes as a table into any Sheet or Doc.'}
            </p>
          </div>
        )}
        <p role="status" className="text-xs text-[#0a2a6b] mt-2 empty:hidden">{note}</p>
        {exported && <OpenLink url={exported} className="text-xs">Open the update history sheet</OpenLink>}
      </div>

      <div className="rounded-2xl overflow-hidden border border-gray-700 shadow-lg">
        <div className="bg-[#1a1a2e] px-4 py-2 flex items-center justify-between">
          <h3 className="text-xs font-black text-gray-300 uppercase tracking-widest">{title} Timeline</h3>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => void copy(lines.map((l) => (l.ts ? `[${l.ts}] ` : '    ') + l.msg).join('\n'), 'Logs')} className="text-xs font-bold text-gray-300 hover:text-white rounded px-2 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
              Copy logs
            </button>
            <button
              type="button"
              aria-disabled={!summary.done}
              title={!summary.done ? 'Available when the run has finished' : undefined}
              onClick={() => summary.done && onClear()}
              className={`text-xs font-bold rounded px-2 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${summary.done ? 'text-gray-300 hover:text-white' : 'text-gray-500 cursor-not-allowed'}`}
            >
              Clear
            </button>
          </div>
        </div>
        <div ref={box} className="bg-[#0d0d1a] p-4 h-72 overflow-y-auto text-[13px] leading-relaxed space-y-1.5 select-text" tabIndex={0} role="log" aria-label={`${title} timeline`}>
          {lines.map((l, i) => (
            <div key={i} className="flex gap-2">
              <span className={`flex-shrink-0 ${l.ts ? 'text-gray-400' : 'invisible'}`} aria-hidden={!l.ts}>[{l.ts || '0:00:00 AM'}]</span>
              <span className={`${COLOUR[l.kind]} whitespace-pre-wrap ${l.ts ? '' : 'pl-4'}`}>{splitDetails(l.msg).plain}</span>
            </div>
          ))}
        </div>
      </div>

    </section>
  )
}
