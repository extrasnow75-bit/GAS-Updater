import { describe, expect, it, vi, afterEach } from 'vitest'

describe('reading a repo from GitHub', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('pins every file to one commit and reads only script files', async () => {
    const sha = 'a'.repeat(40)
    const seen: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(url)
      if (url.includes('/commits/')) return new Response(JSON.stringify({ sha }))
      if (url.includes('/git/trees/')) return new Response(JSON.stringify({ tree: [{ path: 'Code.gs', type: 'blob', size: 10 }, { path: 'README.md', type: 'blob', size: 10 }, { path: 'appsscript.json', type: 'blob', size: 5 }] }))
      return new Response(url.endsWith('appsscript.json') ? '{}' : 'code')
    })
    const { loadRepo } = await import('./github')
    const snap = await loadRepo({ owner: 'o', repo: 'r', branch: 'main', private: false }, null)
    expect(snap.sha).toBe(sha)
    expect(snap.files.map((x) => x.name)).toEqual(['Code.gs', 'appsscript.json'])
    expect(seen.filter((u) => u.startsWith('https://raw.githubusercontent.com')).every((u) => u.includes(`/${sha}/`))).toBe(true)
  })
  it('asks for a token before reading a private repo', async () => {
    const { loadRepo } = await import('./github')
    await expect(loadRepo({ owner: 'o', repo: 'r', branch: 'main', private: true }, null)).rejects.toThrow(/needs a GitHub token/)
  })
})
