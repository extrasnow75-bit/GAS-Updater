/** What the window and the main process send each other. No secrets ever appear in these. */
import type { Choice, FileSet, RepoKey } from './compare'

export type SetKey = 'bp' | 'qz'
export type FileField = 'semesterList' | 'backupFolder' | 'history' | 'blueprintTemplate' | 'quizTemplate'
export interface ChosenFile {
  id: string
  name: string
}
export interface Settings {
  files: Partial<Record<FileField, ChosenFile>>
  /** Safety switch: only change documents whose name includes TEST COPY. On by default. */
  testCopyOnly: boolean
  githubTokenSaved: boolean
}
export type DriveKind = 'folder' | 'doc' | 'sheet' | 'slides' | 'form' | 'other'
export interface DriveItem {
  id: string
  name: string
  kind: DriveKind
  url: string
}
export interface RepoInfo {
  key: RepoKey
  repo: string
  branch: string
  sha: string
  files: FileSet
}
export interface ReposResult {
  repos: Partial<Record<RepoKey, RepoInfo>>
  errors: { key: RepoKey; repo: string; message: string }[]
}
export interface InspectedDoc {
  id: string
  name: string
  url: string
  account: string
  canEdit: boolean
  /** ok: script found and read. none: no script found. error: something else went wrong. */
  state: 'ok' | 'none' | 'error'
  message?: string
  scriptId?: string
  files?: FileSet
}
export interface UpdateRequest {
  set: SetKey
  docId: string
  /** Per file, where it comes from. Files not named are kept as they are. */
  choices: Record<string, Choice>
  practice: boolean
  /** The update's own label for the history, e.g. "2026-11-28 21:24". */
  runLabel: string
  /** The person ticked "I approve the new permissions" (needed when appsscript.json adds any). */
  allowPermChange?: boolean
}
export interface FileRow {
  f: string
  res: 'updated' | 'added' | 'removed' | 'unchanged'
  src: Choice
  stamp: string
}
export interface UpdateResult {
  result: 'done' | 'nochange' | 'error' | 'refused'
  message?: string
  rows: FileRow[]
  backup?: { id: string; name: string; url: string }
  verified?: boolean
}
export interface BackupInfo {
  id: string
  name: string
  when: string
  reason: 'update' | 'undo'
  url: string
}
export interface UndoResult {
  result: 'done' | 'nochange' | 'error' | 'refused'
  message?: string
  changes: { f: string; what: 'back' | 'removed' | 'restored'; stamp: string }[]
  backup?: { id: string; name: string; url: string }
  verified?: boolean
}
export interface AccountsStatus {
  accounts: { email: string; name?: string }[]
  inUse?: string
}
