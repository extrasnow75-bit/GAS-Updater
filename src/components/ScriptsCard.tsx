/**
 * "Scripts and template", at the top of each tab: the repos that tab's scripts come from and
 * the template its documents are made from. Folded away once everything is set.
 */
import React from 'react'
import { GitBranch, ChevronDown, CheckCircle2, AlertTriangle, FileText } from 'lucide-react'
import { FOCUS_RING, OpenLink } from './ui'

export interface RepoRow {
  name: string
  repo: string
  url: string
  detail: string
  badge: [string, string]
}

export function ScriptsCard({
  summary,
  repos,
  note,
  templateLabel,
  template,
  onChooseTemplate,
  attention,
}: {
  summary: string
  repos: RepoRow[]
  note?: string
  templateLabel: string
  template: string
  onChooseTemplate(): void
  /** Draw the card amber (something needs a look) rather than green. */
  attention?: boolean
}) {
  const ok = !!template && !attention
  return (
    <>
    <h3 className="sr-only">Scripts and template</h3>
    <details open={!template} className={`group rounded-2xl border-2 bg-white ${ok ? 'border-green-200 shadow-[0_0_0_3px_rgba(240,253,244,1)]' : 'border-amber-300'}`}>
      <summary className={`list-none cursor-pointer p-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl ${FOCUS_RING}`}>
        <GitBranch className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />
        <span className="font-black text-[15px]">Scripts and template</span>
        <span className="text-xs text-gray-700">{summary}</span>
        <span className="ml-auto flex items-center gap-1.5">
          {ok ? <CheckCircle2 className="w-4 h-4 text-green-600" aria-label="Set" /> : <AlertTriangle className="w-4 h-4 text-amber-600" aria-label="Needs attention" />}
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <div className="px-4 pb-4 space-y-2.5 text-[13px]">
        <ul className="rounded-xl border-2 border-gray-200 overflow-hidden">
          {repos.map((r) => (
            <li key={r.name} className="flex items-center gap-2.5 px-3 py-2 border-t border-gray-100 first:border-t-0">
              <span className="flex-1 min-w-0">
                <b className="block">{r.name}</b>
                <small className="text-xs text-gray-600 [overflow-wrap:anywhere]">
                  {r.repo} · {r.detail}
                </small>{' '}
                <OpenLink url={r.url} label={r.name} className="text-xs">
                  View on GitHub
                </OpenLink>
              </span>
              <span className={`text-[11px] font-black rounded-full px-2 py-0.5 whitespace-nowrap ${r.badge[1]}`}>{r.badge[0]}</span>
            </li>
          ))}
        </ul>
        {note && <p className="text-gray-700">{note}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />
          <b>{templateLabel}:</b>
          {template ? <span className="text-green-700 font-black [overflow-wrap:anywhere]">{template}</span> : <span className="text-amber-800 font-bold">Not chosen yet</span>}
          <button type="button" onClick={onChooseTemplate} className={`text-blue-700 underline font-bold rounded ${FOCUS_RING}`}>
            {template ? 'Change' : 'Choose from Drive'}
            <span className="sr-only"> {templateLabel}</span>
          </button>
        </div>
      </div>
    </details>
    </>
  )
}
