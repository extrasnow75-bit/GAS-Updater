import React, { useCallback, useEffect, useRef, useState } from 'react'
import { HelpCircle, ChevronDown, FileText, X, Loader2, ListChecks, ShieldCheck } from 'lucide-react'
import { ZoomControl } from './components/ZoomControl'
import { SetupPanel, setupRemaining, FIELD_INFO } from './components/SetupPanel'
import { DrivePicker, docTypeOf, type PickerRequest } from './components/DrivePicker'
import { TabPanel, type TabConfig } from './components/TabPanel'
import { Modal } from './components/Modal'
import { FOCUS_RING } from './components/ui'
import { cleanErrorMessage } from './components/ErrorText'
import type { AccountsStatus, DriveItem, FileField, Settings } from './logic/apiTypes'
import type { Doc } from './logic/run'
import { QUIZ_FORMATTER } from './logic/exampleData'

const isMac = window.api?.app?.platform === 'darwin'

const PICK_TITLE: Record<FileField, string> = {
  semesterList: 'Choose the multi-semester list',
  backupFolder: 'Choose the script backups folder',
  history: 'Choose the update history sheet',
  blueprintTemplate: 'Choose the blueprint template',
  quizTemplate: 'Choose the quiz questions template',
}

const TABS: Record<'bp' | 'qz', TabConfig> = {
  bp: {
    set: 'bp',
    title: 'Blueprint Tools',
    docType: 'Blueprint',
    canUpdate: true,
    repoNames: {
      main: { label: 'Main Repo', repo: 'extrasnow75-bit/blueprint-tools-script', detail: 'public; loaded when you run Check' },
      exp: { label: 'Experimental Repo', repo: 'extrasnow75-bit/blueprint-tools-script-private', detail: 'private: needs a GitHub token; loaded when you run Check' },
    },
    templateField: 'blueprintTemplate',
    templateLabel: 'Template Blueprint',
  },
  qz: {
    set: 'qz',
    title: 'Quiz Formatter',
    docType: 'Quiz',
    canUpdate: QUIZ_FORMATTER.ready,
    notReadyNote: QUIZ_FORMATTER.ready ? undefined : 'Not ready for updates yet. The Quiz Formatter script is being rewritten to fix quiz questions the way Canvas Quiz Creator does. Until then you can check which quiz documents have the old version, but not update them.',
    repoNames: { main: { label: 'Quiz Formatter Repo', repo: QUIZ_FORMATTER.repo, detail: '1 file (Code.gs); loaded when you run Check' } },
    templateField: 'quizTemplate',
    templateLabel: 'Template Quiz',
  },
}

const kindOk = (k: DriveItem['kind']) => k === 'doc' || k === 'sheet' || k === 'slides' || k === 'form'

