/**
 * Google sign-in for up to two accounts, using the desktop-app flow from Canvas Extractor Tools:
 * PKCE (S256) with a state check, a one-time listener on 127.0.0.1 at a random port, and the
 * person's own web browser. Refresh tokens are kept encrypted (secureStore) and never leave the
 * main process; the window only ever sees names and email addresses.
 */
import { BrowserWindow, shell } from 'electron'
import { createServer } from 'http'
import { createHash, randomBytes } from 'crypto'
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_SCOPES, isGoogleSecretConfigured } from './googleConfig'
import {
  MSG_NOT_SET_UP,
  MSG_NOT_SIGNED_IN,
  details,
  MSG_NO_REFRESH_TOKEN,
  MSG_SIGN_IN_EXPIRED,
  MSG_SIGN_IN_TIMEOUT,
  MSG_UNREACHABLE,
  classifyRefreshFailure,
  googleApiMessage,
  notSetUpMessage,
  signInCancelledMessage,
  tokenExchangeMessage,
} from './googleMessages'
import { readSecure, writeSecure } from './secureStore'

const FILE = 'google-accounts.enc'
const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'
export const MAX_ACCOUNTS = 2

interface StoredAccount {
  email: string
  name?: string
  refreshToken: string
  accessToken: string
  expiry: number
}
interface Store {
  accounts: StoredAccount[]
  inUse?: string
}
export interface AccountsStatus {
  accounts: { email: string; name?: string }[]
  inUse?: string
}

const load = (): Store => readSecure<Store>(FILE) ?? { accounts: [] }
const save = (s: Store) => writeSecure(FILE, s)

export function accountsStatus(): AccountsStatus {
  const s = load()
  return { accounts: s.accounts.map((a) => ({ email: a.email, name: a.name })), inUse: s.inUse ?? s.accounts[0]?.email }
}

export function useAccount(email: string): AccountsStatus {
  const s = load()
  if (!s.accounts.some((a) => a.email === email)) throw new Error(MSG_NOT_SIGNED_IN)
  save({ ...s, inUse: email })
  return accountsStatus()
}

export async function signOut(email: string): Promise<AccountsStatus> {
  const s = load()
  const a = s.accounts.find((x) => x.email === email)
  if (a) {
    // Best effort: tell Google too, so the access is really withdrawn. The token goes in the body, not the address.
    void fetch(REVOKE_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: a.refreshToken }).toString(), signal: AbortSignal.timeout(15_000) }).catch(() => undefined)
  }
  const accounts = s.accounts.filter((x) => x.email !== email)
  save({ accounts, inUse: s.inUse === email ? accounts[0]?.email : s.inUse })
  return accountsStatus()
}

