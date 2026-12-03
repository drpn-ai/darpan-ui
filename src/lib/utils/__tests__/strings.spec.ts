import { describe, expect, it } from 'vitest'
import { countLabel, isEmailAddress } from '../strings'

describe('countLabel', () => {
  it('uses the singular only for exactly one', () => {
    expect(countLabel(1, 'space')).toBe('1 space')
    expect(countLabel(0, 'space')).toBe('0 spaces')
    expect(countLabel(2, 'entry', 'entries')).toBe('2 entries')
  })
})

describe('isEmailAddress', () => {
  it('takes an address and refuses what only looks like one', () => {
    expect(isEmailAddress('ops@malbon.example')).toBe(true)
    expect(isEmailAddress('ops@malbon')).toBe(false)
    expect(isEmailAddress('ops @malbon.example')).toBe(false)
    expect(isEmailAddress('malbon.example')).toBe(false)
    expect(isEmailAddress('')).toBe(false)
  })
})
