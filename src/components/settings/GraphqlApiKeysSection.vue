<template>
  <!-- DAR-DOCS-010. The tenant's GraphQL API keys, for tenant admins (the backend's own gate): add, rotate, disable. A new
       key is shown once in the popup and dropped when it closes; it is never cached, stored or put in a URL. -->
  <StaticPageSection v-if="canManageApiKeys" data-testid="tenant-section-api-keys">
    <template #header>
      <div class="static-page-section-header-row">
        <h2 v-explain="'graphqlApiKeys'" class="static-page-section-heading">API keys</h2>
        <button
          type="button"
          class="app-icon-action app-icon-action--large"
          aria-label="Add API key"
          title="Add API key"
          data-testid="api-key-add"
          @click="openCreate"
        >
          <AppIcon name="plus" />
        </button>
      </div>
    </template>

    <ul v-if="apiKeys.length" class="api-key-rows static-row-list" data-testid="api-keys">
      <li v-for="key in apiKeys" :key="key.apiKeyId" class="api-key-row" data-testid="api-key-row">
        <span :id="`api-key-name-${key.apiKeyId}`" class="api-key-row__name" data-testid="api-key-name">{{ keyName(key) }}</span>
        <span class="api-key-row__state" :class="`api-key-row__state--${keyState(key)}`" data-testid="api-key-state">
          {{ STATE_WORD[keyState(key)] }}
        </span>
        <span class="api-key-row__dates">
          <span data-testid="api-key-expires">{{ expiryLabel(key.expireDate) }}</span>
          ·
          <span data-testid="api-key-last-used">{{ key.lastUsedDate ? `Used ${formatShortDate(key.lastUsedDate)}` : 'Never used' }}</span>
        </span>
        <span class="api-key-row__actions" :class="{ 'api-key-row__actions--empty': !key.enabled }">
          <button
            v-if="key.enabled && key.active"
            type="button"
            class="user-settings-control"
            aria-label="Rotate API key"
            :aria-describedby="`api-key-name-${key.apiKeyId}`"
            data-testid="api-key-rotate"
            @click="openRotate(key)"
          >
            Rotate
          </button>
          <button
            v-if="key.enabled"
            type="button"
            class="user-settings-control"
            aria-label="Disable API key"
            :aria-describedby="`api-key-name-${key.apiKeyId}`"
            data-testid="api-key-disable"
            @click="openDisable(key)"
          >
            Disable
          </button>
        </span>
      </li>
    </ul>
    <p v-else-if="loaded" class="section-note" data-testid="api-keys-empty">No API keys.</p>
    <p v-if="loadError" class="section-note" role="alert" data-testid="api-keys-error">{{ loadError }}</p>
    <p class="section-note">
      <a :href="DOCS_URL" target="_blank" rel="noopener noreferrer" data-testid="api-keys-docs">What a key is for</a>
    </p>
  </StaticPageSection>

  <AppDialog v-if="popup" labelledby="api-key-popup-title" data-testid="api-key-popup" @close="closePopup">
    <section class="popup-workflow-modal workflow-panel">
      <header class="workflow-panel-header">
        <h2 id="api-key-popup-title" v-explain="'graphqlApiKeys'">{{ popupTitle }}</h2>
      </header>

      <div class="workflow-step-wrapper">
        <!-- Shown once: the only copy of the key outside the integration that will hold it. -->
        <WorkflowStepForm
          v-if="shownKey"
          class="workflow-form--popup-compact"
          question="Copy the key now. It won't be shown again."
          primary-label="Done"
          :show-enter-hint="false"
          primary-test-id="api-key-done"
          @submit="closePopup"
        >
          <div class="stack-md">
            <code ref="keyText" class="api-key-secret" data-testid="api-key-secret">{{ shownKey.apiKey }}</code>
            <div class="action-row">
              <button type="button" data-testid="api-key-copy" @click="copyKey">Copy</button>
              <span class="section-note" role="status" data-testid="api-key-copy-note">{{ note }}</span>
            </div>
            <p v-if="shownKey.expireDate" class="section-note" data-testid="api-key-new-expires">
              Works until {{ formatDateTime(shownKey.expireDate) }}.
            </p>
            <p v-if="shownKey.oldKeyExpireDate" class="section-note" data-testid="api-key-old-expires">
              The old key works until {{ formatDateTime(shownKey.oldKeyExpireDate) }}.
            </p>
          </div>
        </WorkflowStepForm>

        <WorkflowStepForm
          v-else-if="popup.kind === 'create'"
          class="workflow-form--popup-compact"
          question="Which integration is it for?"
          :primary-label="busy ? 'Creating…' : 'Create'"
          :submit-disabled="busy || !draftName.trim() || !daysValid"
          primary-test-id="api-key-create"
          show-cancel-action
          cancel-test-id="api-key-cancel"
          @cancel="closePopup"
          @submit="submitCreate"
        >
          <label class="wizard-input-shell">
            <span v-explain="'graphqlApiKeyName'" class="workflow-context-label">Name</span>
            <input
              v-model="draftName"
              class="wizard-answer-control"
              maxlength="255"
              autocomplete="off"
              data-testid="api-key-name-input"
            >
          </label>
          <label class="wizard-input-shell">
            <span v-explain="'graphqlApiKeyExpireDays'" class="workflow-context-label">Expires in days</span>
            <input
              v-model="draftDays"
              class="wizard-answer-control"
              type="number"
              inputmode="numeric"
              min="1"
              :max="maxExpireDays"
              :placeholder="String(maxExpireDays)"
              data-testid="api-key-days-input"
            >
          </label>
          <p v-if="popupError" class="section-note" role="alert" data-testid="api-key-popup-error">{{ popupError }}</p>
        </WorkflowStepForm>

        <WorkflowStepForm
          v-else-if="popup.kind === 'rotate'"
          class="workflow-form--popup-compact"
          :question="`Rotate ${keyName(popup.key)}?`"
          :primary-label="busy ? 'Rotating…' : 'Rotate'"
          :submit-disabled="busy"
          primary-test-id="api-key-rotate-confirm"
          show-cancel-action
          cancel-test-id="api-key-cancel"
          @cancel="closePopup"
          @submit="submitRotate"
        >
          <p class="section-note">A new key replaces it. The old one keeps working for an hour.</p>
          <p v-if="popupError" class="section-note" role="alert" data-testid="api-key-popup-error">{{ popupError }}</p>
        </WorkflowStepForm>

        <WorkflowStepForm
          v-else
          class="workflow-form--popup-compact"
          :question="`Disable ${keyName(popup.key)}?`"
          :primary-label="busy ? 'Disabling…' : 'Disable'"
          :submit-disabled="busy"
          primary-test-id="api-key-disable-confirm"
          show-cancel-action
          cancel-test-id="api-key-cancel"
          @cancel="closePopup"
          @submit="submitDisable"
        >
          <p class="section-note">Requests with this key stop working now.</p>
          <p v-if="popupError" class="section-note" role="alert" data-testid="api-key-popup-error">{{ popupError }}</p>
        </WorkflowStepForm>
      </div>
    </section>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppDialog from '../ui/AppDialog.vue'
