<template>
  <div ref="root" class="workflow-context-block" data-testid="shared-with-block">
    <span class="workflow-context-label">Shared with</span>

    <InlineValidation v-if="error" tone="error" :message="error" data-testid="shared-with-error" />

    <div v-if="sharing" class="workflow-choice-grid" data-testid="shared-with-list">
      <span class="shared-with-chip shared-with-chip--owner" data-testid="shared-with-owner">
        {{ ownerLabel }}
        <span class="shared-with-chip-note">owner</span>
      </span>

      <template v-for="entry in chipEntries" :key="entry.tenantUserGroupId">
        <span
          v-if="entry.removed"
          class="shared-with-chip shared-with-chip--undo"
          data-testid="shared-with-undo-slot"
        >
          {{ entry.label }} removed
          <button
            type="button"
            class="shared-with-chip-action shared-with-chip-action--undo"
            data-testid="shared-with-undo"
            :disabled="granting"
            @click="undoRemove(entry.tenantUserGroupId)"
            @focus="pauseUndoTimer(entry.tenantUserGroupId)"
            @blur="resumeUndoTimer(entry.tenantUserGroupId)"
          >
            undo
          </button>
        </span>

        <span v-else class="shared-with-chip" data-testid="shared-with-peer">
          {{ entry.label }}
          <button
            v-if="serverAllowsManage"
            type="button"
            class="shared-with-chip-action"
            data-testid="shared-with-remove"
            :aria-label="`Remove ${entry.label}`"
            :disabled="!roleCanManage || revokingTenantId === entry.tenantUserGroupId"
            data-needs="tenant-admin"
            @click="removePeer(entry.tenantUserGroupId, entry.label)"
          >
            <AppIcon name="close" />
          </button>
        </span>
      </template>

      <template v-if="serverAllowsManage && availableTenantOptions.length > 0">
        <AppSelect
          v-if="picking"
          :model-value="''"
          :options="availableTenantOptions"
          placeholder="Select a tenant"
          :disabled="!roleCanManage || granting"
          test-id="shared-with-tenant-select"
          @update:model-value="grantAccess"
        />
        <button
          v-else
          type="button"
          class="shared-with-chip shared-with-chip--add"
          data-testid="shared-with-add-chip"
          :disabled="!roleCanManage"
          data-needs="tenant-admin"
          @click="openPicker"
        >
          + Add tenant
        </button>
      </template>
    </div>

    <p class="sr-only" aria-live="polite" data-testid="shared-with-live">{{ liveMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ApiCallError, isAbortError } from '../../lib/api/client'
import { settingsFacade } from '../../lib/api/facade'
import type { ConfigSharing, ConfigSharingMember } from '../../lib/api/types'
import type { SharedConfigType } from '../../lib/sharedConfig'
import { useAuthStore } from '../../stores/auth'
import { usePermissionsStore } from '../../stores/permissions'
import AppIcon from '../ui/AppIcon.vue'
import AppSelect, { type AppSelectOption } from '../ui/AppSelect.vue'
import InlineValidation from '../ui/InlineValidation.vue'

const props = defineProps<{
  configType: SharedConfigType
  configId: string
}>()

const emit = defineEmits<{ changed: [] }>()

const authStore = useAuthStore()
const permissionsStore = usePermissionsStore()

/** How long a revoked tenant stays recoverable. Revoke has already committed by then; see undoRemove. */
const UNDO_WINDOW_MS = 8000

type RemovedSlot = { tenantUserGroupId: string; label: string; index: number }
type ChipEntry = { tenantUserGroupId: string; label: string; removed: boolean }

const root = ref<HTMLElement | null>(null)
const sharing = ref<ConfigSharing | null>(null)
const error = ref<string | null>(null)
const liveMessage = ref('')
const picking = ref(false)
const granting = ref(false)
const revokingTenantId = ref<string | null>(null)
const removedSlots = ref<RemovedSlot[]>([])

let loadController: AbortController | null = null
let mutationController: AbortController | null = null

// One entry per live undo slot. Kept outside `removedSlots` because a timer handle is not render
// state, and putting it in a ref would make every tick a reactive write.
const undoTimers = new Map<string, { handle: ReturnType<typeof setTimeout>; remaining: number; startedAt: number }>()

// Double gate, deliberately: `sharing.canManage` is the backend's own two-sided tenant-admin
// check for THIS config, but `canManageConfigSharing` is whether the signed-in user is a tenant
// admin of the ACTIVE tenant at all. A DARPAN_COMPANY_EDITOR must never use grant/revoke controls
// just because the backend would have allowed the active tenant to manage this particular row.
// DAR-UI-173: the backend's answer decides whether the controls show; the role only disables them.
const serverAllowsManage = computed(() => sharing.value?.canManage === true)
const roleCanManage = computed(() => permissionsStore.canManageConfigSharing)
const canManageThisConfig = computed(() => roleCanManage.value && serverAllowsManage.value)

const peers = computed<ConfigSharingMember[]>(() => sharing.value?.memberTenantLabels ?? [])
const ownerLabel = computed(
  () => sharing.value?.ownerTenantLabel || sharing.value?.ownerTenantUserGroupId || 'Owning tenant',
)

// A revoked tenant is gone from `peers` the moment the reload settles, so its undo slot is spliced
// back in at the index it occupied. Without the index the slot would jump to the end of the row and
// the "in place" part of the gesture would be lost.
const chipEntries = computed<ChipEntry[]>(() => {
  const entries: ChipEntry[] = peers.value.map((peer) => ({
    tenantUserGroupId: peer.tenantUserGroupId,
    label: peer.label || peer.tenantUserGroupId,
    removed: false,
  }))

  for (const slot of removedSlots.value) {
    entries.splice(Math.min(slot.index, entries.length), 0, {
      tenantUserGroupId: slot.tenantUserGroupId,
      label: slot.label,
      removed: true,
    })
  }

  return entries
})

const availableTenantOptions = computed<AppSelectOption[]>(() => {
  const taken = new Set<string>()
  if (sharing.value?.ownerTenantUserGroupId) taken.add(sharing.value.ownerTenantUserGroupId)
  for (const peer of peers.value) taken.add(peer.tenantUserGroupId)
  for (const slot of removedSlots.value) taken.add(slot.tenantUserGroupId)

  return (authStore.sessionInfo?.availableTenants ?? [])
    .filter((tenant) => !taken.has(tenant.userGroupId))
    .map((tenant) => ({ value: tenant.userGroupId, label: tenant.label || tenant.userGroupId }))
})

function clearUndoTimer(tenantUserGroupId: string): void {
  const timer = undoTimers.get(tenantUserGroupId)
  if (!timer) return
  clearTimeout(timer.handle)
  undoTimers.delete(tenantUserGroupId)
}

function dropSlot(tenantUserGroupId: string): void {
  clearUndoTimer(tenantUserGroupId)
  removedSlots.value = removedSlots.value.filter((slot) => slot.tenantUserGroupId !== tenantUserGroupId)
}

function startUndoTimer(tenantUserGroupId: string, remaining: number): void {
  clearUndoTimer(tenantUserGroupId)
  undoTimers.set(tenantUserGroupId, {
    handle: setTimeout(() => dropSlot(tenantUserGroupId), remaining),
    remaining,
    startedAt: Date.now(),
  })
}

// Focus pauses the countdown: a keyboard user tabbing toward the undo control must not watch it
// disappear out from under them mid-traversal.
function pauseUndoTimer(tenantUserGroupId: string): void {
  const timer = undoTimers.get(tenantUserGroupId)
  if (!timer) return
  clearTimeout(timer.handle)
  timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt))
}

