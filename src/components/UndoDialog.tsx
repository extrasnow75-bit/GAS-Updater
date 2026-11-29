/**
 * "Undo from backup": puts a document's script back exactly as a backup in the script backups
 * folder saved it. A practice run (the default) lists every file that would change; a real undo
 * saves the current script first, so it can itself be undone.
 */
import React, { useEffect, useState } from 'react'
import { RotateCcw, X, Loader2 } from 'lucide-react'
import { Modal } from './Modal'
import { ActionButton, FOCUS_RING, OpenLink } from './ui'
import { cleanErrorMessage } from './ErrorText'
import type { BackupInfo } from '../logic/apiTypes'
import type { Doc } from '../logic/run'

export interface UndoItem {
  doc: Doc
  /** When undoing a whole update: the backup that update made. Otherwise the person chooses. */
  fixed?: BackupInfo
}

const when = (iso: string) => (iso ? new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '')

export function UndoDialog({
  items,
  startPractice = true,
  onCancel,
  onStart,
  fallbackFocus,
}: {
  fallbackFocus?: () => HTMLElement | null
  items: UndoItem[]
  startPractice?: boolean
  onCancel(): void
  onStart(choice: { doc: Doc; backup: BackupInfo }[], practice: boolean): void
}) {
  const [practice, setPractice] = useState(startPractice)
  const [understood, setUnderstood] = useState(false)
  const [lists, setLists] = useState<Record<string, BackupInfo[] | 'loading' | string>>({})
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(items.filter((i) => i.fixed).map((i) => [i.doc.id, i.fixed!.id])))

  useEffect(() => {
    for (const it of items) {
      if (it.fixed) continue
      setLists((l) => ({ ...l, [it.doc.id]: 'loading' }))
      window.api.run
        .listBackups(it.doc.id)
        .then((b) => {
          setLists((l) => ({ ...l, [it.doc.id]: b }))
          if (b[0]) setChosen((c) => ({ ...c, [it.doc.id]: c[it.doc.id] ?? b[0].id }))
        })
        .catch((e) => setLists((l) => ({ ...l, [it.doc.id]: cleanErrorMessage(String(e?.message ?? e)) })))
    }
    // Load once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const picks = items
    .map((it) => {
      const list = lists[it.doc.id]
      const backup = it.fixed ?? (Array.isArray(list) ? list.find((b) => b.id === chosen[it.doc.id]) : undefined)
      return backup ? { doc: it.doc, backup } : null
    })
    .filter((x): x is { doc: Doc; backup: BackupInfo } => !!x)
  const single = items.length === 1 && !items[0].fixed

  return (
    <Modal labelledBy="undo-title" onClose={onCancel} fallbackFocus={fallbackFocus}>
      <div className={`flex items-center gap-2 px-4 py-3 text-white ${practice ? 'bg-[#0033a0]' : 'bg-red-700'}`}>
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        <h2 id="undo-title" className="font-black text-[15px] [overflow-wrap:anywhere]">
          {practice ? 'Practice undo from backup' : 'Undo from backup for real'}{single ? `: ${items[0].doc.name}` : ` (${items.length} documents)`}
        </h2>
        <button type="button" onClick={onCancel} aria-label="Close" className="ml-auto rounded p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 space-y-3 text-[13px]">
        <p className="text-gray-700">
          Puts each script back exactly as the backup saved it. The current script is saved to the script backups folder first, so this can be undone too. Document text is never changed. A practice run lists every file that would change.
        </p>
        <ul className="rounded-xl border-2 border-gray-200 overflow-hidden">
          {items.map((it) => {
            const list = lists[it.doc.id]
            return (
              <li key={it.doc.id} className="px-3 py-2.5 border-t border-gray-100 first:border-t-0">
                <p className="font-black [overflow-wrap:anywhere]">{it.doc.name}</p>
                {it.fixed ? (
                  <p className="text-xs text-gray-700 mt-0.5">
                    From: {it.fixed.name} <OpenLink url={it.fixed.url} label={it.fixed.name} className="text-xs">Open</OpenLink>
                  </p>
                ) : list === 'loading' || list === undefined ? (
                  <p className="text-xs text-gray-700 mt-0.5 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Looking for backups…</p>
                ) : typeof list === 'string' ? (
                  <p role="alert" className="text-xs text-red-800 mt-0.5">{list}</p>
                ) : list.length === 0 ? (
                  <p className="text-xs text-gray-700 mt-0.5">No backups of this document in the script backups folder yet. A backup is saved every time the app updates it.</p>
                ) : (
                  <fieldset className="mt-1.5">
                    <legend className="text-xs font-bold text-gray-800 mb-1">Choose a backup (newest first)</legend>
                    <div className="space-y-1">
                      {list.map((b) => (
                        <label key={b.id} className="flex items-start gap-2 text-xs cursor-pointer">
                          <input type="radio" name={`undo-${it.doc.id}`} checked={chosen[it.doc.id] === b.id} onChange={() => setChosen({ ...chosen, [it.doc.id]: b.id })} className="w-4 h-4 mt-px accent-[#0033a0]" />
                          <span className="[overflow-wrap:anywhere]">
                            {b.name}
                            <span className="text-gray-600"> · {when(b.when)} · saved before {b.reason === 'undo' ? 'an undo' : 'an update'}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </li>
            )
          })}
        </ul>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={practice} onChange={(e) => setPractice(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[#0033a0]" />
          <span>
            <b>Practice run</b> <span className="text-gray-600">{practice ? '(on): nothing will change. Untick to undo for real.' : '(off): the scripts will really be put back.'}</span>
          </span>
        </label>
        {!practice && (
          <label className="flex items-start gap-2 cursor-pointer rounded-lg bg-red-50 border border-red-200 p-2 text-red-900">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="w-4 h-4 mt-0.5 accent-red-700" />
            <span>I understand this replaces the current scripts with the backups.</span>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-gray-200 bg-gray-50">
        <button type="button" onClick={onCancel} className={`ml-auto text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-3 py-2 bg-white hover:bg-gray-50 ${FOCUS_RING}`}>
          Cancel
        </button>
        <ActionButton enabled={picks.length > 0 && (practice || understood)} onClick={() => onStart(picks, practice)} variant={practice ? 'primary' : 'danger'} why={!picks.length ? 'choose a backup first' : 'tick “I understand” first'} className="px-4 py-2">
          {practice ? 'Start practice run' : 'Undo for real'} ({picks.length} document{picks.length === 1 ? '' : 's'})
        </ActionButton>
      </div>
    </Modal>
  )
}
