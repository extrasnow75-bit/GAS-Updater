/**
 * Initial setup, in the Canvas Extractor Tools layout: a blue accordion header with status dots
 * and "N items incomplete", and bordered cards (green when done, amber when something needs
 * attention). Holds only what both tabs share.
 */
import React, { useEffect, useRef, useState } from 'react'
import { SlidersHorizontal, ChevronDown, KeyRound, Shield, Eye, EyeOff, CheckCircle2, Link2, FileText, FileSpreadsheet, Folder, GitBranch, Loader2, ShieldCheck } from 'lucide-react'
import { TOKEN_HELP_URL } from '../logic/exampleData'
import { FOCUS_RING, OpenLink } from './ui'
import { ErrorText, ErrorDetails } from './ErrorText'
import type { AccountsStatus, DriveKind, FileField, Settings } from '../logic/apiTypes'

export const FIELD_INFO: Record<FileField, { label: string; kind: DriveKind; placeholder: string; required: boolean }> = {
  semesterList: { label: 'Multi-semester list (Google Sheet)', kind: 'sheet', placeholder: 'or paste: https://docs.google.com/spreadsheets/d/…', required: false },
  backupFolder: { label: 'Script backups folder (Google Drive folder)', kind: 'folder', placeholder: 'or paste: https://drive.google.com/drive/folders/…', required: true },
  history: { label: 'Update history (Google Sheet)', kind: 'sheet', placeholder: 'or paste: https://docs.google.com/spreadsheets/d/…', required: false },
  blueprintTemplate: { label: 'Blueprint template (Google Doc)', kind: 'doc', placeholder: 'or paste: https://docs.google.com/document/d/…', required: false },
  quizTemplate: { label: 'Quiz questions template (Google Doc)', kind: 'doc', placeholder: 'or paste: https://docs.google.com/document/d/…', required: false },
}
const HELP: Partial<Record<FileField, string>> = {
  semesterList: 'Used by “By design cycle” to find each project’s documents. (Reading it comes in a later version.)',
  backupFolder: 'Before changing any document, the app saves a copy of its current script here, so it can be put back if something goes wrong. Used by both tabs. Required: nothing is changed without a backup.',
  history: 'A permanent record of every update: one row per file, added after each run, plus a tab for each “Export to Google Sheet”. Leave empty and the app makes a new “GAS Updater update history” sheet in the script backups folder.',
}

export function setupRemaining(accounts: AccountsStatus, settings: Settings): string[] {
  const out: string[] = []
  if (!accounts.accounts.length) out.push('Google account')
  if (!settings.files.backupFolder) out.push('Script backups folder')
  return out
}

const DOT_NAMES = ['Google accounts', 'GitHub token (optional)', 'Google files']

const GoogleIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
  </svg>
)

function Required() {
  return (
    <>
      <span className="text-red-700" aria-hidden="true">*</span>
      <span className="sr-only">(required)</span>
    </>
  )
}

const cardClass = (done: boolean, attention = false) =>
  `rounded-2xl border-2 p-4 ${done ? 'border-green-200 shadow-[0_0_0_3px_rgba(240,253,244,1)]' : attention ? 'border-amber-300' : 'border-gray-200'}`

function KindIcon({ kind }: { kind: DriveKind }) {
  if (kind === 'sheet') return <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
  if (kind === 'folder') return <Folder className="w-4 h-4" aria-hidden="true" />
  return <FileText className="w-4 h-4" aria-hidden="true" />
}

function Problem({ message }: { message: string }) {
  return (
    <div role="alert" className="mt-2 p-2.5 bg-red-50 border border-red-200 rounded-xl text-[12.5px] text-red-800">
      <p><ErrorText message={message} /></p>
      <ErrorDetails message={message} />
    </div>
  )
}

