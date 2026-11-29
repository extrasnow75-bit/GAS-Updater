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
