/**
 * TEST BUILD example data. Nothing here comes from Google or GitHub. The stamps for the 13
 * Main Repo files are the real "Last updated" lines from blueprint-tools-script; everything
 * else is invented to show each kind of difference.
 */
import type { FileSet, Repos } from './compare'

export const MAIN_FILES: [string, string][] = [
  ['Code.gs', '2026-09-12 21:14 MDT'], ['Code2.gs', '2026-09-25 14:25 MDT'], ['Code3.gs', '2026-07-19 09:22 MDT'],
  ['Code5.gs', '2026-08-30 13:36 MDT'], ['Code8.gs', '2026-09-07 19:51 MDT'], ['Code9.gs', '2026-09-08 01:19 MDT'],
  ['Sidebar.html', '2026-09-07 20:28 MDT'], ['Sidebar2.html', '2026-09-04 09:44 MDT'], ['Sidebar3.html', '2026-07-19 09:22 MDT'],
  ['Sidebar5.html', '2026-09-07 20:47 MDT'], ['Sidebar8.html', '2026-09-07 19:51 MDT'], ['Sidebar9.html', '2026-09-12 21:14 MDT'],
  ['appsscript.json', '2026-07-19 09:22 MDT'],
]

/** What each example file contains: the functions it defines and, for Code.gs, the menu. */
const FN: Record<string, string> = {
  'Code.gs': 'showSidebar', 'Code2.gs': 'showDirectionsSidebar', 'Code3.gs': 'showTimeEstimatorSidebar',
  'Code5.gs': 'showModelModuleNoAiSidebar', 'Code8.gs': 'showModuleDatesSidebar', 'Code9.gs': 'showDesignMapSidebar',
  'Code10.gs': 'showVideoListSidebar',
}
const LABELS: Record<string, string> = {
  showSidebar: 'Add Activity Titles, Tools, Due Date Headers, & Times', showDirectionsSidebar: 'Deploy Activity Directions',
  showTimeEstimatorSidebar: 'Time Estimator', showModelModuleNoAiSidebar: 'Create Model Module',
  showModuleDatesSidebar: 'Specialty Tool: Add Module Dates &/or Holiday Modules', showDesignMapSidebar: 'Design Map → Dev Tab',
  showVideoListSidebar: 'Create Video List',
}
const MAIN_MENU = ['showSidebar', 'showDirectionsSidebar', 'showTimeEstimatorSidebar', 'showModelModuleNoAiSidebar', 'showModuleDatesSidebar', 'showDesignMapSidebar']
const BASE_SCOPES = ['Edit this document', 'Menus and sidebars', 'Connect to outside services']
const menuFacts = (fns: string[]) => ({ menu: fns, labels: Object.fromEntries(fns.map((f) => [f, LABELS[f]])) })

const MAIN: FileSet = Object.fromEntries(MAIN_FILES.map(([f, s]) => [f, { s, v: 'm', ...(FN[f] ? { defines: [FN[f]] } : {}) }]))
MAIN['Code.gs'] = { ...MAIN['Code.gs'], ...menuFacts(MAIN_MENU) }
MAIN['appsscript.json'] = { ...MAIN['appsscript.json'], scopes: BASE_SCOPES }
const EXP: FileSet = {
  ...MAIN,
  'Code.gs': { s: '2026-08-20 15:40 MDT', v: 'x', defines: ['showSidebar'], ...menuFacts([...MAIN_MENU, 'showVideoListSidebar']) },
  'appsscript.json': { s: '2026-11-25 16:34 MST', v: 'x', scopes: [...BASE_SCOPES, 'Google Sheets'] },
  'Code10.gs': { s: '2026-11-25 16:34 MST', v: 'x', defines: ['showVideoListSidebar'], needs: ['Google Sheets'] },
  'Sidebar10.html': { s: '2026-11-25 16:34 MST', v: 'x' },
}
export const REPOS: Repos = { main: MAIN, exp: EXP }

export type DocStatus = 'wait' | 'noscript' | 'ok' | 'out' | 'extra' | 'none' | 'perm'

export interface ExampleDoc {
  id: string
  name: string
  type: 'Blueprint' | 'Quiz'
  account: 'GS' | 'EX'
  url: string
  status: DocStatus
  note: string
  files?: FileSet
  /** Quiz documents only: what Check finds for the Quiz Formatter script. */
  quizState?: 'old' | 'none' | 'ok'
}

const biol: FileSet = {
  ...MAIN,
  'Code2.gs': { s: '2026-08-14 11:02 MDT', v: 'o' },
  'Code8.gs': { s: '2026-08-02 09:15 MDT', v: 'o' },
  'Sidebar8.html': { s: '2026-08-02 09:15 MDT', v: 'o' },
}
delete biol['Code9.gs']
delete biol['Sidebar9.html']

// Addresses are made up; "Open" goes to Google, which will say the file does not exist.
const fake = (id: string) => `https://docs.google.com/document/d/${id}/edit`

