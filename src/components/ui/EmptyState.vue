<template>
  <div :class="['empty-state', { 'empty-state--cta': isCentered }]">
    <span v-if="icon" class="empty-state__icon" aria-hidden="true"><AppIcon :name="icon" /></span>
    <h3>{{ title }}</h3>
    <p v-if="description">
      {{ description }}
    </p>
    <AppActionLink
      v-if="action?.to"
      class="empty-state__action"
      :to="action.to"
      :disabled="action.disabled"
      :needs="action.needs"
    >
      {{ action.label }}
    </AppActionLink>
    <a v-else-if="action?.href" class="empty-state__action" :href="action.href">{{ action.label }}</a>
    <button
      v-else-if="action"
      class="empty-state__action"
      type="button"
      :disabled="action.disabled"
      :data-needs="action.needs || undefined"
      @click="action.onClick"
    >
      {{ action.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import AppActionLink from './AppActionLink.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  title: string
  description?: string
  icon?: 'inbox'
  // DAR-UI-173: `disabled` + `needs` keep an action the role can't take on the page instead of dropping it.
  action?: {
    label: string
    to?: RouteLocationRaw
    href?: string
    onClick?: () => void
    disabled?: boolean
    needs?: 'run' | 'edit' | 'tenant-admin'
  }
}>()

// Keep the plain left-aligned block for existing usages; only opt into the
// centered anatomy (matching ErrorState) when there is an icon or a CTA to show.
const isCentered = computed(() => Boolean(props.icon || props.action))
</script>

<style scoped>
/* Base `.empty-state` (dashed border, left-aligned) lives in global style.css.
   This modifier layers on the shared centered anatomy without restyling the
   plain usages. */
.empty-state--cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-5);
  text-align: center;
}

.empty-state__action:disabled,
.empty-state__action[aria-disabled='true'] {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
