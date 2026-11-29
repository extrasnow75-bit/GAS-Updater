/**
 * Plain preferences and the Google files chosen in Initial setup (their IDs and names only).
 * Nothing secret lives here: sign-ins and tokens go through secureStore.
 */
import { app } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'
import type { ChosenFile, FileField } from '../../src/logic/apiTypes'

const SETTINGS_PATH = join(app.getPath('userData'), 'settings.json')

export interface Settings {
  zoomLevel?: number
  files?: Partial<Record<FileField, ChosenFile>>
  /** Script IDs pasted for documents that have not recorded their own. Keyed by document ID. */
  scriptIds?: Record<string, string>
  testCopyOnly?: boolean
}

export function readSettings(): Settings {
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, 'utf-8')) as Settings
  } catch {
    return {}
  }
}

export function updateSettings(patch: Settings): void {
  try {
    writeFileSync(SETTINGS_PATH, JSON.stringify({ ...readSettings(), ...patch }), 'utf-8')
  } catch {
    // A preference that cannot be saved is not worth failing anything over.
  }
}
