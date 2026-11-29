/**
 * Google sign-in settings for GAS Updater.
 *
 * The client ID is a public identifier and safe to commit. The client secret is NOT in this
 * public repo (GitHub reports Google secrets it finds, and Google then revokes them): builds get
 * it from the repository secret MAIN_VITE_GOOGLE_CLIENT_SECRET, which electron-vite compiles into
 * the main process only. For local development put it in `.env.local` (ignored by git).
 *
 * Google Cloud project "GAS Updater" (ID gen-lang-client-0057747186), consent screen External,
 * publishing status Testing: only the test users listed there can sign in, and Google ends a
 * sign-in after about a week.
 */
export const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID ?? '297636483377-t5ebf3n0f1q0u9gt7b9f62v6aorni197.apps.googleusercontent.com'

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
export const GOOGLE_CLIENT_SECRET: string = viteEnv?.MAIN_VITE_GOOGLE_CLIENT_SECRET ?? process.env.GOOGLE_CLIENT_SECRET ?? ''

export const isGoogleSecretConfigured = (): boolean => GOOGLE_CLIENT_SECRET.length > 0

/**
 * - script.projects: read and replace the Apps Script attached to a document (the app's job).
 * - drive: browse folders in the app's own Drive picker, read document names and edit access,
 *   and save backups and the update history in folders the person chooses. (drive.file would
 *   only cover files the app made itself, which rules out browsing and the chosen folders.)
 * - openid, email, profile: show which account is signed in.
 * Docs and Sheets requests are covered by the drive scope.
 */
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/script.projects', 'https://www.googleapis.com/auth/drive', 'openid', 'email', 'profile'].join(' ')
