<template>
  <StaticPageFrame>
    <template #hero>
      <h1>Insights</h1>
    </template>

    <LoadingState v-if="loading" noun="insights" />
    <InlineValidation v-else-if="pageError" tone="error" :message="pageError" />
    <p v-else-if="queries.length === 0" class="section-note" data-testid="queries-empty">No insights yet.</p>

    <template v-if="queries.length > 0">
      <!-- No test id: one would add a mascot route anchor, and the seed with it. -->
      <InlineValidation v-if="pinError" tone="error" :message="pinError" />
      <StaticPageSection title="Pinned Insights">
        <div class="static-page-drop-zone" data-testid="pinned-queries" @dragover.prevent @drop="handleDrop('pinned', $event)">
          <div v-if="pinnedQueries.length > 0" class="static-page-tile-grid">
            <StaticPageTile
              v-for="query in pinnedQueries"
              :key="query.tenantQueryId"
              :data-query-id="query.tenantQueryId"
              :to="queryRoute(query.tenantQueryId)"
              :title="query.queryName"
              :draggable="true"
              @dragstart="handleDragStart(query.tenantQueryId, $event)"
            />
          </div>
          <div v-else class="static-page-drop-hint" data-testid="pinned-empty-state">drag and drop insights to pin</div>
        </div>
      </StaticPageSection>

      <StaticPageSection v-for="group in queryGroups" :key="group.key" :title="group.title">
        <div class="static-page-drop-zone" :data-testid="`query-group-${group.key}`" @dragover.prevent @drop="handleDrop('other', $event)">
          <div class="static-page-tile-grid">
            <StaticPageTile
              v-for="query in group.visible"
              :key="query.tenantQueryId"
              :data-query-id="query.tenantQueryId"
              :to="queryRoute(query.tenantQueryId)"
              :title="query.queryName"
              :draggable="true"
              @dragstart="handleDragStart(query.tenantQueryId, $event)"
            />
            <button
              v-if="group.hidden > 0"
              type="button"
              class="static-page-control-tile"
              :data-testid="`query-group-${group.key}-more`"
              @click="expandedGroupKeys.add(group.key)"
            >
              {{ group.hidden }} more
            </button>
          </div>
        </div>
      </StaticPageSection>
    </template>

    <div class="action-row">
      <AppActionLink
        class="static-page-action-tile"
        data-testid="query-new"
        :to="{ name: 'settings-tenant-script-new' }"
        :disabled="!canEdit"
        needs="edit"
      >
        New insight
      </AppActionLink>
    </div>
  </StaticPageFrame>
</template>

