import { describe, expect, it } from 'vitest'
import { binNotice } from '../useBinWindow'

/** DAR-BE-420: the delete confirmation names the tenant's bin window, in the page voice, never a hard-coded one. */
describe('binNotice', () => {
  it('names the window it is given', () => {
    expect(binNotice(14)).toBe('Moves to the bin for 14 days.')
    expect(binNotice(30)).toBe('Moves to the bin for 30 days.')
    expect(binNotice(1)).toBe('Moves to the bin for 1 day.')
  })

  it('says Restore is the way back when the tenant keeps its bin forever', () => {
    expect(binNotice(null)).toBe('Moves to the bin until restored.')
  })

  it('still says where it goes when the window could not be read', () => {
    expect(binNotice(undefined)).toBe('Moves to the bin.')
  })
})
