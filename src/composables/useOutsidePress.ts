import { onBeforeUnmount, onMounted } from 'vue'

/**
 * A press outside `inside()` while `isOpen()` calls `onOutside` (S99-119: AuditPopover, RuleSetBoard's popovers and
 * useInlineSelect each drew this themselves). With no element yet, every press counts as outside. Listens on the
 * document from mount to unmount, so call it in setup. `pointerdown` by default; useInlineSelect keeps `mousedown`,
 * which a touch sends only after the finger lifts.
 */
export function useOutsidePress(
  inside: () => HTMLElement | null | undefined,
  onOutside: () => void,
  isOpen: () => boolean,
  options: { event?: 'pointerdown' | 'mousedown' } = {},
): void {
  const event = options.event ?? 'pointerdown'

  function onPress(press: Event): void {
    if (!isOpen() || !(press.target instanceof Node)) return
    if (inside()?.contains(press.target)) return
    onOutside()
  }

  onMounted(() => document.addEventListener(event, onPress))
  onBeforeUnmount(() => document.removeEventListener(event, onPress))
}
