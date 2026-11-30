import { describe, expect, it } from 'vitest'
import { classifyRefreshFailure } from './googleMessages'
import { redact } from './redact'
import { resultLines } from '../../src/logic/run'

describe('sign-in and support text', () => {
  it('ends a saved sign-in only when Google says invalid_grant', () => {
    expect(classifyRefreshFailure(400, '{"error":"invalid_grant"}')).toBe('expired')
    expect(classifyRefreshFailure(401, '{"error":"invalid_client"}')).toBe('unknown')
    expect(classifyRefreshFailure(400, '')).toBe('unknown')
    expect(classifyRefreshFailure(500, 'invalid_grant')).toBe('unknown')
  })
  it('removes Google refresh tokens and sign-in codes', () => {
    const out = redact('token 1//0gAbcdefghijklmnopqrstuvwxyz and code 4/0AbcdefghijklmnopqrstuvwXYZ')
    expect(out).not.toMatch(/1\/\/0g|4\/0A/)
  })
  it('never says "No files were changed" once a backup was saved before a failed write', () => {
    const L = resultLines('BIOL', { result: 'error', rows: [], backup: { id: 'b', name: 'BIOL script backup', url: 'u' }, message: 'timeout' }, false)
    expect(L.map((l) => l.msg).join(' ')).not.toContain('No files were changed')
    expect(L.map((l) => l.msg).join(' ')).toContain('Run Check')
  })
})

import { githubMessage } from './googleMessages'
import { splitDetails } from '../../src/components/ErrorText'
describe('githubMessage', () => {
  it('blames the token, with steps, when a saved token gets a 404', () => {
    const m = githubMessage('o/private', 'finding the latest version', 404, '{"message":"Not Found"}', true)
    const { plain, details } = splitDetails(m)
    expect(plain).toMatch(/token saved in Initial setup cannot open o\/private/)
    expect(plain).toMatch(/Only select repositories/)
    expect(plain).not.toMatch(/Not Found|404/)
    expect(details).toMatch(/404/)
  })
  it('asks for a token when there is none', () => {
    expect(githubMessage('o/r', 'x', 404, '', false)).toMatch(/save a GitHub token/)
  })
})