/** The account button in the ribbon: a simple disclosure for switching between saved accounts. */
function AccountMenu({ accounts, onSwitch }: { accounts: AccountsStatus; onSwitch(email: string): void }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    wrap.current?.querySelector<HTMLElement>('[data-first]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [open])
  if (!accounts.inUse) return null
  const others = accounts.accounts.filter((a) => a.email !== accounts.inUse)
  return (
    <div className="relative" ref={wrap}>
      <button ref={button} type="button" aria-expanded={open} aria-controls="account-switch" onClick={() => setOpen(!open)} className={`flex items-center gap-1.5 text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-2 py-1 hover:bg-gray-50 ${FOCUS_RING}`}>
        <span>{accounts.inUse}</span>
        <span className="sr-only">: switch Google account</span>
        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div id="account-switch" className="absolute right-0 mt-1 z-30 w-72 bg-white border border-gray-300 rounded-xl shadow-lg p-1 text-[13px]">
          {others.length ? (
            others.map((a, i) => (
              <button key={a.email} data-first={i === 0 ? '' : undefined} type="button" onClick={() => { onSwitch(a.email); setOpen(false); button.current?.focus() }} className={`w-full px-2.5 py-2 rounded-lg hover:bg-blue-50 text-left [overflow-wrap:anywhere] ${FOCUS_RING}`}>
                Use {a.email}
              </button>
            ))
          ) : (
            <p data-first="" tabIndex={-1} className="px-2.5 py-2 text-gray-700 focus:outline-none">Sign in to a second account in Initial setup to switch here.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [accounts, setAccounts] = useState<AccountsStatus>({ accounts: [] })
  const [settings, setSettings] = useState<Settings>({ files: {}, testCopyOnly: true, githubTokenSaved: false })
  const [loading, setLoading] = useState(true)
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')
  const [picker, setPicker] = useState<(PickerRequest & { field?: FileField }) | null>(null)
  const [docs, setDocs] = useState<Doc[]>([])
  const [tab, setTab] = useState<'bp' | 'qz'>('bp')
  const [busy, setBusy] = useState<{ bp: boolean; qz: boolean }>({ bp: false, qz: false })
  const [helpOpen, setHelpOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const announce = useCallback((text: string) => {
    setAnnouncement('')
    requestAnimationFrame(() => setAnnouncement(text))
  }, [])

  useEffect(() => {
    Promise.all([window.api.accounts.status().catch(() => ({ accounts: [] }) as AccountsStatus), window.api.settings.get().catch(() => null)])
      .then(([a, s]) => {
        setAccounts(a)
        if (s) setSettings(s)
      })
      .finally(() => setLoading(false))
    return window.api.accounts.onSignedOut((email) => {
      setSignInError(`Your Google sign-in for ${email} has expired. Open Initial setup and choose Sign in with Google again.`)
      void window.api.accounts.status().then(setAccounts)
    })
  }, [])

  const setupDone = setupRemaining(accounts, settings).length === 0
  const wasDone = useRef(setupDone)
  useEffect(() => {
    if (setupDone && !wasDone.current) announce('Initial setup complete. The tabs are below the setup panel.')
    wasDone.current = setupDone
  }, [setupDone, announce])

  const signIn = async () => {
    setSigningIn(true)
    setSignInError('')
    try {
      setAccounts(await window.api.accounts.signIn())
      announce('Signed in to Google.')
    } catch (e) {
      const msg = cleanErrorMessage(String((e as Error)?.message ?? e))
      if (!/cancelled/i.test(msg)) setSignInError(msg)
    } finally {
      setSigningIn(false)
    }
  }

  /** Adds Drive files to the tab each belongs on, and says what happened. */
  const addItems = (items: DriveItem[], defaultType: 'Blueprint' | 'Quiz'): string => {
    const account = accounts.inUse
    if (!account) return 'Sign in to Google first.'
    const have = new Set(docs.map((d) => d.id))
    const usable = items.filter((i) => kindOk(i.kind))
    const fresh: Doc[] = usable.filter((i) => !have.has(i.id)).map((i) => ({ id: i.id, name: i.name, url: i.url, account, type: docTypeOf(i.name) ?? defaultType, checked: false }))
    const bp = fresh.filter((d) => d.type === 'Blueprint').length
    const qz = fresh.length - bp
    const parts: string[] = []
    if (bp) parts.push(`${bp} added to the Blueprint Tools tab`)
    if (qz) parts.push(`${qz} added to the Quiz Formatter tab`)
    if (items.length > usable.length) parts.push(`${items.length - usable.length} skipped (only Docs, Sheets, Slides and Forms can have a script)`)
    setDocs((all) => [...all, ...fresh])
    const msg = parts.length ? parts.join('; ') + '.' : 'Those documents are already in the list.'
    announce(msg)
    return msg
  }

  const paste = async (text: string, defaultType: 'Blueprint' | 'Quiz'): Promise<string> => {
    if (!accounts.inUse) return 'Sign in to Google first.'
    try {
      const r = await window.api.drive.resolve(accounts.inUse, text.split(/\r?\n/))
      const msgs = [addItems(r.items, defaultType)]
      if (r.bad.length) msgs.push(`Not Google file addresses: ${r.bad.map((b) => `“${b.length > 60 ? b.slice(0, 57) + '…' : b}”`).join(', ')}.`)
      if (r.errors.length) msgs.push(r.errors.map(cleanErrorMessage).join(' '))
      return msgs.join(' ')
    } catch (e) {
      return cleanErrorMessage(String((e as Error)?.message ?? e))
    }
  }

  const pasteFile = async (field: FileField, text: string) => {
    if (!accounts.inUse) throw new Error('Sign in to Google first.')
    const r = await window.api.drive.resolve(accounts.inUse, [text])
    if (r.errors.length) throw new Error(cleanErrorMessage(r.errors[0]))
    const item = r.items[0]
    if (!item) throw new Error('That is not a Google file address.')
    if (item.kind !== FIELD_INFO[field].kind) throw new Error(`That is a ${item.kind === 'folder' ? 'folder' : 'file'} of the wrong kind. ${FIELD_INFO[field].label} is needed here.`)
    setSettings(await window.api.settings.setFile(field, { id: item.id, name: item.name }))
    announce(`${FIELD_INFO[field].label}: ${item.name} chosen.`)
  }

  const setBusyFor = useCallback((k: 'bp' | 'qz', b: boolean) => setBusy((cur) => (cur[k] === b ? cur : { ...cur, [k]: b })), [])
  const onBusyBp = useCallback((b: boolean) => setBusyFor('bp', b), [setBusyFor])
  const onBusyQz = useCallback((b: boolean) => setBusyFor('qz', b), [setBusyFor])
  const setDocsCb = useCallback((u: (all: Doc[]) => Doc[]) => setDocs(u), [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <p className="text-gray-600 text-sm" role="status">Loading…</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>
      <div id="app-shell" className="flex flex-col flex-1 min-h-0">
        <header className={`flex items-center justify-between pr-4 bg-[#0033a0] text-white flex-shrink-0 ${isMac ? 'pl-20' : 'pl-4'}`} style={{ height: 36, WebkitAppRegion: 'drag' } as React.CSSProperties}>
          <h1 className="text-sm font-black tracking-wide">GAS Updater</h1>
        </header>

        <nav aria-label="App controls" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 min-h-11 py-1.5 bg-white border-b border-gray-200 flex-shrink-0" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <span className="text-xs text-gray-600">Update the Apps Script in your Google documents</span>
          <div className="flex items-center gap-3 flex-wrap">
            <AccountMenu accounts={accounts} onSwitch={async (email) => { setAccounts(await window.api.accounts.use(email)); announce(`Now using ${email}.`) }} />
            <ZoomControl />
            <button type="button" onClick={() => setHelpOpen(true)} className={`flex items-center gap-1.5 text-xs font-bold text-gray-600 border border-gray-500 rounded-lg px-3 py-1.5 hover:bg-gray-50 ${FOCUS_RING}`}>
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" /> Help Center &amp; More
            </button>
          </div>
        </nav>

        <main className="flex-1 overflow-auto relative scroll-pb-28" id="main">
          <div className="max-w-2xl mx-auto pt-4 px-6 space-y-3.5">
            {settings.testCopyOnly && (
              <div className="flex items-start gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
                <ShieldCheck className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <p>
                  <b>Safety switch on.</b> Check and practice runs work on any document, but a real update or undo only changes documents with “TEST COPY” in their name. You can turn this off in Initial setup.
                </p>
              </div>
            )}
            <SetupPanel
              accounts={accounts}
              settings={settings}
              signingIn={signingIn}
              error={signInError}
              onSignIn={() => void signIn()}
              onCancelSignIn={() => void window.api.accounts.cancelSignIn()}
              onSignOut={async (email) => setAccounts(await window.api.accounts.signOut(email))}
              onUse={async (email) => setAccounts(await window.api.accounts.use(email))}
              onSaveToken={async (t) => setSettings(await window.api.settings.saveGithubToken(t))}
              onClearToken={async () => setSettings(await window.api.settings.clearGithubToken())}
              onChooseFromDrive={(field) => setPicker({ mode: 'single', kind: FIELD_INFO[field].kind, field, title: PICK_TITLE[field] })}
              onPasteFile={pasteFile}
              onClearFile={async (f) => setSettings(await window.api.settings.setFile(f, null))}
              onSetTestCopyOnly={async (on) => setSettings(await window.api.settings.setTestCopyOnly(on))}
            />
          </div>

          {!setupDone ? (
            <p className="max-w-2xl mx-auto px-6 py-6 text-[13px] text-gray-700 text-center">The tabs appear once Initial setup is complete: sign in to Google and choose the script backups folder.</p>
          ) : (
            <>
              <div className="max-w-2xl mx-auto pt-5 px-6">
                <div className="flex flex-wrap items-end gap-1 border-b-2 border-gray-300">
                <div role="tablist" aria-label="Which scripts to update" className="flex flex-wrap items-end gap-1" onKeyDown={(e) => { const keys: Record<string, 'bp' | 'qz'> = { ArrowRight: tab === 'bp' ? 'qz' : 'bp', ArrowLeft: tab === 'bp' ? 'qz' : 'bp', Home: 'bp', End: 'qz' }; const next = keys[e.key]; if (next) { e.preventDefault(); setTab(next); document.getElementById(`tab-${next}`)?.focus() } }}>
                  {(['bp', 'qz'] as const).map((k) => {
                    const Icon = k === 'bp' ? FileText : ListChecks
                    const n = docs.filter((d) => d.type === TABS[k].docType).length
                    return (
                      <button key={k} id={`tab-${k}`} role="tab" type="button" aria-selected={tab === k} aria-controls={`panel-${k}`} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} className={`-mb-0.5 flex items-center gap-2 rounded-t-xl border-2 px-4 py-2 text-[13.5px] font-black ${FOCUS_RING} ${tab === k ? 'bg-white border-gray-300 border-b-white text-[#0033a0]' : 'bg-gray-100 border-transparent text-gray-700 hover:bg-gray-200'}`}>
                        <Icon className="w-4 h-4" aria-hidden="true" />
                        {TABS[k].title}
                        <span className={`text-[11px] font-black rounded-full px-1.5 py-px ${tab === k ? 'bg-[#0033a0] text-white' : 'bg-gray-300 text-gray-800'}`}>
                          {n}
                          <span className="sr-only"> documents</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <span role="status" className="ml-auto self-center text-[11.5px] text-gray-700 inline-flex items-center gap-1.5 pb-1">
                  {busy[tab === 'bp' ? 'qz' : 'bp'] && (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      {tab === 'bp' ? 'Quiz Formatter' : 'Blueprint Tools'} is busy…
                    </>
                  )}
                </span>
                </div>
              </div>
              {(['bp', 'qz'] as const).map((k) => (
                <div key={k} id={`panel-${k}`} role="tabpanel" aria-labelledby={`tab-${k}`} hidden={tab !== k}>
                  <TabPanel
                    cfg={TABS[k]}
                    docs={docs.filter((d) => d.type === TABS[k].docType)}
                    setDocs={setDocsCb}
                    account={accounts.inUse}
                    testCopyOnly={settings.testCopyOnly}
                    template={settings.files[TABS[k].templateField]}
                    historyId={settings.files.history?.id}
                    busyElsewhere={busy[k === 'bp' ? 'qz' : 'bp']}
                    onBusyChange={k === 'bp' ? onBusyBp : onBusyQz}
                    announce={announce}
                    onOpenPicker={() => setPicker({ mode: 'documents', forType: TABS[k].docType })}
                    onChooseTemplate={() => setPicker({ mode: 'single', kind: 'doc', field: TABS[k].templateField, title: PICK_TITLE[TABS[k].templateField] })}
                    onPaste={(t) => paste(t, TABS[k].docType)}
                    onAfterRun={() => void window.api.settings.get().then(setSettings).catch(() => undefined)}
                  />
                </div>
              ))}
            </>
          )}
        </main>
      </div>

      {picker && accounts.inUse && (
        <DrivePicker
          request={picker}
          account={accounts.inUse}
          onClose={() => setPicker(null)}
          fallbackFocus={() => document.getElementById(`${tab}-docs-heading`) ?? document.getElementById('setup-toggle')}
          onAdd={(items) => {
            addItems(items, picker.forType ?? 'Blueprint')
            setPicker(null)
          }}
          onPickOne={async (item) => {
            if (picker.field) {
              setSettings(await window.api.settings.setFile(picker.field, { id: item.id, name: item.name }))
              announce(`${FIELD_INFO[picker.field].label}: ${item.name} chosen.`)
            }
            setPicker(null)
          }}
        />
      )}

      {helpOpen && (
        <Modal labelledBy="help-title" onClose={() => setHelpOpen(false)} width="max-w-md">
          <div className="flex items-center gap-2 px-4 py-3 bg-[#0033a0] text-white">
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
            <h2 id="help-title" className="font-black text-[15px]">Help Center &amp; More</h2>
            <button type="button" onClick={() => setHelpOpen(false)} aria-label="Close" className="ml-auto rounded p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-4 text-[13px] text-gray-700 space-y-2">
            <p>The Help Center article comes later, as in the other eCampus apps.</p>
            <p className="font-bold">To try the app safely:</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Keep the safety switch in Initial setup on.</li>
              <li>Add a copy of a blueprint with “TEST COPY” in its name.</li>
              <li>Choose <b>Check selected</b>.</li>
              <li>If it says “Script not found”: in the document choose Extensions → Apps Script, copy the address from the browser’s address bar, paste it in the document’s row and choose <b>Save</b>.</li>
              <li>Choose <b>Update selected (practice)</b> and read what would change.</li>
              <li>Choose <b>Update for real…</b>, tick “I understand” and start.</li>
              <li>Try <b>Undo from backup</b>, then run Check again.</li>
            </ol>
          </div>
        </Modal>
      )}
    </div>
  )
}
