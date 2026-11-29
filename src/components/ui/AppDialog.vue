<template>
  <!-- DAR-UI-166. The one centred popup. It goes to <body>, so it is never inside the StaticPageFrame it blurs, and it owns
       what every popup used to draw for itself: the role and its label, Esc for the top dialog only, focus in on open and
       back to the opener on close, a press outside the panel, the page blur and the entrance. The panel is the slot
       (`<section class="popup-workflow-modal workflow-panel">`), so each popup keeps its own header, body and test ids.
       Attributes (a data-testid, a class) land on the overlay, where role and labelling sit. -->
  <Teleport to="body" :disabled="dialogPlacement.inPlace">
    <div
      v-bind="$attrs"
      v-dialog-focus
      class="popup-workflow-overlay app-dialog"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="labelledby"
      :aria-label="label"
      @pointerdown.self="pressOutside"
    >
      <slot />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { vDialogFocus } from '../../directives/vDialogFocus'
import { dialogPlacement, openDialog } from '../../lib/dialogLayer'

defineOptions({ inheritAttrs: false })

defineProps<{
  /** The id of the popup's own heading. Give this or `label`. */
  labelledby?: string
  /** The dialog's name when it has no heading to point at. */
  label?: string
}>()

/** Esc, or a press outside the panel. A press that starts inside (selecting text in a field) and ends outside is not one. */
const emit = defineEmits<{ close: [] }>()

// preventDefault keeps the browser's mousedown that follows from focusing the page under the wash once the overlay is
// gone, which would undo vDialogFocus handing focus back to the opener. A press inside the panel is left alone.
function pressOutside(event: PointerEvent): void {
  event.preventDefault()
  emit('close')
}

let release: (() => void) | null = null
onMounted(() => {
  release = openDialog(() => emit('close'), { modal: true })
})
onBeforeUnmount(() => release?.())
</script>

<style scoped>
/* Motion confirms (playbook: Motion): the wash fades in and the panel settles from just under full size, centred, over
   the entrance tokens. No exit motion: Esc is a keyboard action, and those stay instant. */
.app-dialog {
  animation: app-dialog-fade var(--motion-base) var(--ease-out);
}

.app-dialog > :slotted(*) {
  animation: app-dialog-settle var(--motion-base) var(--ease-out);
}

@keyframes app-dialog-fade {
  from {
    opacity: 0;
  }
}

@keyframes app-dialog-settle {
  from {
    transform: scale(var(--motion-enter-scale));
  }
}
</style>
