<template>
  <!-- DAR-OPS-029 U05b. An icon on a finding that opens a small dialog hanging from it: the acknowledgement and the feedback
       popovers. On AppPopover (DAR-UI-166), which owns the role and label, Esc for the top dialog only, focus in (the
       caller's `autofocus` box) and back to this trigger, a press outside and the entrance from the trigger's corner. -->
  <AppPopover
    :open="open"
    :label="dialogLabel"
    :data-testid="dialogTestId"
    :style="width ? { width: `min(${width}, calc(100vw - 2 * var(--space-4)))` } : undefined"
    @close="emit('close')"
  >
    <template #trigger="{ attrs }">
      <button
        ref="trigger"
        type="button"
        class="app-icon-action audit-popover-trigger"
        :aria-label="label"
        :title="label"
        :data-testid="testId"
        v-bind="attrs"
        @click="emit('toggle')"
      >
        <AppIcon :name="icon" />
        <slot name="badge" />
      </button>
    </template>
    <slot />
  </AppPopover>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'
import AppPopover from '../ui/AppPopover.vue'
import type { IconName } from '../../lib/icons'

defineProps<{
  open: boolean
  /** The trigger's words (aria-label and title). */
  label: string
  icon: IconName
  testId: string
  dialogLabel: string
  dialogTestId: string
  /** A width other than AppPopover's 20rem, held inside a phone's window. */
  width?: string
}>()

const emit = defineEmits<{ toggle: []; close: [] }>()

const trigger = ref<HTMLButtonElement | null>(null)

defineExpose({ focus: () => trigger.value?.focus() })
</script>

<style scoped>
.audit-popover-trigger {
  position: relative;
}
</style>
