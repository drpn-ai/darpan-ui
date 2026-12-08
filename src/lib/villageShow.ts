/**
 * DAR-UI-182. One show at a time in the winter village (Aditi 2026-12-08: "stop the snowman animation when another animation
 * is happening"). An occasion scene or the New Year confetti begins a show; while any show plays, the snowman's windy-hat
 * loop is off and he stands in its first frame, hat on. The snow keeps falling: it is the weather, not a show.
 */
import { computed, ref } from 'vue'

const playing = ref(new Set<symbol>())

export const showPlaying = computed(() => playing.value.size > 0)

/** Starts a show; the returned function ends it (a second call does nothing). */
export function beginShow(name: string): () => void {
  const id = Symbol(name)
  playing.value = new Set(playing.value).add(id)
  return () => {
    if (!playing.value.has(id)) return
    const next = new Set(playing.value)
    next.delete(id)
    playing.value = next
  }
}

export function resetVillageShowsForTests(): void {
  playing.value = new Set()
}