import AppIcon from '../ui/AppIcon.vue'
import StaticPageSection from '../ui/StaticPageSection.vue'
import WorkflowStepForm from '../workflow/WorkflowStepForm.vue'
import { useCopy } from '../../composables/useCopy'
import { useGraphqlApiKeys, type ApiKeyOutcome, type NewApiKey } from '../../composables/useGraphqlApiKeys'
import type { GraphqlApiKey } from '../../lib/api/facadeTypes'
import { formatClockTime, formatDateTime, formatShortDate } from '../../lib/utils/date'
import { usePermissionsStore } from '../../stores/permissions'

const DOCS_URL = 'https://developers.drpn.ai/graphql/authentication'

type KeyState = 'active' | 'expired' | 'disabled'
const STATE_WORD: Readonly<Record<KeyState, string>> = { active: 'Active', expired: 'Expired', disabled: 'Disabled' }

type Popup = { kind: 'create' } | { kind: 'rotate' | 'disable'; key: GraphqlApiKey }

// One short shape for every row: a key that has stopped says when it ended; one that stops within two days (a
// rotated key's grace hour, or one about to run out) adds the time; the rest show the day.
const SOON_MS = 2 * 24 * 60 * 60 * 1000
function expiryLabel(expireDate: unknown): string {
  if (expireDate === null || expireDate === undefined || expireDate === '') return 'No expiry'
  const at = typeof expireDate === 'number' ? expireDate : Date.parse(String(expireDate))
  const day = formatShortDate(expireDate)
  if (!Number.isFinite(at)) return `Expires ${day}`
  const left = at - Date.now()
  if (left <= 0) return `Ended ${day}`
  return left < SOON_MS ? `Expires ${day}, ${formatClockTime(expireDate)}` : `Expires ${day}`
}

const permissionsStore = usePermissionsStore()
const canManageApiKeys = computed(() => permissionsStore.canManageApiKeys)

const abortController = new AbortController()
onBeforeUnmount(() => abortController.abort())

const {
  apiKeys, maxExpireDays, loaded, loadError, disableError,
  loadApiKeys, createApiKey, rotateApiKey, disableApiKey,
} = useGraphqlApiKeys(abortController.signal)

