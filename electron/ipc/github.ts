/**
 * Reading script files from GitHub, pinned to one commit.
 *
 * A run first asks GitHub which commit the branch points at, then reads every file at that exact
 * commit. So a run can never mix files from two different moments, and the commit is recorded
 * in the update history. The token (for private repos) stays in the main process and is sent
 * only to GitHub.
 */
import { githubMessage, MSG_GITHUB_UNREACHABLE } from './googleMessages'
import { isScriptFileName, fromRepoName, type ScriptFile } from '../../src/logic/scriptFiles'

export interface RepoRef {
  owner: string
  repo: string
  branch: string
  private: boolean
}
export interface RepoSnapshot {
  ref: RepoRef
  sha: string
  files: ScriptFile[]
}

const API = 'https://api.github.com'
const RAW = 'https://raw.githubusercontent.com'
/** A script file bigger than this is not a Blueprint Tools file; refuse it rather than push it. */
const MAX_FILE_BYTES = 1_000_000

async function gh(url: string, token: string | null, accept = 'application/vnd.github+json'): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'GAS-Updater' }
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(url, { headers, signal: AbortSignal.timeout(30_000) })
  } catch {
    throw new Error(MSG_GITHUB_UNREACHABLE)
  }
}

export async function loadRepo(ref: RepoRef, token: string | null): Promise<RepoSnapshot> {
  const name = `${ref.owner}/${ref.repo}`
  if (ref.private && !token) throw new Error(`${name} is private, so the app needs a GitHub token to read it. Open Initial setup and save a token under GitHub token.`)
  const commit = await gh(`${API}/repos/${ref.owner}/${ref.repo}/commits/${encodeURIComponent(ref.branch)}`, token)
  if (!commit.ok) throw new Error(githubMessage(name, 'finding the latest version', commit.status, await commit.text().catch(() => ''), !!token))
  const sha = ((await commit.json()) as { sha: string }).sha
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(githubMessage(name, 'finding the latest version', 200, 'Unexpected commit id'))
  const tree = await gh(`${API}/repos/${ref.owner}/${ref.repo}/git/trees/${sha}`, token)
  if (!tree.ok) throw new Error(githubMessage(name, 'listing the files', tree.status, await tree.text().catch(() => ''), !!token))
  const entries = ((await tree.json()) as { tree: { path: string; type: string; size?: number }[] }).tree
  const wanted = entries.filter((e) => e.type === 'blob' && isScriptFileName(e.path))
  const files: ScriptFile[] = []
  for (const e of wanted) {
    if ((e.size ?? 0) > MAX_FILE_BYTES) throw new Error(githubMessage(name, `reading ${e.path}`, 413, 'File too large for a script'))
    const res = ref.private
      ? await gh(`${API}/repos/${ref.owner}/${ref.repo}/contents/${encodeURIComponent(e.path)}?ref=${sha}`, token, 'application/vnd.github.raw')
      : await gh(`${RAW}/${ref.owner}/${ref.repo}/${sha}/${encodeURIComponent(e.path)}`, null, '*/*')
    if (!res.ok) throw new Error(githubMessage(name, `reading ${e.path}`, res.status, await res.text().catch(() => ''), !!token))
    files.push({ name: e.path, type: fromRepoName(e.path).type, source: await res.text() })
  }
  if (!files.length) throw new Error(githubMessage(name, 'listing the files', 200, 'No script files found at the top of the repo'))
  return { ref, sha, files }
}
