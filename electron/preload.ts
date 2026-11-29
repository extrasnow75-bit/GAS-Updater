import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AccountsStatus, BackupInfo, ChosenFile, DriveItem, FileField, InspectedDoc, ReposResult, Settings, SetKey, UndoResult, UpdateRequest, UpdateResult } from '../src/logic/apiTypes'

/** The only things the window can ask the main process to do. */
const call = <T>(channel: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(channel, ...args)

const api = {
  accounts: {
    status: () => call<AccountsStatus>('accounts:status'),
    signIn: () => call<AccountsStatus>('accounts:signIn'),
    cancelSignIn: () => call<void>('accounts:cancelSignIn'),
    signOut: (email: string) => call<AccountsStatus>('accounts:signOut', email),
    use: (email: string) => call<AccountsStatus>('accounts:use', email),
    onSignedOut: (cb: (email: string) => void): (() => void) => {
      const l = (_e: IpcRendererEvent, email: string) => cb(email)
      ipcRenderer.on('google:signedOut', l)
      return () => ipcRenderer.removeListener('google:signedOut', l)
    },
  },
  settings: {
    get: () => call<Settings>('settings:get'),
    setFile: (field: FileField, file: ChosenFile | null) => call<Settings>('settings:setFile', field, file),
    setTestCopyOnly: (on: boolean) => call<Settings>('settings:setTestCopyOnly', on),
    saveGithubToken: (token: string) => call<Settings>('settings:saveGithubToken', token),
    clearGithubToken: () => call<Settings>('settings:clearGithubToken'),
  },
  drive: {
    list: (account: string, where: 'folder' | 'shared-with-me' | 'drives', id: string | null, search: string) => call<DriveItem[]>('drive:list', account, where, id, search),
    resolve: (account: string, lines: string[]) => call<{ items: DriveItem[]; bad: string[]; errors: string[] }>('drive:resolve', account, lines),
  },
  repos: { load: (set: SetKey) => call<ReposResult>('repos:load', set) },
  docs: {
    inspect: (account: string, ids: string[], set: SetKey) => call<InspectedDoc[]>('docs:inspect', account, ids, set),
    setScriptId: (docId: string, text: string) => call<void>('docs:setScriptId', docId, text),
  },
  run: {
    update: (req: UpdateRequest) => call<UpdateResult>('run:update', req),
    listBackups: (docId: string) => call<BackupInfo[]>('run:listBackups', docId),
    undo: (docId: string, backupId: string, practice: boolean, label: string) => call<UndoResult>('run:undo', docId, backupId, practice, label),
    exportRun: (account: string, title: string, rows: string[][]) => call<{ url: string }>('run:export', account, title, rows),
  },
  app: {
    platform: process.platform,
    getZoom: (): Promise<{ level: number; min: number; max: number }> => ipcRenderer.invoke('app:getZoom'),
    stepZoom: (delta: 1 | -1): Promise<number> => ipcRenderer.invoke('app:stepZoom', delta),
    resetZoom: (): Promise<number> => ipcRenderer.invoke('app:resetZoom'),
    onZoomChanged: (callback: (level: number) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, level: number) => callback(level)
      ipcRenderer.on('app:zoomChanged', listener)
      return () => ipcRenderer.removeListener('app:zoomChanged', listener)
    },
    /** Opens a Google document, Drive file or GitHub page in the person's web browser. */
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('app:openExternal', url),
    /** Puts text on the clipboard. */
    copyText: (text: string): Promise<void> => ipcRenderer.invoke('app:copyText', text),
  },
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