function resumeUndoTimer(tenantUserGroupId: string): void {
  const timer = undoTimers.get(tenantUserGroupId)
  if (!timer) return
  startUndoTimer(tenantUserGroupId, timer.remaining)
}

async function openPicker(): Promise<void> {
  if (!canManageThisConfig.value) return
  picking.value = true
  await nextTick()
  const trigger = root.value?.querySelector<HTMLElement>('[data-testid="shared-with-tenant-select"]')
  trigger?.click()
}

async function load(): Promise<void> {
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller

  error.value = null
  try {
    const response = await settingsFacade.listConfigTenantAccess({
      configTypeEnumId: props.configType,
      configId: props.configId,
    }, controller.signal)
    if (controller.signal.aborted) return
    sharing.value = response.sharing ?? null
    if (!response.ok) {
      error.value = response.errors?.[0] ?? 'Sharing state refuses to share itself.'
    }
  } catch (loadError) {
    if (controller.signal.aborted || isAbortError(loadError)) return
    error.value = loadError instanceof ApiCallError ? loadError.message : 'Sharing state refuses to share itself.'
  } finally {
    if (loadController === controller) loadController = null
  }
}

/**
 * Grants the tenant access to this config, for a pick and for an undo alike: the refusal's sentence (or `fallback`
 * when it gives none), '' once granted. A thrown failure is the caller's to show.
 */
async function grantTo(targetTenantUserGroupId: string, signal: AbortSignal, fallback: string): Promise<string> {
  const response = await settingsFacade.grantConfigTenantAccess({
    configTypeEnumId: props.configType,
    configId: props.configId,
    targetTenantUserGroupId,
  }, signal)
  return !response.ok || (response.errors?.length ?? 0) > 0 ? response.errors?.[0] ?? fallback : ''
}

