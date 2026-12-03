<template>
  <StaticPageFrame>
    <template #hero>
      <h1>{{ title }}</h1>
    </template>

    <SettingsRecordListSection
      v-bind="section"
      :tiles="tiles"
      :page-index="pageIndex"
      :page-count="pageCount"
      :loading="loading"
      :error="error"
      :can-create="permissionsStore.canManageConnections"
      :can-restore="permissionsStore.canManageConnections"
      action-needs="run"
      :create-route="createRoute"
      :show-archived="restore ? showArchived : null"
      :restore-error="restoreError"
      @update:page-index="goToPage"
      @update:show-archived="setShowArchived"
    />
  </StaticPageFrame>
</template>

<script setup lang="ts" generic="T extends { description?: string | null; isArchived?: string | null }, R extends PaginatedSettingsResponse">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import { ApiCallError } from '../../lib/api/client'
import { resolveRecordLabel } from '../../lib/utils/recordLabel'
import { useAuthStore } from '../../stores/auth'
import { usePermissionsStore } from '../../stores/permissions'
import { useReconciliationDraftStore } from '../../stores/reconciliationDraft'
import SettingsRecordListSection from './SettingsRecordListSection.vue'
import {
  useSettingsPagedList,
  type PaginatedSettingsResponse,
  type UseSettingsPagedListOptions,
} from './useSettingsPagedList'

/**
 * One connection system's saved records (NetSuite auth, HotWax, Shopify, SFTP): a paged tile list of the active
 * tenant's rows, each opening its own page, with a create action, disabled for those who can't manage connections
 * (saving one needs run access, DAR-BE-292; DAR-UI-173). A system's
 * page supplies only what differs: names, the list read, the record route and the test ids.
 *
 * DAR-BE-420: a page that passes restore gets Show archived, which lists the binned records too; a binned one opens no
 * page and offers Restore, disabled for those who can't manage connections.
 */
const props = defineProps<{
  /** The hero, and the label the workflow origin carries back. */
  title: string
  /** Where a workflow returns when this page has no full path. */
  listPath: string
  /** The section's static props: heading, pager label and test ids, loading noun, empty title, create label. */
  section: {
    title: string
    pagerAriaLabel: string
    previousTestId: string
    nextTestId: string
    loadingNoun: string
    emptyTitle: string
    listTestId: string
    tileTestId: string
    createLabel: string
    createTestId: string
    emptyCreateTestId: string
  }
  createRoute: RouteLocationRaw
  list: Omit<UseSettingsPagedListOptions<T, R>, 'activeTenantUserGroupId'>
  idOf: (row: T) => string
  recordRoute: (id: string) => RouteLocationRaw
  /** DAR-BE-420: brings a binned record back; passing it turns on Show archived. */
  restore?: (id: string) => Promise<unknown>
}>()

const route = useRoute()
const authStore = useAuthStore()
const permissionsStore = usePermissionsStore()
const draftStore = useReconciliationDraftStore()

const showArchived = ref(false)
const restoringId = ref<string | null>(null)
const restoreError = ref<string | null>(null)

const { rows, pageIndex, pageCount, loading, error, load, goToPage, dispose } = useSettingsPagedList<T, R>({
  ...props.list,
  activeTenantUserGroupId: () => authStore.sessionInfo?.activeTenantUserGroupId ?? null,
  includeArchived: () => showArchived.value,
})

const tiles = computed(() => rows.value.map((row) => {
  const id = props.idOf(row)
  const label = resolveRecordLabel({ description: row.description, fallbackId: id })
  if (row.isArchived === 'Y') {
    return {
      key: id,
      label,
      to: props.listPath,
      archived: true,
      onRestore: props.restore ? () => void restoreRow(id) : undefined,
      restoring: restoringId.value === id,
    }
  }
  return { key: id, label, to: props.recordRoute(id) }
}))

function setShowArchived(value: boolean): void {
  showArchived.value = value
  restoreError.value = null
  pageIndex.value = 0
  void load()
}

async function restoreRow(id: string): Promise<void> {
  if (!props.restore || !permissionsStore.canManageConnections || restoringId.value) return
  restoringId.value = id
  restoreError.value = null
  try {
    await props.restore(id)
    await load()
  } catch (failure) {
    restoreError.value = failure instanceof ApiCallError ? failure.message : 'That one would not come back. It is still in the bin.'
  } finally {
    restoringId.value = null
  }
}

onMounted(() => {
  draftStore.setWorkflowOrigin(props.title, route.fullPath || props.listPath)
  void load()
})

onBeforeUnmount(dispose)
</script>
