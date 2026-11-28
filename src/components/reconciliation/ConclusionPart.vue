<template>
  <!-- S99-115: one part of a conclusion row (name, explains, asks, shows as, fix): read as a plain row you press to edit,
       or, while editing, the key, the page's control (slot "edit") and Done. The frame is .app-plain-row (style.css);
       the layout is the page's (.concl-part*): the root takes the page's scope, and the page reaches the key and Done
       with :deep. Test ids come in as props so
       the page source still names them (mascotRouteAnchors reads them there). -->
  <div v-if="editing" class="concl-part concl-part--edit app-plain-row" :data-testid="editTestId">
    <span class="concl-part__key">{{ label }}</span>
    <slot name="edit" />
    <button
      type="button"
      class="app-icon-action concl-part__done"
      aria-label="Done with this line"
      title="Done with this line"
      :disabled="saving"
      @click="emit('done')"
    >
      <AppIcon name="check" />
    </button>
  </div>
  <button
    v-else
    type="button"
    class="concl-part app-plain-row"
    :aria-label="fieldLabel"
    :disabled="saving"
    :data-testid="fieldTestId"
    @click="emit('edit')"
  >
    <span class="concl-part__key">{{ label }}</span>
    <slot />
  </button>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{
  label: string
  /** The pressable row's accessible name ("Change the question: …"). */
  fieldLabel: string
  editing: boolean
  saving: boolean
  editTestId: string
  fieldTestId: string
}>()

const emit = defineEmits<{ edit: []; done: [] }>()
</script>