async function grantAccess(targetTenantUserGroupId: string): Promise<void> {
  if (!canManageThisConfig.value || !targetTenantUserGroupId || granting.value) return

  mutationController?.abort()
  const controller = new AbortController()
  mutationController = controller

  granting.value = true
  error.value = null
  try {
    const refusal = await grantTo(targetTenantUserGroupId, controller.signal, 'The configuration got shy about sharing. Not shared.')
    if (controller.signal.aborted) return
    if (refusal) {
      error.value = refusal
      return
    }
    picking.value = false
    await load()
    emit('changed')
  } catch (grantError) {
    if (controller.signal.aborted || isAbortError(grantError)) return
    error.value = grantError instanceof ApiCallError ? grantError.message : 'The configuration got shy about sharing. Not shared.'
  } finally {
    if (!controller.signal.aborted) granting.value = false
    if (mutationController === controller) mutationController = null
  }
}

async function removePeer(tenantUserGroupId: string, label: string): Promise<void> {
  if (!canManageThisConfig.value || revokingTenantId.value) return

  // Captured before the reload below drops this peer out of `peers`.
  const index = chipEntries.value.findIndex((entry) => entry.tenantUserGroupId === tenantUserGroupId)

  mutationController?.abort()
  const controller = new AbortController()
  mutationController = controller

  revokingTenantId.value = tenantUserGroupId
  error.value = null
  try {
    const response = await settingsFacade.revokeConfigTenantAccess({
      configTypeEnumId: props.configType,
      configId: props.configId,
      targetTenantUserGroupId: tenantUserGroupId,
    }, controller.signal)
    if (controller.signal.aborted) return
    if (!response.ok || (response.errors?.length ?? 0) > 0) {
      error.value = response.errors?.[0] ?? 'That tenant is hanging on to its key. Access not removed.'
      return
    }

    removedSlots.value = [
      ...removedSlots.value,
      { tenantUserGroupId, label, index: index < 0 ? peers.value.length : index },
    ]
    startUndoTimer(tenantUserGroupId, UNDO_WINDOW_MS)
    liveMessage.value = `${label} removed. Undo available.`

    await load()
    emit('changed')
  } catch (revokeError) {
    if (controller.signal.aborted || isAbortError(revokeError)) return
    error.value = revokeError instanceof ApiCallError ? revokeError.message : 'That tenant is hanging on to its key. Access not removed.'
  } finally {
    if (!controller.signal.aborted) revokingTenantId.value = null
    if (mutationController === controller) mutationController = null
  }
}

// Not a rollback. ConfigTenantAccess is append-only (the entity's own comment: "Revoke never
// deletes a row -- the history of who could reach a credential must survive the revoke"), so the
// revoke stands thruDated and this writes a fresh grant row. The audit trail keeps both.
async function undoRemove(tenantUserGroupId: string): Promise<void> {
  const slot = removedSlots.value.find((entry) => entry.tenantUserGroupId === tenantUserGroupId)
  if (!slot || granting.value) return

  pauseUndoTimer(tenantUserGroupId)

  mutationController?.abort()
  const controller = new AbortController()
  mutationController = controller

  granting.value = true
  error.value = null
  try {
    const refusal = await grantTo(tenantUserGroupId, controller.signal, 'The undo button blinked first. Access not restored.')
    if (controller.signal.aborted) return
    if (refusal) {
      // Slot deliberately survives a failed undo so the gesture can be retried.
      error.value = refusal
      resumeUndoTimer(tenantUserGroupId)
      return
    }

    dropSlot(tenantUserGroupId)
    liveMessage.value = `${slot.label} restored.`
    await load()
    emit('changed')
  } catch (undoError) {
    if (controller.signal.aborted || isAbortError(undoError)) return
    error.value = undoError instanceof ApiCallError ? undoError.message : 'The undo button blinked first. Access not restored.'
    resumeUndoTimer(tenantUserGroupId)
  } finally {
    if (!controller.signal.aborted) granting.value = false
    if (mutationController === controller) mutationController = null
  }
}

function resetSlots(): void {
  for (const slot of removedSlots.value) clearUndoTimer(slot.tenantUserGroupId)
  removedSlots.value = []
}

void load()

onBeforeUnmount(() => {
  loadController?.abort()
  mutationController?.abort()
  resetSlots()
})

watch(() => [props.configType, props.configId], () => {
  resetSlots()
  picking.value = false
  liveMessage.value = ''
  void load()
})
</script>
