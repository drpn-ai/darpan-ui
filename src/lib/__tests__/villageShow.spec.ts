import { afterEach, describe, expect, it } from 'vitest'
import { beginShow, resetVillageShowsForTests, showPlaying } from '../villageShow'

afterEach(() => resetVillageShowsForTests())

describe('villageShow (DAR-UI-182: one show at a time)', () => {
  it('is on from beginShow until its end is called', () => {
    expect(showPlaying.value).toBe(false)
    const end = beginShow('scene')
    expect(showPlaying.value).toBe(true)
    end()
    expect(showPlaying.value).toBe(false)
  })

  it('stays on while any show is still playing', () => {
    const endScene = beginShow('scene')
    const endConfetti = beginShow('confetti')
    endConfetti()
    expect(showPlaying.value).toBe(true)
    endScene()
    expect(showPlaying.value).toBe(false)
  })

  it('ignores a second call to the same end', () => {
    const endA = beginShow('a')
    const endB = beginShow('b')
    endA()
    endA()
    expect(showPlaying.value).toBe(true)
    endB()
    expect(showPlaying.value).toBe(false)
  })
})
