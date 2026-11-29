import { computed, shallowReactive } from 'vue'

/**
 * DAR-UI-166. Every open AppDialog and AppPopover, in the order they opened, so one document listener can give Esc to
 * the top one only, and the app shell can blur the page while any modal is open (App.vue reads `isModalOpen`).
 *
 * The listener sits on the document, below any control that handles Esc itself: an open select menu or an inline title
 * edit calls preventDefault, and the dialog then leaves that key alone. App.vue's window listener runs after this one
 * and sees the key already taken, so Esc in a popup never also leaves a workflow.
 */
interface DialogEntry {
  close: () => void
  modal: boolean
}

const stack = shallowReactive<DialogEntry[]>([])

export const isModalOpen = computed(() => stack.some((entry) => entry.modal))

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const top = stack[stack.length - 1]
  if (!top) return
  event.preventDefault()
  top.close()
}

/** Puts a dialog on the layer; the returned function takes it off. */
export function openDialog(close: () => void, { modal }: { modal: boolean }): () => void {
  const entry: DialogEntry = { close, modal }
  stack.push(entry)
  if (stack.length === 1) document.addEventListener('keydown', onKeydown)
  return () => {
    const index = stack.indexOf(entry)
    if (index === -1) return
    stack.splice(index, 1)
    if (stack.length === 0) document.removeEventListener('keydown', onKeydown)
  }
}

/**
 * Where AppDialog renders. Specs set `inPlace` (src/test/setup.ts) so a page's own wrapper finds its popup: Vue Test
 * Utils' teleport stub (built-in or custom) remounts a popup's contents on every update, resetting their state, while a
 * disabled Teleport renders in place and keeps it. AppDialog.spec turns it off to prove the popup lands on <body>.
 */
export const dialogPlacement = { inPlace: false }

/** Empties the layer between specs (a spec that never unmounts its dialog would leave Esc bound for the next). */
export function resetDialogLayerForTests(): void {
  stack.splice(0)
  document.removeEventListener('keydown', onKeydown)
}