<script setup lang="ts">
// DAR-UI-138. /queries laid out like the Dashboard (HomePage): the user's Pinned Insights as a drop zone, then the rest as
// name-only tiles grouped by what they read. Pins are per user and per tenant; dragging saves them, reverting on failure.
import { computed, onMounted, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import AppActionLink from '../../components/ui/AppActionLink.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import StaticPageSection from '../../components/ui/StaticPageSection.vue'
import StaticPageTile from '../../components/ui/StaticPageTile.vue'
import { scriptFacade } from '../../lib/api/facade'
import { errorMessage } from '../../lib/api/client'
import { tenantQueries } from '../../lib/api/queries'
import { cachedRead } from '../../lib/api/readCache'
import type { TenantQuery } from '../../lib/api/scriptTypes'
import { usePermissionsStore } from '../../stores/permissions'

const permissionsStore = usePermissionsStore()
const canEdit = computed(() => permissionsStore.canEditTenantSettings)

const queries = ref<TenantQuery[]>([])
const pinnedQueryIds = ref<string[]>([])
const expandedGroupKeys = ref<Set<string>>(new Set())
const loading = ref(false)
const pageError = ref('')
const pinError = ref('')

// In page order. A query lands by its first input's source; no read, or one this page does not know, is script only.
// An audit's findings and its morning report (auditReport) are both audit insights.
const READ_GROUPS = [
  { key: 'audit-findings', sources: ['auditFindings', 'auditReport'], title: 'Audit insights' },
  { key: 'run-results', sources: ['runResult'], title: 'Run results' },
  { key: 'kept-records', sources: ['dataset'], title: 'Kept records' },
  { key: 'script-only', sources: [], title: 'Script only' },
] as const
const SCRIPT_ONLY = READ_GROUPS[3]

const GROUP_TILE_LIMIT = 6

function readSource(readSpecJson: string | null): string | null {
  if (!readSpecJson) return null
  try {
    const source = (JSON.parse(readSpecJson) as { inputs?: Array<{ source?: unknown }> } | null)?.inputs?.[0]?.source
    return typeof source === 'string' ? source : null
  } catch {
    return null
  }
}

function queryRoute(tenantQueryId: string): RouteLocationRaw {
  return { name: 'settings-tenant-script', params: { tenantScriptId: tenantQueryId } }
}

const pinnedQueries = computed<TenantQuery[]>(() => {
  const byId = new Map(queries.value.map((query) => [query.tenantQueryId, query]))
  return pinnedQueryIds.value
    .map((tenantQueryId) => byId.get(tenantQueryId) ?? null)
    .filter((query): query is TenantQuery => query !== null)
})

const queryGroups = computed(() => {
  const pinned = new Set(pinnedQueryIds.value)
  const byKey = new Map<string, TenantQuery[]>()
  queries.value
    .filter((query) => !pinned.has(query.tenantQueryId))
    .forEach((query) => {
      const source = readSource(query.readSpecJson)
      const key = (READ_GROUPS.find((group) => source !== null && (group.sources as readonly string[]).includes(source)) ?? SCRIPT_ONLY).key
      byKey.set(key, [...(byKey.get(key) ?? []), query])
    })
  return READ_GROUPS
    .filter((group) => byKey.has(group.key))
    .map((group) => {
      const cards = byKey.get(group.key)!
      const visible = expandedGroupKeys.value.has(group.key) ? cards : cards.slice(0, GROUP_TILE_LIMIT)
      // The count rides in the heading, as on the Dashboard.
      return { key: group.key, title: `${group.title} · ${cards.length}`, visible, hidden: cards.length - visible.length }
    })
})

function handleDragStart(tenantQueryId: string, event: DragEvent): void {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', tenantQueryId)
}

async function savePins(nextPinnedQueryIds: string[], previousPinnedQueryIds: string[]): Promise<void> {
  pinnedQueryIds.value = nextPinnedQueryIds
  pinError.value = ''
  try {
    const response = await scriptFacade.saveTenantQueryPins({ pinnedQueryIds: nextPinnedQueryIds })
    pinnedQueryIds.value = response.pinnedQueryIds ?? nextPinnedQueryIds
  } catch (error) {
    pinnedQueryIds.value = previousPinnedQueryIds
    pinError.value = errorMessage(error, 'Could not save the pins.')
  }
}

async function handleDrop(target: 'pinned' | 'other', event: DragEvent): Promise<void> {
  const droppedId = event.dataTransfer?.getData('text/plain')?.trim()
  if (!droppedId || !queries.value.some((query) => query.tenantQueryId === droppedId)) return

  const previousPinnedQueryIds = [...pinnedQueryIds.value]
  const rest = pinnedQueryIds.value.filter((tenantQueryId) => tenantQueryId !== droppedId)
  await savePins(target === 'pinned' ? [...rest, droppedId] : rest, previousPinnedQueryIds)
}

async function load(): Promise<void> {
  loading.value = true
  pageError.value = ''
  try {
    // DAR-UI-170: a revisit draws the last copy at once, then the fresh answer.
    await cachedRead(tenantQueries.key, () => tenantQueries.fetch(), (listed) => {
      queries.value = listed.queries ?? []
      pinnedQueryIds.value = listed.pinnedQueryIds ?? []
      loading.value = false
    })
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    pageError.value = errorMessage(error, 'Could not load the insights.')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})
</script>
