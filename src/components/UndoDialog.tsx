/**
 * "Undo from backup": puts a document's script back exactly as a backup saved it. Shows what
 * will change first, defaults to a practice run, and saves the current script before changing
 * anything, so an undo can itself be undone.
 */
import React, { useMemo, useState } from 'react'
import { RotateCcw, X, AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import { ActionButton, FOCUS_RING } from './ui'
import { backupName, describeUndoChange, undoChanges, type Backup, type ListDoc } from '../logic/run'

export interface UndoItem {
  doc: ListDoc
  backups: Backup[]
  /** When undoing a whole update, the backup that update made; otherwise the person chooses. */
  fixed?: string
}

export function UndoDialog({
  items,
  onCancel,
  onStart,
}: {
  items: UndoItem[]
  onCancel(): void
  onStart(choice: { docId: string; backupId: string }[], practice: boolean): void
}) {
  const [practice, setPractice] = useState(true)
  const [understood, setUnderstood] = useState(false)
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((it) => [it.doc.id, it.fixed ?? it.backups[0]?.id ?? ''])),
  )
  const plans = useMemo(
    () =>
      items.map((it) => {
        const b = it.backups.find((x) => x.id === chosen[it.doc.id])
        return { it, backup: b, changes: b && it.doc.files ? undoChanges(it.doc.files, b.files) : [] }
      }),
    [items, chosen],
  )
  const ready = plans.filter((p) => p.backup && p.changes.length).length
  const single = items.length === 1 && !items[0].fixed

  return (
    <Modal labelledBy="undo-title" onClose={onCancel}>
      <div className={`flex items-center gap-2 px-4 py-3 text-white ${practice ? 'bg-[#0033a0]' : 'bg-red-700'}`}>
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        <h2 id="undo-title" className="font-black text-[15px] [overflow-wrap:anywhere]">
          Undo from backup{single ? `: ${items[0].doc.name}` : ` (${items.length} documents)`}
        </h2>
        <button type="button" onClick={onCancel} aria-label="Close" className="ml-auto rounded p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 space-y-3 text-[13px]">
        <p className="text-gray-700">
          Puts each script back exactly as the backup saved it. The current script is saved to the script backups folder first, so this can be undone too. Document text is never changed.
        </p>
        <ul className="rounded-xl border-2 border-gray-200 overflow-hidden">
          {plans.map(({ it, backup, changes }) => (
            <li key={it.doc.id} className="px-3 py-2.5 border-t border-gray-100 first:border-t-0">
              <p className="font-black [overflow-wrap:anywhere]">{it.doc.name}</p>
              {it.backups.length === 0 ? (
                <p className="text-xs text-gray-700 mt-0.5">No backups of this document yet. A backup is saved every time the app updates it.</p>
              ) : it.fixed ? (
                <p className="text-xs text-gray-700 mt-0.5">From: {backup ? backupName(it.doc.name, backup.when) : 'backup not found'}</p>
              ) : (
                <fieldset className="mt-1.5">
                  <legend className="text-xs font-bold text-gray-800 mb-1">Choose a backup (newest first)</legend>
                  <div className="space-y-1">
                    {it.backups.map((b) => (
                      <label key={b.id} className="flex items-start gap-2 text-xs cursor-pointer">
                        <input type="radio" name={`undo-${it.doc.id}`} checked={chosen[it.doc.id] === b.id} onChange={() => setChosen({ ...chosen, [it.doc.id]: b.id })} className="w-4 h-4 mt-px accent-[#0033a0]" />
                        <span className="[overflow-wrap:anywhere]">
                          {backupName(it.doc.name, b.when)}
                          <span className="text-gray-600"> · saved before {b.reason === 'undo' ? 'an undo' : 'an update'}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {backup && (
                <div className="text-xs text-gray-700 mt-1.5">
                  {changes.length ? (
                    <>
                      <p className="font-bold">What changes:</p>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {changes.map((c) => (
                          <li key={c.f}>{describeUndoChange(c)}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>Nothing to undo: the script already matches this backup.</p>
                  )}
                </div>
              )}
              {backup && changes.some((c) => c.f === 'appsscript.json') && (
                <p className="mt-1.5 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[12px] text-amber-900">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                  Permissions go back too. If the backup had fewer permissions, the tools that needed the newer ones stop working until the document is updated again.
                </p>
              )}
            </li>
          ))}
        </ul>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={practice} onChange={(e) => setPractice(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[#0033a0]" />
          <span>
            <b>Practice run</b>{' '}
            <span className="text-gray-600">{practice ? '(on): nothing will change. Untick to undo for real.' : '(off): the scripts will really be put back.'}</span>
          </span>
        </label>
        {!practice && (
          <label className="flex items-start gap-2 cursor-pointer rounded-lg bg-red-50 border border-red-200 p-2 text-red-900">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="w-4 h-4 mt-0.5 accent-red-700" />
            <span>I understand this replaces the current scripts with the backups. (Test build: only the example data changes.)</span>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-gray-200 bg-gray-50">
        <button type="button" onClick={onCancel} className={`ml-auto text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-3 py-2 bg-white hover:bg-gray-50 ${FOCUS_RING}`}>
          Cancel
        </button>
        <ActionButton
          enabled={ready > 0 && (practice || understood)}
          onClick={() => onStart(plans.filter((p) => p.backup && p.changes.length).map((p) => ({ docId: p.it.doc.id, backupId: p.backup!.id })), practice)}
          variant={practice ? 'primary' : 'danger'}
          why={!ready ? 'nothing to undo' : 'tick “I understand” first'}
          className="px-4 py-2"
        >
          {practice ? 'Start practice run' : 'Undo for real'} ({ready} document{ready === 1 ? '' : 's'})
        </ActionButton>
      </div>
    </Modal>
  )
}