const popup = ref<Popup | null>(null)
// The raw key: in this ref only, for as long as the popup that shows it is open.
const shownKey = ref<NewApiKey | null>(null)
const popupError = ref<string | null>(null)
const busy = ref(false)
const draftName = ref('')
// v-model on a number input hands back a number, or '' when blank.
const draftDays = ref<number | string>('')
const keyText = ref<HTMLElement | null>(null)
const { note, copy } = useCopy()

const keyName = (key: GraphqlApiKey): string => key.clientName?.trim() || key.apiKeyId || 'API key'
const keyState = (key: GraphqlApiKey): KeyState => (!key.enabled ? 'disabled' : key.active ? 'active' : 'expired')

const expireDays = computed<number | undefined>(() => (draftDays.value === '' ? undefined : Number(draftDays.value)))
const daysValid = computed(() => {
  const days = expireDays.value
  return days === undefined || (Number.isInteger(days) && days >= 1 && days <= maxExpireDays.value)
})

const popupTitle = computed(() => {
  if (popup.value?.kind === 'rotate') return 'Rotate API key'
  if (popup.value?.kind === 'disable') return 'Disable API key'
  return 'New API key'
})

function open(next: Popup): void {
  shownKey.value = null
  popupError.value = null
  popup.value = next
}

function openCreate(): void {
  draftName.value = ''
  draftDays.value = ''
  open({ kind: 'create' })
}

const openRotate = (key: GraphqlApiKey): void => open({ kind: 'rotate', key })
const openDisable = (key: GraphqlApiKey): void => open({ kind: 'disable', key })

/** Closing drops the key: nothing else holds it. */
function closePopup(): void {
  if (busy.value) return
  popup.value = null
  shownKey.value = null
  popupError.value = null
}

async function settle(outcome: Promise<ApiKeyOutcome>): Promise<void> {
  busy.value = true
  popupError.value = null
  try {
    const result = await outcome
    if (abortController.signal.aborted) return
    if (result.ok) shownKey.value = result.key
    else popupError.value = result.error
  } finally {
    busy.value = false
  }
}

async function submitCreate(): Promise<void> {
  const clientName = draftName.value.trim()
  if (busy.value || !clientName || !daysValid.value) return
  await settle(createApiKey(clientName, expireDays.value))
}

async function submitRotate(): Promise<void> {
  if (busy.value || popup.value?.kind !== 'rotate' || !popup.value.key.apiKeyId) return
  await settle(rotateApiKey(popup.value.key.apiKeyId))
}

async function submitDisable(): Promise<void> {
  if (busy.value || popup.value?.kind !== 'disable' || !popup.value.key.apiKeyId) return
  busy.value = true
  popupError.value = null
  try {
    const off = await disableApiKey(popup.value.key.apiKeyId)
    if (off) popup.value = null
    else popupError.value = disableError.value
  } finally {
    busy.value = false
  }
}

function copyKey(): void {
  if (shownKey.value) void copy(shownKey.value.apiKey, keyText.value)
}

onMounted(() => {
  if (canManageApiKeys.value) void loadApiKeys()
})
</script>

<style scoped>
/* One row per key: name | state | dates | actions; the actions drop under the dates on a phone. The list owns the
   columns and each row is a subgrid of them, so state, dates and actions line up across rows and the actions track
   is as wide as the widest row's buttons (as .audit-lines--grid does). */
.api-key-rows {
  grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1.25fr) max-content;
  column-gap: var(--space-3);
}

.api-key-row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  min-height: 3.5rem;
  padding: var(--space-1) var(--space-3);
}

.api-key-row__name,
.api-key-row__dates {
  min-width: 0;
  overflow-wrap: anywhere;
}

/* "Expires 2 Dec, 06:04" and "Used 30 Nov" wrap between each other, never inside. */
.api-key-row__dates > span {
  white-space: nowrap;
}

.api-key-row__dates,
.api-key-row__state--expired,
.api-key-row__state--disabled {
  color: var(--text-dim);
}

.api-key-row__actions {
  display: inline-flex;
  justify-content: flex-end;
  gap: var(--space-2);
}

/* The key itself: monospaced, selectable in one press, wrapped rather than scrolled. */
.api-key-secret {
  display: block;
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface-2);
  overflow-wrap: anywhere;
  user-select: all;
}

@media (max-width: 768px) {
  .api-key-rows {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .api-key-row {
    padding: var(--space-2) var(--space-3);
  }

  .api-key-row__actions--empty {
    display: none;
  }

  .api-key-row__dates,
  .api-key-row__actions {
    grid-column: 1 / -1;
  }
}
</style>
