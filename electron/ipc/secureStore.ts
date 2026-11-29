/**
 * Encrypted storage for sign-ins and tokens, using the operating system's keychain (Electron
 * safeStorage). Nothing secret is ever written to disk in plain text, and on Linux the app
 * refuses to store anything when only the plain-text fallback ("basic_text") is available.
 */
import { app, safeStorage } from 'electron'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { MSG_KEYCHAIN } from './googleMessages'

function secureAvailable(): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false
  if (process.platform === 'linux') {
    const backend = (safeStorage as unknown as { getSelectedStorageBackend?: () => string }).getSelectedStorageBackend?.()
    if (backend === 'basic_text') return false
  }
  return true
}

export function readSecure<T>(name: string): T | null {
  const path = join(app.getPath('userData'), name)
  if (!existsSync(path) || !secureAvailable()) return null
  try {
    const raw = readFileSync(path)
    if (!raw.length) return null
    return JSON.parse(safeStorage.decryptString(raw)) as T
  } catch {
    return null
  }
}

export function writeSecure(name: string, value: unknown): void {
  if (!secureAvailable()) throw new Error(MSG_KEYCHAIN)
  writeFileSync(join(app.getPath('userData'), name), safeStorage.encryptString(JSON.stringify(value)))
}

export function clearSecure(name: string): void {
  const path = join(app.getPath('userData'), name)
  if (existsSync(path)) writeFileSync(path, Buffer.alloc(0))
}
