/**
 * Choose from Drive: the app's own Drive browser (Google's Picker cannot run inside a desktop
 * app). Browses the account in use: My Drive, shared drives and "Shared with me". Tick boxes for
 * files of any type and for whole folders, an Open link on every file, long names that wrap.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Folder, FileText, FileSpreadsheet, Presentation, ListChecks, ChevronRight, Search, X, Loader2, File } from 'lucide-react'
import { Modal } from './Modal'
import { ActionButton, FOCUS_RING, OpenLink, Pill, Segmented } from './ui'
import { cleanErrorMessage, ErrorText } from './ErrorText'
import type { DriveItem, DriveKind } from '../logic/apiTypes'

export interface PickerRequest {
  /** 'documents': many files and folders, for a tab's list. 'single': one item of one kind, for setup. */
  mode: 'documents' | 'single'
  kind?: DriveKind
  title?: string
  forType?: 'Blueprint' | 'Quiz'
}

const KIND_LABEL: Record<DriveKind, string> = { folder: 'Folder', doc: 'Google Doc', sheet: 'Google Sheet', slides: 'Google Slides', form: 'Google Form', other: 'Other file' }
const KIND_PLURAL: Record<DriveKind, string> = { folder: 'folders', doc: 'Google Docs', sheet: 'Google Sheets', slides: 'Google Slides files', form: 'Google Forms', other: 'files' }

function KindIcon({ kind }: { kind: DriveKind }) {
  const cls = 'w-4 h-4 mt-px flex-shrink-0'
  if (kind === 'folder') return <Folder className={`${cls} text-gray-600`} aria-hidden="true" />
  if (kind === 'sheet') return <FileSpreadsheet className={`${cls} text-green-700`} aria-hidden="true" />
  if (kind === 'slides') return <Presentation className={`${cls} text-amber-600`} aria-hidden="true" />
  if (kind === 'form') return <ListChecks className={`${cls} text-purple-700`} aria-hidden="true" />
  if (kind === 'doc') return <FileText className={`${cls} text-blue-600`} aria-hidden="true" />
  return <File className={`${cls} text-gray-500`} aria-hidden="true" />
}

export const docTypeOf = (name: string): 'Quiz' | 'Blueprint' | null => (/quiz/i.test(name) ? 'Quiz' : /blueprint/i.test(name) ? 'Blueprint' : null)

type Where = 'mine' | 'drives' | 'with'
interface Crumb {
  id: string | null
  name: string
}
const ROOTS: Record<Where, Crumb> = { mine: { id: 'root', name: 'My Drive' }, drives: { id: null, name: 'Shared drives' }, with: { id: null, name: 'Shared with me' } }
const MAX_FOUND = 400

