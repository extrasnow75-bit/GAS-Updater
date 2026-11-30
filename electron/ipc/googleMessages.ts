/**
 * What the app tells people when something goes wrong with Google or GitHub.
 *
 * Same rules as Canvas Extractor Tools: say what happened in plain words, what it means, and
 * what to do next. Technical causes come last, after "Details for support:", so they can be
 * pasted to support without being the first thing anyone reads. No Electron imports, so the
 * wording can be unit tested.
 */
import { redact } from './redact'

export type GoogleCheck = 'valid' | 'expired' | 'unknown' | 'none'

/** Who to contact. Change this one line to change every message. */
export const SUPPORT_CONTACT = 'Greg Snow (gregsnow@boisestate.edu or extrasnow75@gmail.com)'
const ASK_SUPPORT = `If it keeps happening, contact ${SUPPORT_CONTACT}.`

export function details(text: string): string {
  const clean = redact(text).replace(/\s+/g, ' ').trim().slice(0, 300)
  return clean ? ` Details for support: ${clean}` : ''
}

export const MSG_NOT_SIGNED_IN = 'You are not signed in to Google with that account. Open Initial setup at the top and choose Sign in with Google.'
export const MSG_SIGN_IN_EXPIRED =
  'Your Google sign-in has expired. Open Initial setup at the top and choose Sign in with Google again. (While the app is in testing, Google ends sign-ins after about a week.)'
export const MSG_UNREACHABLE = 'The app could not reach Google. Check your internet connection and try again.'
export const MSG_GITHUB_UNREACHABLE = 'The app could not reach GitHub. Check your internet connection and try again.'
export const MSG_NOT_SET_UP = `This copy of the app was not set up for Google sign-in. Contact ${SUPPORT_CONTACT}.`
export function notSetUpMessage(missing: 'client ID' | 'client secret'): string {
  return `${MSG_NOT_SET_UP}${details(`This copy was built without the Google ${missing}`)}`
}
export const MSG_SIGN_IN_TIMEOUT = 'Google sign-in took too long, so it was stopped. Choose Sign in with Google and finish within three minutes.'
export const MSG_NO_REFRESH_TOKEN =
  'Google signed you in but did not give the app lasting access. In your Google Account, open Security, then Third-party apps and services, remove GAS Updater, and sign in here again.'
export const MSG_KEYCHAIN = `This computer’s secure storage is not available, so the app cannot keep your sign-in. Restart the app and try again. ${ASK_SUPPORT}`

export function signInCancelledMessage(code?: string | null): string {
  if (code === 'access_denied') return 'You chose not to allow access, so you are not signed in to Google. If that was a mistake, choose Sign in with Google and try again.'
  return `Google sign-in did not finish. Choose Sign in with Google and try again.${code ? details(`Google said: ${code}`) : ''}`
}

export function tokenExchangeMessage(status: number, body: string): string {
  if (/invalid_client|unauthorized_client/i.test(body)) return `${MSG_NOT_SET_UP}${details(`Google sign-in exchange ${status}`)}`
  return `Google did not finish signing you in. Please try again. ${ASK_SUPPORT}${details(`Google sign-in exchange ${status}. ${body}`)}`
}

/**
 * A failed Google request. `doing` finishes the sentence "while …", for example "reading the
 * script in BIOL 1010 Blueprint".
 */
export function googleApiMessage(service: string, doing: string, status: number, body = ''): string {
  const tail = details(`${service} ${status}. ${body}`)
  if (status === 401) return MSG_SIGN_IN_EXPIRED
  if (/Apps Script API has not been used|script\.googleapis\.com.*(disabled|not been used)|SERVICE_DISABLED/i.test(body) && /script/i.test(service + body)) {
    return `The Apps Script API is switched off for this Google account. Open script.google.com/home/usersettings while signed in to it, turn on “Google Apps Script API”, wait a minute, and try again.${tail}`
  }
  if (/User has not enabled the Apps Script API/i.test(body)) {
    return `The Apps Script API is switched off for this Google account. Open script.google.com/home/usersettings while signed in to it, turn on “Google Apps Script API”, wait a minute, and try again.${tail}`
  }
  if (status === 429 || (status === 403 && /rateLimit|RATE_LIMIT|quota/i.test(body))) return `Google is busy right now. Wait a minute and try again.${tail}`
  if (status === 403 && /insufficient (authentication scopes|permissions?)|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(body)) {
    return `Google signed you in, but not every permission the app asks for was allowed. Open Initial setup, sign out of this account, sign in again, and leave every box ticked on Google’s screen.${tail}`
  }
  if (status === 403) return `Google would not allow this while ${doing}. You may be able to view this document but not edit it: ask its owner for edit access, or switch to the Google account that has it.${tail}`
  if (status === 404) return `Google could not find what it needed while ${doing}. The document or its script may have been deleted or moved, or this account cannot see it.${tail}`
  if (status >= 500) return `Google is having a problem right now. Wait a few minutes and try again.${tail}`
  return `Something went wrong while ${doing}. Please try again. ${ASK_SUPPORT}${tail}`
}

/** The steps for a token that works, written once so every GitHub message gives the same ones. */
export function tokenSteps(repo: string): string {
  return `On GitHub, make a new fine-grained token: under “Repository access” choose “Only select repositories” and pick ${repo}, and under “Permissions” set “Contents” to “Read-only”. Then open Initial setup, choose Remove next to the saved token, paste the new one, and run Check again.`
}

export function githubMessage(repo: string, doing: string, status: number, body = '', hasToken = false): string {
  const tail = details(`GitHub ${status} ${repo} while ${doing}. ${body}`)
  if (status === 401) return `The GitHub token saved in Initial setup no longer works. It may have expired or been deleted. ${tokenSteps(repo)}${tail}`
  if (status === 404 && hasToken) return `The GitHub token saved in Initial setup cannot open ${repo}. This usually means the token was made without access to that repo. ${tokenSteps(repo)}${tail}`
  if (status === 404) return `GitHub could not find ${repo}. If it is a private repo, save a GitHub token for it in Initial setup. Otherwise the repo may have been renamed or deleted: contact ${SUPPORT_CONTACT}.${tail}`
  if (status === 403 && /rate limit/i.test(body)) return `GitHub is limiting how often the app can ask for files. Wait a few minutes and run Check again.${tail}`
  if (status === 403) return `GitHub would not let the saved token read ${repo}. ${tokenSteps(repo)}${tail}`
  return `Something went wrong while ${doing} from GitHub. Run Check again. ${ASK_SUPPORT}${tail}`
}

/** Only Google's "invalid_grant" means the saved sign-in is really over; other errors keep it. */
export function classifyRefreshFailure(status: number, body = ''): 'expired' | 'unknown' {
  return (status === 400 || status === 401) && /invalid_grant/.test(body) ? 'expired' : 'unknown'
}
