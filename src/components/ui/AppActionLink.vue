<template>
  <RouterLink v-if="!disabled" :to="to" v-bind="$attrs" :data-needs="needs || undefined">
    <slot />
  </RouterLink>
  <a v-else v-bind="passThrough" role="link" aria-disabled="true" :data-needs="needs || undefined" @click.prevent>
    <slot />
  </a>
</template>

<script setup lang="ts">
// DAR-UI-173. A navigating action the role can't take stays on the page, disabled, never removed. Disabled, it is an
// anchor with no href (nothing to follow), the page's class, name and test id kept (so the mascot still resolves it), and
// the page's own click dropped. `needs` names the access the action asks for: run, edit or tenant-admin.
import { computed, useAttrs } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    to: RouteLocationRaw
    disabled?: boolean
    needs?: 'run' | 'edit' | 'tenant-admin' | ''
  }>(),
  { disabled: false, needs: '' },
)

const attrs = useAttrs()
const passThrough = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => !/^on[A-Z]/.test(key))))
</script>
