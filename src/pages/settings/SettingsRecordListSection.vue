<template>
  <StaticPageSection :title="title">
    <AppListPager
      :page-index="pageIndex"
      :page-count="pageCount"
      :aria-label="pagerAriaLabel"
      :previous-test-id="previousTestId"
      :next-test-id="nextTestId"
      @update:page-index="emit('update:pageIndex', $event)"
    />

    <div v-if="showArchived !== null" class="settings-archived-row">
      <span v-explain="'connectionBin'" class="workflow-context-label">Show archived</span>
      <AppToggleSwitch
        :model-value="showArchived"
        label="Show archived"
        :test-id="showArchivedTestId"
        @update:model-value="emit('update:showArchived', $event)"
      />
    </div>
    <InlineValidation v-if="restoreError" tone="error" :message="restoreError" />

    <LoadingState v-if="loading" :noun="loadingNoun" />
    <InlineValidation v-else-if="error" tone="error" :message="error" />
    <EmptyState v-else-if="tiles.length === 0" :title="emptyTitle" />

    <div
      v-else
      class="static-page-tile-grid static-page-record-grid static-page-record-grid--fixed"
      :data-testid="listTestId"
    >
      <template v-for="tile in tiles" :key="tile.key">
        <!-- DAR-BE-420: a binned record has no page to open; Restore brings it back. -->
        <div
          v-if="tile.archived"
          class="static-page-tile static-page-record-tile settings-record-tile--archived"
          :data-testid="archivedTileTestId"
        >
          <span class="static-page-tile-title">{{ tile.label }}</span>
          <button
            v-if="tile.onRestore"
            type="button"
            class="ghost-btn"
            aria-label="Restore connection"
            data-testid="settings-restore-action"
            :disabled="tile.restoring"
            @click="tile.onRestore()"
          >
            Restore
          </button>
        </div>
        <RouterLink
          v-else
          :to="tile.to"
          class="static-page-tile static-page-record-tile"
          :data-testid="tileTestId"
          @click="tile.onClick?.()"
        >
          <span class="static-page-tile-title">{{ tile.label }}</span>
        </RouterLink>
      </template>
    </div>

    <RouterLink
      v-if="showEmptyCreateAction"
      :to="createRouteTarget"
      class="static-page-action-tile static-page-action-tile--inline"
      :data-testid="emptyCreateTestId"
    >
      {{ createLabel }}
    </RouterLink>
  </StaticPageSection>

  <RouterLink
    v-if="showCreateAction"
    :to="createRouteTarget"
    class="static-page-action-tile static-page-create-action"
    :data-testid="createTestId"
  >
    {{ createLabel }}
  </RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import AppListPager from '../../components/ui/AppListPager.vue'
import AppToggleSwitch from '../../components/ui/AppToggleSwitch.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import StaticPageSection from '../../components/ui/StaticPageSection.vue'

export interface SettingsRecordTile {
  key: string
  label: string
  to: RouteLocationRaw
  onClick?: () => void
  /** DAR-BE-420: in the bin: shown without a link, with Restore when the viewer may restore. */
  archived?: boolean
  onRestore?: () => void
  restoring?: boolean
}

const props = withDefaults(defineProps<{
  title: string
  tiles: SettingsRecordTile[]
  pageIndex: number
  pageCount: number
  pagerAriaLabel: string
  previousTestId: string
  nextTestId: string
  loading: boolean
  loadingNoun: string
  error: string | null
  emptyTitle: string
  listTestId: string
  tileTestId: string
  canCreate?: boolean
  createRoute?: RouteLocationRaw | null
  createLabel?: string
  createTestId?: string
  emptyCreateTestId?: string
  /** DAR-BE-420: the Show archived switch's state; null hides the switch. */
  showArchived?: boolean | null
  showArchivedTestId?: string
  archivedTileTestId?: string
  restoreError?: string | null
}>(), {
  canCreate: false,
  createRoute: null,
  createLabel: 'Create',
  createTestId: 'settings-create-action',
  emptyCreateTestId: 'settings-empty-create-action',
  showArchived: null,
  showArchivedTestId: 'settings-show-archived',
  archivedTileTestId: 'settings-archived-tile',
  restoreError: null,
})

const emit = defineEmits<{
  'update:pageIndex': [pageIndex: number]
  'update:showArchived': [showArchived: boolean]
}>()

const hasCreateRoute = computed(() => Boolean(props.createRoute))
const createRouteTarget = computed<RouteLocationRaw>(() => props.createRoute ?? '#')
const showEmptyCreateAction = computed(
  () => props.canCreate && hasCreateRoute.value && props.tiles.length === 0 && !props.loading && !props.error,
)
const showCreateAction = computed(() => props.canCreate && hasCreateRoute.value && props.tiles.length > 0)
</script>

<style scoped>
.settings-archived-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2, 0.5rem);
}

.settings-record-tile--archived {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2, 0.5rem);
  opacity: 0.72;
}
</style>