const b64url = (buf: Buffer) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function decodeIdToken(idToken?: string): { email?: string; name?: string } {
  if (!idToken) return {}
  try {
    const p = JSON.parse(Buffer.from(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    return { email: p.email, name: p.name }
  } catch {
    return {}
  }
}

const COMPLETION_PAGE =
  '<!doctype html><meta charset="utf-8"><title>GAS Updater</title><body style="font-family:sans-serif;text-align:center;padding-top:60px">' +
  '<h2>GAS Updater</h2><p>Sign-in complete. You can close this tab and return to the app.</p><script>try{window.close()}catch(e){}</script></body>'

let cancelActive: (() => void) | null = null
export const SIGN_IN_STOPPED = 'Google sign-in was cancelled.'
export function cancelSignIn(): void {
  cancelActive?.()
}

export async function signIn(): Promise<AccountsStatus> {
  if (!isGoogleSecretConfigured()) throw new Error(notSetUpMessage('client secret'))
  // Only one sign-in at a time: stop an earlier one that is still waiting.
  cancelActive?.()
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  const state = b64url(randomBytes(16))

  const { code, redirectUri } = await new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    let redirectUri = ''
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      cancelActive = null
      try {
        server.close()
      } catch {
        /* already closed */
      }
      fn()
    }
    cancelActive = () => finish(() => reject(new Error(SIGN_IN_STOPPED)))
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', redirectUri || 'http://127.0.0.1')
      const got = url.searchParams.get('code')
      const err = url.searchParams.get('error')
      if (!got && !err) {
        res.writeHead(204)
        res.end()
        return
      }
      if (url.searchParams.get('state') !== state) {
        res.writeHead(400)
        res.end()
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(COMPLETION_PAGE)
      const win = BrowserWindow.getAllWindows()[0]
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore()
        win.focus()
      }
      if (err) finish(() => reject(new Error(signInCancelledMessage(err))))
      else finish(() => resolve({ code: got!, redirectUri }))
    })
    server.on('error', (e) => finish(() => reject(e)))
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      redirectUri = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
      const authUrl =
        `${AUTH_ENDPOINT}?` +
        new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: GOOGLE_SCOPES,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state,
          access_type: 'offline',
          prompt: 'select_account consent',
        }).toString()
      void shell.openExternal(authUrl)
    })
    setTimeout(() => finish(() => reject(new Error(MSG_SIGN_IN_TIMEOUT))), 180_000)
  })

  let res: Response
  try {
    res = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirectUri }).toString(),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new Error(MSG_UNREACHABLE)
  }
  const body = await res.text()
  if (!res.ok) throw new Error(tokenExchangeMessage(res.status, body))
  const data = JSON.parse(body) as { access_token: string; refresh_token?: string; expires_in?: number; id_token?: string }
  if (!data.refresh_token) throw new Error(MSG_NO_REFRESH_TOKEN)
  const who = decodeIdToken(data.id_token)
  if (!who.email) throw new Error(tokenExchangeMessage(200, 'No email address in the sign-in.'))
  const s = load()
  const others = s.accounts.filter((a) => a.email !== who.email)
  if (others.length >= MAX_ACCOUNTS) throw new Error(`The app can keep ${MAX_ACCOUNTS} Google accounts. Sign one out in Initial setup first.`)
  const acct: StoredAccount = { email: who.email, name: who.name, refreshToken: data.refresh_token, accessToken: data.access_token, expiry: Date.now() + (data.expires_in ?? 3600) * 1000 }
  save({ accounts: [...others, acct], inUse: s.inUse ?? acct.email })
  return accountsStatus()
}

export class SignInRequiredError extends Error {}

/** A fresh access token for one of the saved accounts. Only the main process ever sees it. */
const refreshing = new Map<string, Promise<string>>()
export function getAccessToken(email: string): Promise<string> {
  const a = load().accounts.find((x) => x.email === email)
  if (!a) return Promise.reject(new SignInRequiredError(MSG_NOT_SIGNED_IN))
  if (a.accessToken && Date.now() < a.expiry - 60_000) return Promise.resolve(a.accessToken)
  // One refresh per account at a time, so two requests never overwrite each other's result.
  let p = refreshing.get(email)
  if (!p) {
    p = refresh(a).finally(() => refreshing.delete(email))
    refreshing.set(email, p)
  }
  return p
}

async function refresh(a: StoredAccount): Promise<string> {
  const email = a.email
  let res: Response
  try {
    res = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, refresh_token: a.refreshToken, grant_type: 'refresh_token' }).toString(),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new Error(MSG_UNREACHABLE)
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    if (classifyRefreshFailure(res.status, body) === 'expired') {
      // Read the store again: a sign-in or sign-out may have happened while waiting.
      const s = load()
      const accounts = s.accounts.filter((x) => x.email !== email)
      save({ accounts, inUse: s.inUse === email ? accounts[0]?.email : s.inUse })
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('google:signedOut', email)
      throw new SignInRequiredError(MSG_SIGN_IN_EXPIRED)
    }
    if (/invalid_client|unauthorized_client/i.test(body)) throw new Error(`${MSG_NOT_SET_UP}${details(`Google token refresh ${res.status}`)}`)
    throw new Error(googleApiMessage('Google sign-in', 'checking your Google sign-in', res.status, body))
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number }
  const s = load()
  const now = s.accounts.find((x) => x.email === email)
  // Signed out while waiting: use the token for this request, but do not bring the account back.
  if (now) save({ ...s, accounts: s.accounts.map((x) => (x.email === email ? { ...x, accessToken: data.access_token, expiry: Date.now() + (data.expires_in ?? 3600) * 1000 } : x)) })
  return data.access_token
}