export const DOCS: ExampleDoc[] = [
  { id: 'biol', name: 'BIOL 1010 Blueprint', type: 'Blueprint', account: 'GS', url: fake('EXAMPLE-biol1010'), status: 'out', note: 'Behind both repos: 3 tools are older and 1 is missing', files: biol },
  { id: 'quiz', name: 'BIOL 1010 Module 3 Quiz', type: 'Quiz', account: 'GS', url: fake('EXAMPLE-biol1010-quiz'), status: 'noscript', note: 'Has the old Quiz Formatter (Code.gs, no date stamp)', quizState: 'old' },
  { id: 'hlth', name: 'HLTH 2200 Blueprint', type: 'Blueprint', account: 'GS', url: fake('EXAMPLE-hlth2200'), status: 'extra', note: 'Code.gs was edited in the document. Also has 1 file that is not in GitHub (MyNotes.gs)', files: { ...MAIN, 'Code.gs': { s: '2026-09-12 21:14 MDT', v: 'e', defines: ['showSidebar'], ...menuFacts(MAIN_MENU) }, 'MyNotes.gs': { s: '', v: 'n' } } },
  { id: 'hquiz', name: 'HLTH 2200 Introduction to Community and Public Health: Final Exam Quiz Questions (Fall 2026 revision)', type: 'Quiz', account: 'GS', url: fake('EXAMPLE-hlth2200-quiz'), status: 'noscript', note: 'Has the old Quiz Formatter (Code.gs, no date stamp)', quizState: 'old' },
  { id: 'pquiz', name: 'PSYC 3015 Midterm Quiz', type: 'Quiz', account: 'GS', url: fake('EXAMPLE-psyc3015-quiz'), status: 'noscript', note: 'No script yet. Update will add the Quiz Formatter once it is ready.', quizState: 'none' },
  { id: 'psyc', name: 'PSYC 3015 Blueprint', type: 'Blueprint', account: 'EX', url: fake('EXAMPLE-psyc3015'), status: 'out', note: 'Set up from the Experimental Repo', files: { ...EXP } },
  { id: 'nurs', name: 'NURS 4100 Blueprint', type: 'Blueprint', account: 'GS', url: fake('EXAMPLE-nurs4100'), status: 'perm', note: 'You can view this document but not edit it' },
  { id: 'hist', name: 'HIST 1120 Blueprint', type: 'Blueprint', account: 'EX', url: fake('EXAMPLE-hist1120'), status: 'none', note: 'Open it once so its script can be found, or paste its script ID' },
]


export const ACCOUNTS = {
  GS: { label: 'GS', email: 'gregsnow@boisestate.edu', name: 'Greg Snow' },
  EX: { label: 'EX', email: 'extrasnow75@gmail.com', name: 'extrasnow75' },
} as const

export const SUPPORT_CONTACT = 'Greg Snow (gregsnow@boisestate.edu or extrasnow75@gmail.com)'

/** Example address of the update history sheet and script backups folder, for the Open links. */
export const HISTORY_URL = 'https://docs.google.com/spreadsheets/d/EXAMPLE-update-history/edit'
export const BACKUP_URL = 'https://drive.google.com/drive/folders/1F4ixX07w9DEl9qOyLopGjYYKHLPULdbL'
export const TOKEN_HELP_URL =
  'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token'

/** The Quiz Formatter tab's script and template (test build: the script is being rewritten). */
export const QUIZ_FORMATTER = {
  repo: 'extrasnow75-bit/canvas-classic-quiz-question-formatting-GAS',
  repoUrl: 'https://github.com/extrasnow75-bit/canvas-classic-quiz-question-formatting-GAS',
  file: 'Code.gs',
  ready: false,
}
export const BACKUP_FOLDER_URL = 'https://drive.google.com/drive/folders/1F4ixX07w9DEl9qOyLopGjYYKHLPULdbL'

/** Older backups already in the script backups folder, so "Undo from backup" has something to show. */
export function exampleBackups(docs: ExampleDoc[]): { id: string; docId: string; when: Date; reason: 'update'; files: FileSet }[] {
  const out: { id: string; docId: string; when: Date; reason: 'update'; files: FileSet }[] = []
  for (const d of docs) {
    if (!d.files || d.type !== 'Blueprint') continue
    out.push({
      id: `${d.id}-2026-11-20`,
      docId: d.id,
      when: new Date(2026, 10, 20, 10, 2),
      reason: 'update',
      files: { ...d.files, 'Code5.gs': { s: '2026-08-01 08:00 MDT', v: 'older5' }, 'Sidebar5.html': { s: '2026-08-01 08:00 MDT', v: 'older5' } },
    })
  }
  return out
}

/** The example documents in the shape the app uses, as if Check had just run. For the tests. */
export function exampleDocs(): import('./run').Doc[] {
  return DOCS.map((d) => ({
    id: d.id,
    name: d.name,
    url: d.url,
    account: ACCOUNTS[d.account].email,
    type: d.type,
    checked: true,
    state: d.status === 'none' ? 'none' : 'ok',
    canEdit: d.status !== 'perm',
    files: d.status === 'perm' ? { ...MAIN } : d.files,
    note: d.note,
    message: d.status === 'none' ? d.note : undefined,
  }))
}
