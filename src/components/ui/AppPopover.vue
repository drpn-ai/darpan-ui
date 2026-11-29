<template>
  <!-- DAR-UI-166. The one anchored popup: a small dialog hanging beside its trigger, never over the thing it explains
       (help layers sit beside, not over). Not modal, so the page stays sharp. It owns the role and its label, Esc for the
       top dialog only, focus in on open and back to the trigger on close, a press outside, and the entrance, which scales
       from the trigger's side. The trigger is the `trigger` slot; bind its `attrs` on the control that opens it. -->
  <span ref="anchor" class="app-popover-anchor">
    <slot name="trigger" :attrs="triggerAttrs" />
    <Transition name="app-popover-pop">
      <div
        v-if="open"
        :id="dialogId"
        v-bind="$attrs"
        v-dialog-focus
        :class="['app-popover', `app-popover--${placement}`]"
        role="dialog"
        :aria-labelledby="labelledby"
        :aria-label="label"
      >
        <slot />
      </div>
    </Transition>
  </span>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useOutsidePress } from '../../composables/useOutsidePress'
import { vDialogFocus } from '../../directives/vDialogFocus'
import { openDialog } from '../../lib/dialogLayer'

defineOptions({ inheritAttrs: false })

/**
 * Where it hangs. `right` / `left` open beside the trigger and drop below it on a narrow screen; `below-start` /
 * `below-end` hang under it, lined up with its left or right edge.
 */
type AppPopoverPlacement = 'right' | 'left' | 'below-start' | 'below-end'

const props = withDefaults(defineProps<{
  open: boolean
  /** The id of a heading inside the popover. Give this or `label`. */
  labelledby?: string
  label?: string
  placement?: AppPopoverPlacement
}>(), { labelledby: undefined, label: undefined, placement: 'below-end' })

/** Esc, or a press outside the trigger and the popover. The trigger's own click is the caller's toggle. */
const emit = defineEmits<{ close: [] }>()

const anchor = ref<HTMLElement | null>(null)
const dialogId = `app-popover-${useId()}`

const triggerAttrs = computed(() => ({
  'aria-haspopup': 'dialog' as const,
  'aria-expanded': props.open ? 'true' as const : 'false' as const,
  'aria-controls': dialogId,
}))

let release: (() => void) | null = null
function requestClose(): void {
  emit('close')
}

watch(() => props.open, (open, wasOpen) => {
  if (open) {
    release = openDialog(requestClose, { modal: false })
    return
  }
  release?.()
  release = null
  // The popover stays in the page while it fades out, so the focus directive cannot see focus fall to the body; hand it
  // back to the trigger here, unless the person has already moved it elsewhere on the page.
  if (!wasOpen) return
  void nextTick(() => {
    const active = document.activeElement
    if (active && active !== document.body && !anchor.value?.contains(active)) return
    anchor.value?.querySelector<HTMLElement>(`[aria-controls="${dialogId}"]`)?.focus()
  })
}, { immediate: true })

onBeforeUnmount(() => release?.())

useOutsidePress(() => anchor.value, requestClose, () => props.open)
</script>

<style scoped>
.app-popover-anchor {
  position: relative;
  display: inline-flex;
}

.app-popover {
  position: absolute;
  z-index: 6;
  display: grid;
  width: min(20rem, calc(100vw - 2 * var(--space-4)));
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
  text-align: left;
}

/* Each placement scales from the side of its trigger (playbook: Motion). */
.app-popover--below-end {
  top: calc(100% + var(--space-1));
  right: 0;
  transform-origin: right top;
}

.app-popover--below-start {
  top: calc(100% + var(--space-1));
  left: 0;
  transform-origin: left top;
}

.app-popover--right {
  top: 0;
  left: calc(100% + var(--space-2));
  transform-origin: left top;
}

.app-popover--left {
  top: 0;
  right: calc(100% + var(--space-2));
  transform-origin: right top;
}

/* No room beside the trigger on a narrow screen: below it is the fallback, still never over it. */
@media (max-width: 768px) {
  .app-popover--right,
  .app-popover--left {
    top: calc(100% + var(--space-1));
    right: auto;
    left: 0;
    transform-origin: left top;
  }
}

.app-popover-pop-enter-active {
  transition: opacity var(--motion-base) var(--ease-out), transform var(--motion-base) var(--ease-out);
}

/* The exit is the shorter one. */
.app-popover-pop-leave-active {
  transition: opacity var(--motion-exit) var(--ease-out), transform var(--motion-exit) var(--ease-out);
}

.app-popover-pop-enter-from,
.app-popover-pop-leave-to {
  opacity: 0;
  transform: scale(var(--motion-enter-scale));
}
</style>