function FileFieldRow({
  field,
  value,
  canBrowse,
  onChoose,
  onPaste,
  onClear,
}: {
  field: FileField
  value?: string
  canBrowse: boolean
  onChoose(): void
  onPaste(text: string): Promise<void>
  onClear(): void
}) {
  const info = FIELD_INFO[field]
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const id = `field-${field}`
  const labelId = `${id}-label`
  return (
    <div>
      <label id={labelId} htmlFor={id} className="text-[13px] font-bold block mb-1">
        {info.label}
        {info.required ? <> <Required /></> : <span className="font-normal text-gray-600"> (optional)</span>}
      </label>
      <button
        type="button"
        onClick={onChoose}
        aria-disabled={!canBrowse}
        aria-describedby={labelId}
        title={canBrowse ? undefined : 'Sign in to Google first'}
        className={`w-full mb-2 flex items-center justify-center gap-1.5 rounded-xl border-2 font-black text-sm px-4 py-2 ${FOCUS_RING} ${canBrowse ? 'border-[#0033a0] text-[#0033a0] hover:bg-blue-50' : 'border-gray-400 text-gray-600 cursor-not-allowed'}`}
      >
        <KindIcon kind={info.kind} />
        Choose from Drive
      </button>
      <div className="flex gap-2">
        <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={info.placeholder} className="flex-1 min-w-0 border-2 border-gray-500 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200" />
        <button
          type="button"
          aria-disabled={!draft.trim() || busy || !canBrowse}
          aria-describedby={labelId}
          onClick={async () => {
            if (!draft.trim() || busy || !canBrowse) return
            setBusy(true)
            setErr('')
            try {
              await onPaste(draft)
              setDraft('')
            } catch (e) {
              setErr(String((e as Error)?.message ?? e))
            } finally {
              setBusy(false)
            }
          }}
          className={`flex-shrink-0 px-3 rounded-xl border-2 font-black text-sm ${FOCUS_RING} ${draft.trim() && canBrowse ? 'border-[#0033a0] text-[#0033a0] hover:bg-blue-50' : 'border-gray-400 text-gray-600 cursor-not-allowed'}`}
        >
          {busy ? 'Looking it up…' : 'Use this'}
        </button>
      </div>
      {err && <Problem message={err} />}
      {value && (
        <p className="mt-1.5 flex items-center gap-2 text-sm font-black text-green-700">
          <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{value}</span>
          <button type="button" onClick={onClear} aria-describedby={labelId} className={`ml-auto text-xs font-bold text-gray-700 underline rounded px-1 py-0.5 ${FOCUS_RING}`}>
            Clear
          </button>
        </p>
      )}
      {HELP[field] && <p className="text-xs text-gray-600 mt-1.5">{HELP[field]}</p>}
    </div>
  )
}