export function DrivePicker({
  request,
  account,
  onClose,
  onAdd,
  onPickOne,
  fallbackFocus,
}: {
  request: PickerRequest
  account: string
  onClose(): void
  onAdd(items: DriveItem[]): void
  onPickOne(item: DriveItem): void
  fallbackFocus?: () => HTMLElement | null
}) {
  const single = request.mode === 'single'
  const [where, setWhere] = useState<Where>('mine')
  const [path, setPath] = useState<Crumb[]>([ROOTS.mine])
  const [items, setItems] = useState<DriveItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [ticked, setTicked] = useState<Map<string, DriveItem>>(new Map())
  const [one, setOne] = useState<DriveItem | null>(null)
  const [deep, setDeep] = useState(true)
  const [step, setStep] = useState<1 | 2>(1)
  const [found, setFound] = useState<{ folder: DriveItem; files: DriveItem[] }[]>([])
  const [step2, setStep2] = useState<Set<string>>(new Set())
  const [scanning, setScanning] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const step2Ref = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const here = path[path.length - 1]

  // Search runs when typing pauses, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query), 350)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    const kind = where === 'drives' && here.id === null ? 'drives' : where === 'with' && here.id === null ? 'shared-with-me' : 'folder'
    window.api.drive
      .list(account, kind, here.id, search)
      .then((r) => live && setItems(r))
      .catch((e) => live && setError(cleanErrorMessage(String(e?.message ?? e))))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [account, where, here.id, search])

  useEffect(() => {
    if (!moved.current) return
    if (step === 2) step2Ref.current?.focus()
    else listRef.current?.focus()
  }, [path, step])

  const go = (p: Crumb[]) => {
    moved.current = true
    setPath(p)
    setQuery('')
    setSearch('')
  }
  const changeWhere = (w: Where) => {
    setWhere(w)
    go([ROOTS[w]])
  }

  const tickedList = [...ticked.values()]
  const nFolders = tickedList.filter((i) => i.kind === 'folder').length
  const nFiles = tickedList.length - nFolders
  const nonDocs = tickedList.filter((i) => i.kind !== 'folder' && i.kind !== 'doc').length
  const toggle = (it: DriveItem) => {
    const next = new Map(ticked)
    if (next.has(it.id)) next.delete(it.id)
    else next.set(it.id, it)
    setTicked(next)
  }

  /** Lists what is inside the ticked folders (and their subfolders, if wanted). */
  const goStep2 = async () => {
    setScanning(true)
    setError('')
    const groups: { folder: DriveItem; files: DriveItem[] }[] = []
    let count = 0
    try {
      for (const folder of tickedList.filter((i) => i.kind === 'folder')) {
        const files: DriveItem[] = []
        const queue: { id: string; depth: number }[] = [{ id: folder.id, depth: 0 }]
        while (queue.length && count < MAX_FOUND) {
          const { id, depth } = queue.shift()!
          for (const it of await window.api.drive.list(account, 'folder', id, '')) {
            if (it.kind === 'folder') {
              if (deep && depth < 4) queue.push({ id: it.id, depth: depth + 1 })
            } else if (count < MAX_FOUND) {
              files.push(it)
              count++
            }
          }
        }
        groups.push({ folder, files })
      }
    } catch (e) {
      setError(cleanErrorMessage(String((e as Error)?.message ?? e)))
    }
    setScanning(false)
    const want = request.forType ?? 'Blueprint'
    setFound(groups)
    setStep2(new Set(groups.flatMap((g) => g.files.filter((x) => x.kind === 'doc' && docTypeOf(x.name) === want).map((x) => x.id))))
    moved.current = true
    setStep(2)
  }

  const finalFiles = useMemo(() => {
    const m = new Map<string, DriveItem>()
    for (const f of tickedList) if (f.kind !== 'folder') m.set(f.id, f)
    for (const g of found) for (const f of g.files) if (step2.has(f.id)) m.set(f.id, f)
    return [...m.values()]
  }, [tickedList, found, step2])

  const selectable = (it: DriveItem) => !single || it.kind === request.kind
  const countText = single
    ? one
      ? `Selected: ${one.name}`
      : `Choose one ${request.kind === 'folder' ? 'folder' : KIND_LABEL[request.kind ?? 'doc']}`
    : `${ticked.size} selected (${nFolders} folder${nFolders === 1 ? '' : 's'}, ${nFiles} file${nFiles === 1 ? '' : 's'})`
  const canEnter = (it: DriveItem) => it.kind === 'folder'

  return (
    <Modal labelledBy="picker-title" onClose={onClose} initialFocus="input[aria-label='Search this folder']" fallbackFocus={fallbackFocus}>
      <div className="flex items-center gap-2 px-4 py-3 bg-[#0033a0] text-white">
        <Folder className="w-4 h-4" aria-hidden="true" />
        <h2 id="picker-title" className="font-black text-[15px]">{request.title ?? 'Choose from Drive'}</h2>
        <span className="ml-auto text-xs font-bold [overflow-wrap:anywhere]">
          <span className="sr-only">Browsing as </span>
          {account}
        </span>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p role="status" className="sr-only">{step === 1 ? (loading ? 'Loading…' : countText) : `${finalFiles.length} files ticked`}</p>

      {step === 1 ? (
        <>
          <div className="p-3 space-y-2.5">
            {single && <p className="text-[12.5px] text-gray-700">Only {KIND_PLURAL[request.kind ?? 'doc']} can be chosen here. Use “Look inside” to open a folder.</p>}
            <div className="flex flex-wrap gap-2 items-center">
              <Segmented<Where>
                name="drive-where"
                label="Where to look"
                value={where}
                onChange={changeWhere}
                options={[
                  { value: 'mine', label: 'My Drive' },
                  { value: 'drives', label: 'Shared drives' },
                  { value: 'with', label: 'Shared with me' },
                ]}
              />
              <div className="relative flex-1 min-w-[10rem]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" aria-hidden="true" />
                <input aria-label="Search this folder" placeholder="Search this folder" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full border-2 border-gray-500 rounded-lg pl-8 pr-2.5 py-1.5 text-[13px] focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200" />
              </div>
            </div>
            <nav aria-label="Folder path">
              <ol className="text-xs text-gray-700 flex flex-wrap items-center gap-1">
                {path.map((p, i) => (
                  <li key={`${p.id}-${i}`} className="flex items-center gap-1">
                    {i < path.length - 1 ? (
                      <>
                        <button type="button" className={`text-blue-700 underline rounded ${FOCUS_RING}`} onClick={() => go(path.slice(0, i + 1))}>
                          {p.name}
                        </button>
                        <ChevronRight className="w-3 h-3" aria-hidden="true" />
                      </>
                    ) : (
                      <b aria-current="page">{p.name}</b>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
            <div ref={listRef} tabIndex={-1} aria-label={`Contents of ${here.name}`} role="group" aria-busy={loading} className="rounded-xl border-2 border-gray-200 overflow-hidden text-[13px] max-h-[340px] min-h-[120px] overflow-y-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0033a0]">
              {loading && (
                <p className="px-3 py-3 text-gray-700 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading…
                </p>
              )}
              {!loading && error && <p className="px-3 py-3 text-red-800"><ErrorText message={error} /></p>}
              {!loading && !error && items.length === 0 && <p className="px-3 py-3 text-gray-600">{search ? 'Nothing here matches your search.' : 'This folder is empty.'}</p>}
              {!loading &&
                !error &&
                items.map((it) => {
                  const canPick = selectable(it) && !(where === 'drives' && here.id === null)
                  return (
                    <div key={it.id} className={`flex items-start gap-2.5 px-3 py-2 border-t border-gray-100 first:border-t-0 ${canPick ? 'hover:bg-blue-50' : ''}`}>
                      <label className={`flex items-start gap-2.5 flex-1 min-w-0 ${canPick ? 'cursor-pointer' : 'cursor-default'}`}>
                        {single ? (
                          <input type="radio" name="pick-one" disabled={!canPick} checked={one?.id === it.id} onChange={() => setOne(it)} className="flex-shrink-0 w-4 h-4 mt-[2px] accent-[#0033a0]" />
                        ) : (
                          <input type="checkbox" disabled={!canPick} checked={ticked.has(it.id)} onChange={() => toggle(it)} className="flex-shrink-0 w-4 h-4 mt-[2px] accent-[#0033a0]" />
                        )}
                        <KindIcon kind={it.kind} />
                        <span className={`flex-1 min-w-0 [overflow-wrap:anywhere] ${it.kind === 'folder' ? 'font-bold' : ''} ${canPick ? '' : 'text-gray-600'}`}>
                          {it.name}
                          <span className="block text-[11px] font-normal text-gray-600">{where === 'drives' && here.id === null ? 'Shared drive' : KIND_LABEL[it.kind]}</span>
                        </span>
                      </label>
                      {canEnter(it) ? (
                        <button type="button" onClick={() => go([...path, { id: it.id, name: it.name }])} className={`flex-shrink-0 mt-0.5 text-[11px] font-black text-blue-700 underline flex items-center rounded ${FOCUS_RING}`}>
                          Look inside<span className="sr-only"> {it.name}</span>
                          <ChevronRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      ) : (
                        <OpenLink url={it.url} label={it.name} className="flex-shrink-0 mt-0.5 text-[11px]" />
                      )}
                    </div>
                  )
                })}
            </div>
            {!single && (
              <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} className="w-4 h-4 accent-[#0033a0]" />
                <b>Include subfolders</b> <span className="text-gray-600">of ticked folders</span>
              </label>
            )}
            {!single && nonDocs > 0 && <p className="text-xs text-gray-700">Sheets, Slides and Forms can have a script too. They are checked like documents; files with no script show “Script not found”.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-gray-200 bg-gray-50">
            <span className="text-xs text-gray-700 tabular-nums [overflow-wrap:anywhere] min-w-0 flex-1">{countText}</span>
            <button type="button" onClick={onClose} className={`text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-3 py-2 bg-white hover:bg-gray-50 ${FOCUS_RING}`}>
              Cancel
            </button>
            {single ? (
              <ActionButton enabled={!!one} onClick={() => one && onPickOne(one)} variant="primary" why="choose one first" className="px-4 py-2">
                Use this
              </ActionButton>
            ) : nFolders > 0 ? (
              <ActionButton enabled={!scanning} onClick={() => void goStep2()} variant="primary" why="looking inside the folders" className="px-4 py-2">
                {scanning ? 'Looking inside…' : 'Next: check folders'}
              </ActionButton>
            ) : (
              <ActionButton enabled={!!ticked.size} onClick={() => onAdd(finalFiles)} variant="primary" why="tick at least one file" className="px-4 py-2">
                Add {finalFiles.length || ''} to the list
              </ActionButton>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="px-4 pt-3">
            <h3 ref={step2Ref} tabIndex={-1} className="font-black text-[15px] focus:outline-none">What's inside the folders</h3>
            <p className="text-[13px] text-gray-600 mt-1">
              {(request.forType ?? 'Blueprint') === 'Quiz'
                ? 'Ticked: Google Docs whose names look like a quiz. Untick anything you don’t want.'
                : 'Ticked: Google Docs whose names look like a blueprint. Quizzes are listed but not ticked: they go on the Quiz Formatter tab.'}
            </p>
            {error && <p className="text-[12.5px] text-red-800 mt-1"><ErrorText message={error} /></p>}
          </div>
          <div className="p-3">
            <div className="rounded-xl border-2 border-gray-200 overflow-hidden text-[13px] max-h-[380px] overflow-y-auto">
              {found.map(({ folder, files }) => (
                <div key={folder.id} role="group" aria-labelledby={`grp-${folder.id}`}>
                  <h4 id={`grp-${folder.id}`} className="sticky top-0 bg-[#dbe7fb] text-[#0a2a6b] text-[12px] font-black uppercase tracking-wider px-3 py-1.5 [overflow-wrap:anywhere]">
                    {folder.name} <span className="ml-2 font-normal normal-case tracking-normal">{files.length} file{files.length === 1 ? '' : 's'} found</span>
                  </h4>
                  {files.map((it) => {
                    const t = it.kind === 'doc' ? docTypeOf(it.name) : null
                    return (
                      <div key={it.id} className="flex items-start gap-2.5 px-3 py-2 border-t border-gray-100">
                        <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={step2.has(it.id)}
                            onChange={() => {
                              const n = new Set(step2)
                              if (n.has(it.id)) n.delete(it.id)
                              else n.add(it.id)
                              setStep2(n)
                            }}
                            className="flex-shrink-0 w-4 h-4 mt-[2px] accent-[#0033a0]"
                          />
                          <KindIcon kind={it.kind} />
                          <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
                            {it.name}
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              {t ? <Pill className={t === 'Quiz' ? 'bg-purple-100 text-purple-900' : 'bg-gray-100 text-gray-800'}>{t}</Pill> : <span className="text-[11px] text-gray-600">{KIND_LABEL[it.kind]}</span>}
                              {t && t !== (request.forType ?? 'Blueprint') && <span className="text-[11px] text-gray-700">Goes on the {t === 'Quiz' ? 'Quiz Formatter' : 'Blueprint Tools'} tab</span>}
                            </span>
                          </span>
                        </label>
                        <OpenLink url={it.url} label={it.name} className="flex-shrink-0 mt-0.5 text-[11px]" />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-600 mt-2">Anything ticked is added to the tab it belongs on.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-gray-200 bg-gray-50">
            <button type="button" onClick={() => { moved.current = true; setStep(1) }} className={`text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-3 py-2 bg-white hover:bg-gray-50 ${FOCUS_RING}`}>
              Back
            </button>
            <span className="text-xs text-gray-700 tabular-nums">{finalFiles.length} ticked</span>
            <ActionButton enabled={finalFiles.length > 0} onClick={() => onAdd(finalFiles)} variant="primary" why="tick at least one file" className="ml-auto px-4 py-2">
              Add {finalFiles.length} to the list
            </ActionButton>
          </div>
        </>
      )}
    </Modal>
  )
}