export function SetupPanel({
  accounts,
  settings,
  signingIn,
  error,
  onSignIn,
  onCancelSignIn,
  onSignOut,
  onUse,
  onSaveToken,
  onClearToken,
  onChooseFromDrive,
  onPasteFile,
  onClearFile,
  onSetTestCopyOnly,
}: {
  accounts: AccountsStatus
  settings: Settings
  signingIn: boolean
  error: string
  onSignIn(): void
  onCancelSignIn(): void
  onSignOut(email: string): void
  onUse(email: string): void
  onSaveToken(token: string): Promise<void>
  onClearToken(): void
  onChooseFromDrive(field: FileField): void
  onPasteFile(field: FileField, text: string): Promise<void>
  onClearFile(field: FileField): void
  onSetTestCopyOnly(on: boolean): void
}) {
  const remaining = setupRemaining(accounts, settings)
  const complete = remaining.length === 0
  const [open, setOpen] = useState(!complete)
  const [showToken, setShowToken] = useState(false)
  const [tokenDraft, setTokenDraft] = useState('')
  const [tokenErr, setTokenErr] = useState('')
  const wasComplete = useRef(complete)

  useEffect(() => {
    if (complete && !wasComplete.current) setOpen(false)
    if (!complete && wasComplete.current) setOpen(true)
    wasComplete.current = complete
  }, [complete])

  const signedIn = accounts.accounts.length > 0
  const dots = [signedIn, settings.githubTokenSaved, !!settings.files.backupFolder]

  return (
    <div className="rounded-2xl overflow-hidden shadow-sm">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="setup-panel"
          id="setup-toggle"
          onClick={() => setOpen(!open)}
          className="w-full bg-[#0033a0] hover:bg-[#002d8f] text-white px-4 py-3.5 flex items-center gap-3 transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
        >
          <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
          <span className="font-black text-[15px]">Initial setup</span>
          <span className="ml-auto flex items-center gap-3">
            <span className="flex items-center gap-1.5" aria-hidden="true" title={DOT_NAMES.map((n, i) => `${n}: ${dots[i] ? 'done' : 'not done'}`).join('\n')}>
              {dots.map((d, i) => (
                <span key={i} className={`w-2 h-2 rounded-full ${d ? 'bg-green-400' : 'bg-white/70'}`} />
              ))}
            </span>
            <span className="text-[11px] font-bold">
              <span className="sr-only">, </span>
              {complete ? (settings.githubTokenSaved ? 'Complete' : 'Complete · GitHub token optional') : `${remaining.length} required item${remaining.length === 1 ? '' : 's'} incomplete`}
            </span>
            <ChevronDown className={`w-[18px] h-[18px] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </span>
        </button>
      </h2>

      {open && (
        <div id="setup-panel" className="bg-white border border-gray-200 border-t-0 rounded-b-2xl p-3.5 space-y-3">
          <p className="text-[12px] text-gray-600">
            <span className="text-red-700" aria-hidden="true">*</span> Required
          </p>

          {/* Google accounts */}
          <div className={cardClass(signedIn, true)}>
            <div className="flex items-center gap-2 mb-2">
              <GoogleIcon />
              <h3 className="font-black text-[15px]">
                Google accounts <Required />
              </h3>
            </div>
            <p className="text-[13px] text-gray-600 mb-2.5">
              This lets the app read and update the scripts in your Google documents. You can save two accounts, for example your Boise State account and a personal one. Each account must be on the app’s list of test users.
            </p>
            <div className="space-y-2.5">
              {accounts.accounts.map((a) => {
                const inUse = accounts.inUse === a.email
                return (
                  <div key={a.email} className="flex items-center gap-3 flex-wrap">
                    <div className={`w-9 h-9 rounded-full ${inUse ? 'bg-[#0033a0]' : 'bg-gray-600'} text-white flex items-center justify-center font-black text-xs flex-shrink-0`} aria-hidden="true">
                      {(a.name ?? a.email).slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-[10rem]">
                      <p className="font-black text-sm truncate">
                        {a.name ?? a.email}
                        {inUse && <span className="ml-1 text-[11px] font-black rounded-full px-2 py-0.5 bg-blue-100 text-[#0a2a6b] align-middle">In use</span>}
                      </p>
                      <p className="text-xs text-gray-600 truncate">{a.email}</p>
                    </div>
                    {!inUse && (
                      <button type="button" onClick={() => onUse(a.email)} className={`text-xs font-bold text-blue-700 underline rounded ${FOCUS_RING}`}>
                        Use this account
                      </button>
                    )}
                    <button type="button" onClick={() => onSignOut(a.email)} className={`text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-2.5 py-1.5 hover:bg-gray-50 ${FOCUS_RING}`}>
                      Sign out<span className="sr-only"> {a.email}</span>
                    </button>
                  </div>
                )
              })}
            </div>
            {accounts.accounts.length < 2 &&
              (signingIn ? (
                <div className="mt-2.5 flex items-center gap-2 text-[13px]">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Finish signing in in your web browser…
                  <button type="button" onClick={onCancelSignIn} className={`ml-auto text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-2.5 py-1.5 ${FOCUS_RING}`}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" onClick={onSignIn} className={`mt-2.5 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black bg-[#0033a0] text-white hover:bg-[#002d8f] ${FOCUS_RING}`}>
                  <GoogleIcon /> {signedIn ? 'Add a second Google account' : 'Sign in with Google'}
                </button>
              ))}
            {error && <Problem message={error} />}
            <p className="mt-2.5 text-[12.5px] text-gray-700">Documents you add are opened with the account in use. Switch here or from the account button at the top.</p>
          </div>

          {/* GitHub token */}
          <div className={cardClass(settings.githubTokenSaved)}>
            <div className="flex items-center gap-2 mb-2">
              <KeyRound className="w-4 h-4 text-red-600" aria-hidden="true" />
              <h3 className="font-black text-[15px]">GitHub token</h3>
            </div>
            <p className="text-[13px] text-gray-600 mb-2.5">Only needed for private repos, such as the Blueprint Tools Experimental Repo. Public repos need no token. Shared by both tabs.</p>
            {settings.githubTokenSaved ? (
              <div className="flex items-center gap-2 text-sm font-black text-green-700">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Token saved
                <button type="button" onClick={onClearToken} className={`ml-auto text-xs font-bold text-gray-700 border border-gray-500 rounded-lg px-2.5 py-1.5 ${FOCUS_RING}`}>
                  Remove
                </button>
              </div>
            ) : (
              <>
                <div className="relative mb-2.5">
                  <input
                    type={showToken ? 'text' : 'password'}
                    aria-label="GitHub token"
                    placeholder="Paste your GitHub token"
                    value={tokenDraft}
                    onChange={(e) => setTokenDraft(e.target.value)}
                    className="w-full border-2 border-gray-500 rounded-xl px-3.5 py-2.5 pr-12 text-sm font-mono focus:outline-none focus:border-[#0033a0] focus:ring-2 focus:ring-blue-200"
                  />
                  <button type="button" onClick={() => setShowToken(!showToken)} aria-label={showToken ? 'Hide token' : 'Show token'} aria-pressed={showToken} className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 ${FOCUS_RING}`}>
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  aria-disabled={!tokenDraft.trim()}
                  onClick={async () => {
                    if (!tokenDraft.trim()) return
                    setTokenErr('')
                    try {
                      await onSaveToken(tokenDraft)
                      setTokenDraft('')
                    } catch (e) {
                      setTokenErr(String((e as Error)?.message ?? e))
                    }
                  }}
                  className={`block w-full py-2.5 rounded-xl text-sm font-black ${FOCUS_RING} ${tokenDraft.trim() ? 'bg-[#0033a0] text-white hover:bg-[#002d8f]' : 'bg-gray-200 text-gray-700 cursor-not-allowed'}`}
                >
                  Save token
                </button>
                {tokenErr && <Problem message={tokenErr} />}
                <p className="text-xs text-gray-700 mt-2">
                  Use a <b>fine-grained, read-only</b> token for the Experimental Repo only (Repository access: that one repo; Permissions: Contents, read-only), with an expiry date. It is stored encrypted on this computer and sent only to GitHub.
                </p>
                <p className="mt-1.5 text-center">
                  <OpenLink url={TOKEN_HELP_URL} className="text-[12.5px]">How do I get a GitHub token?</OpenLink>
                </p>
              </>
            )}
          </div>

          {/* Google files */}
          <div className={cardClass(!!settings.files.backupFolder, true)}>
            <div className="flex items-center gap-2 mb-2">
              <Link2 className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />
              <h3 className="font-black text-[15px]">Google files</h3>
            </div>
            <p className="text-[13px] text-gray-600 mb-3">Where the app saves script backups and records its update history. Choose each one from Drive, or paste its address.</p>
            <div className="space-y-4">
              {(['backupFolder', 'history', 'semesterList'] as const).map((f) => (
                <FileFieldRow key={f} field={f} value={settings.files[f]?.name} canBrowse={signedIn} onChoose={() => signedIn && onChooseFromDrive(f)} onPaste={(t) => onPasteFile(f, t)} onClear={() => onClearFile(f)} />
              ))}
            </div>
          </div>

          {/* Safety */}
          <div className={cardClass(settings.testCopyOnly)}>
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-[#0033a0]" aria-hidden="true" />
              <h3 className="font-black text-[15px]">Safety while testing</h3>
            </div>
            <label className="flex items-start gap-2 text-[13px] cursor-pointer">
              <input type="checkbox" checked={settings.testCopyOnly} onChange={(e) => onSetTestCopyOnly(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[#0033a0]" />
              <span>
                <b>Only change documents with “TEST COPY” in their name.</b> <span className="text-gray-600">Check works on any document; Update and Undo refuse anything else. Turn this off only when you are ready to update live documents.</span>
              </span>
            </label>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[12.5px] text-[#0a2a6b]">
            <GitBranch className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            <span>
              <b>Repos and templates</b> are set on each tab (<b>Blueprint Tools</b> and <b>Quiz Formatter</b>), in its “Scripts and template” card. Everything in this panel is shared by both tabs.
            </span>
          </p>

          <div className="flex items-start gap-1.5 text-[11px] text-gray-600 px-1">
            <Shield className="w-[13px] h-[13px] mt-0.5 flex-shrink-0" aria-hidden="true" />
            <span>Sign-ins and tokens are stored encrypted in your computer's keychain, never written to disk in plain text. The app only changes the scripts in documents you tick, and backs each one up first.</span>
          </div>
        </div>
      )}
    </div>
  )
}
