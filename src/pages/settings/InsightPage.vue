<template>
  <StaticPageFrame>
    <template #hero>
      <StaticRecordTitle
        v-if="draft"
        ref="titleRef"
        :model-value="draft.queryName"
        :placeholder="NEW_NAME"
        :editable="canEdit"
        aria-label="Insight name"
        test-id="script-name"
        explain="scriptName"
        :toggle-label="toggleLabel"
        :on="schedule?.isActive ?? false"
        toggle-test-id="script-on-schedule"
        :toggle-disabled="!schedule || !canSchedule || busy"
        @update:model-value="renameDraft"
        @update:on="setOnSchedule"
      />
      <h1 v-else>Insight</h1>
    </template>

    <LoadingState v-if="loading" noun="insight" />
    <InlineValidation v-if="pageError" tone="error" :message="pageError" data-testid="script-page-error" />

    <template v-if="draft">
      <StaticFactStrip :facts="facts" test-id="script-facts" @open="openSchedule" />

      <form v-if="agentReady" class="script-ask" @submit.prevent="ask">
        <label class="script-ask__field">
          <span v-explain="'scriptAsk'" class="workflow-context-label">Ask</span>
          <input
            v-model="askText"
            class="wizard-answer-control"
            type="text"
            placeholder="Which orders have been backordered for more than 3 days?"
            aria-label="Ask for an insight"
            data-testid="script-ask"
            data-needs="edit"
            :disabled="!canEdit || busy"
          >
        </label>
        <button
          type="submit"
          class="user-settings-control"
          data-testid="script-ask-send"
          data-needs="edit"
          :aria-busy="asking ? 'true' : undefined"
          :disabled="!canEdit || busy || !askText.trim()"
        >
          Ask
        </button>
      </form>
      <p v-if="askReply" class="section-note" data-testid="script-ask-reply">{{ askReply }}</p>
      <ul v-if="askOptions.length" class="script-ask-options" data-testid="script-ask-options">
        <li v-for="option in askOptions" :key="option">
          <button type="button" class="user-settings-control" :disabled="busy" @click="answer(option)">{{ option }}</button>
        </li>
      </ul>
      <button
        v-if="previousDraft"
        type="button"
        class="user-settings-control"
        data-testid="script-ask-undo"
        :disabled="busy"
        @click="putBackDraft"
      >
        Put back my version
      </button>

      <!-- DAR-UI-138. The query as a notebook: what it reads, the script over it, what it made. -->
      <StaticPageSection class="query-step" data-testid="query-step-data">
        <template #header>
          <div class="query-step__head">
            <h2 class="static-page-section-heading">
              <span class="query-step__n">1</span>
              <span v-explain="'scriptInputRun'">Data</span>
            </h2>
            <span class="query-step__actions">
              <button
                type="button"
                class="app-icon-action"
                :aria-pressed="showReadJson ? 'true' : 'false'"
                aria-label="Read as JSON"
                title="Read as JSON"
                data-testid="script-read-json-toggle"
                @click="showReadJson = !showReadJson"
              >
                <AppIcon name="code" />
              </button>
              <button
                type="button"
                class="app-icon-action"
                aria-label="Add data"
                title="Add data"
                data-testid="script-read-add"
                data-needs="edit"
                :disabled="!canEdit || busy || !readParse.ok || readInputs.length >= MAX_INPUTS"
                @click="openData(null)"
              >
                <AppIcon name="plus" />
              </button>
            </span>
          </div>
        </template>

        <InlineValidation v-if="!readParse.ok" tone="error" :message="readParse.error" data-testid="script-read-invalid" />
        <ul v-else class="query-reads">
          <li v-for="(row, index) in readRows" :key="index" class="query-read" data-testid="script-read-input">
            <span class="workflow-select-chip query-read__name">{{ row.name || '—' }}</span>
            <p class="query-read__sentence" data-testid="script-read-sentence">
              <template v-for="(part, partIndex) in row.parts" :key="partIndex">
                <span v-if="part.role === 'text'">{{ part.text }}</span>
                <!-- DRP-239: a part's lead ("Keeps ") and the part never part at a line end. -->
                <span v-else :class="{ 'query-read__keep': part.lead }">
                  <span v-if="part.lead">{{ part.lead }}</span>
                  <span v-if="!row.editable">{{ part.text }}</span>
                  <button
                    v-else
                    type="button"
                    class="query-read__part"
                    :class="{ 'query-read__part--field': part.role === 'field' }"
                    data-testid="script-read-part"
                    :disabled="busy"
                    @click="openData(index)"
                  >
                    {{ part.text }}
                  </button>
                </span>
              </template>
              <span v-if="row.limits.length" class="query-read__limits" data-testid="script-read-limits">
                Change it in the JSON: it has {{ row.limits.join(', ') }}.
              </span>
            </p>
            <button
              type="button"
              class="app-icon-action query-read__remove"
              :aria-label="`Remove input ${row.name}`"
              :title="`Remove input ${row.name}`"
              data-testid="script-read-remove"
              data-needs="edit"
              :disabled="!canEdit || busy"
              @click="removeInput(index)"
            >
              <AppIcon name="trash" />
            </button>
          </li>
          <li v-if="!readRows.length" class="query-read query-read--empty" data-testid="script-read-empty">Reads nothing: script only</li>
        </ul>
        <textarea
          v-if="showReadJson || !readParse.ok"
          v-model="draft.readSpecJson"
          class="wizard-answer-control workflow-form-textarea script-sample"
          rows="12"
          spellcheck="false"
          aria-label="Read (JSON)"
          data-testid="script-read"
          data-needs="edit"
          :disabled="!canEdit || saving"
          @keydown.enter.meta.prevent="runDraft"
          @keydown.enter.ctrl.prevent="runDraft"
        />
      </StaticPageSection>

      <StaticPageSection class="query-step" data-testid="query-step-script">
        <template #header>
          <div class="query-step__head">
            <h2 class="static-page-section-heading">
              <span class="query-step__n">2</span>
              <span v-explain="'scriptBody'">Script</span>
            </h2>
            <span class="query-step__hint">
              ⌘↵ runs ·
              <a
                class="script-docs-link"
                :href="FUNCTIONS_DOCS_URL"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="script-functions-link"
              >fn: functions <span aria-hidden="true">↗</span></a>
            </span>
          </div>
        </template>
        <div class="script-code" :class="{ 'script-code--disabled': !canEdit }">
          <ol class="script-code__gutter" aria-hidden="true">
            <li
              v-for="line in lineCount"
              :key="line"
              :class="{ 'script-code__line--error': line === errorLine }"
              data-testid="script-gutter-line"
            >
              {{ line }}
            </li>
          </ol>
          <textarea
            v-model="draft.scriptBody"
            class="script-code__text"
            :rows="lineCount"
            spellcheck="false"
            autocomplete="off"
            aria-label="Script"
            data-testid="script-body"
            data-needs="edit"
            :disabled="!canEdit || saving"
            @keydown.enter.meta.prevent="runDraft"
            @keydown.enter.ctrl.prevent="runDraft"
          />
        </div>
      </StaticPageSection>

      <StaticPageSection class="query-step" data-testid="query-step-result">
        <template #header>
          <div class="query-step__head">
            <h2 class="static-page-section-heading">
              <span class="query-step__n">3</span>
              <span v-explain="'scriptRuns'">Result</span>
            </h2>
            <span class="query-step__actions">
              <button
                v-if="savedSchedule"
                type="button"
                class="app-icon-action"
                aria-label="Preview send"
                title="Preview send"
                data-testid="script-preview"
                data-needs="tenant-admin"
                :disabled="!canSchedule || busy"
                @click="openPreview"
              >
                <AppIcon name="eye" />
              </button>
              <button
                type="button"
                class="app-icon-action"
                aria-label="Run"
                title="Run (⌘↵)"
                data-testid="script-run"
                data-needs="edit"
                :aria-busy="running ? 'true' : undefined"
                :disabled="!canEdit || busy || !draft.scriptBody.trim()"
                @click="runDraft"
              >
                <AppIcon name="play" />
              </button>
            </span>
          </div>
        </template>

        <InlineValidation v-if="runError" tone="error" :message="runError" data-testid="script-run-error-message" />

        <ol class="script-runs">
          <li
            v-for="(cell, index) in runs"
            :key="cell.n"
            class="script-run"
            :class="{ 'script-run--failed': Boolean(cell.run.error), 'script-run--latest': index === 0 }"
            data-testid="script-run-cell"
          >
            <pre v-if="cell.run.error" class="script-run__out" data-testid="script-run-error">{{ errorText(cell.run.error) }}</pre>
            <template v-else>
              <div v-if="cell.run.summary || cell.run.files?.length" class="script-run__top" data-testid="script-run-top">
                <p v-if="cell.run.summary" class="script-run__summary" data-testid="script-run-summary">{{ cell.run.summary }}</p>
                <span class="script-run__downloads">
                  <button
                    v-for="file in cell.run.files"
                    :key="file.name"
                    type="button"
                    class="app-icon-action"
                    :aria-label="`Download ${file.name}`"
                    :title="`Download ${file.name}`"
                    data-testid="script-run-download"
                    @click="downloadFile(file)"
                  >
                    <AppIcon name="download" />
                  </button>
                </span>
              </div>
              <p v-if="cell.run.nothing" class="script-run__summary">Nothing to send.</p>
              <p v-if="cell.run.invalid" class="script-run__summary">{{ cell.run.invalid }}</p>
              <QueryFilePreview
                v-for="file in cell.run.files"
                :key="file.name"
                :file="file"
                :show-name="false"
                file-test-id="script-run-file"
                row-test-id="script-run-preview-row"
              />
            </template>
            <ul v-if="cell.run.logs?.length" class="script-run__logs" data-testid="script-run-logs">
              <li v-for="(line, lineIndex) in cell.run.logs" :key="lineIndex">{{ line }}</li>
            </ul>
            <span class="script-run__meta" data-testid="script-run-meta">{{ cell.meta }}</span>
          </li>
          <li
            v-if="savedSchedule?.lastRunDate"
            class="script-run script-run--scheduled"
            :class="{ 'script-run--failed': lastRunFailed }"
            data-testid="script-scheduled-cell"
          >
            <span class="script-run__head">
              <span>Scheduled run</span>
              <span>{{ formatDateTime(savedSchedule.lastRunDate, { timeZone }) }}</span>
            </span>
            <pre class="script-run__out">{{ savedSchedule.lastRunMessage || statusWords(savedSchedule.lastRunStatus) }}</pre>
          </li>
          <li v-if="!runs.length && !savedSchedule?.lastRunDate" class="script-run script-run--empty">No runs yet.</li>
        </ol>
      </StaticPageSection>
    </template>

    <template #actions>
      <div class="action-row">
        <RouterLink
          :to="{ name: 'settings-tenant-scripts' }"
          class="app-icon-action app-icon-action--large"
          aria-label="Back to insights"
          title="Back to insights"
          data-testid="script-back"
        >
          <AppIcon name="back" />
        </RouterLink>
        <!-- Pressable without a name, so pressing it can say what is missing (the mascot reads this anchor). -->
        <span v-if="draft" class="script-save" :data-testid="nameMissing ? 'script-save-blocked' : undefined">
          <AppSaveAction
            label="Save insight"
            test-id="script-save"
            data-needs="edit"
            :dirty="dirty"
            :disabled="!canEdit || busy"
            @click="save"
          />
        </span>
        <button
          v-if="draft?.tenantQueryId"
          type="button"
          class="app-icon-action app-icon-action--large app-icon-action--danger"
          aria-label="Delete insight"
          data-testid="script-delete"
          data-needs="edit"
          :disabled="!canEdit || busy"
          @click="openPopup('delete')"
        >
          <AppIcon name="trash" />
        </button>
      </div>
    </template>
  </StaticPageFrame>

  <AppDialog v-if="activePopup && draft" labelledby="script-popup-title" @close="closePopup">
    <section class="popup-workflow-modal workflow-panel">
      <header class="workflow-panel-header">
        <h2 id="script-popup-title">{{ popupTitle }}</h2>
        <!-- DAR-UI-187: the schedule's on/off is the header's bare switch, at the line's right end. -->
        <AppToggleSwitch
          v-if="activePopup === 'schedule'"
          v-model="scheduleForm.isActive"
          label="On schedule"
          test-id="script-schedule-active"
        />
      </header>

      <div class="workflow-step-wrapper">
        <WorkflowStepForm
          v-if="activePopup === 'schedule'"
          class="workflow-form--popup-compact workflow-form--edit-single-page workflow-form--dense-popup"
          :question="schedule ? 'Change the schedule.' : 'Set up the schedule.'"
          primary-label="Save"
          primary-action-variant="save"
          primary-test-id="script-schedule-save"
          :submit-disabled="!formReady"
          :show-enter-hint="false"
          show-cancel-action
          cancel-test-id="script-schedule-cancel"
          @cancel="closePopup"
          @submit="saveSchedule"
        >
          <InlineValidation v-if="popupError" tone="error" :message="popupError" data-testid="script-schedule-error" />
          <!-- DAR-UI-187: two groups, no boxes. WHEN: what it follows (or the time), then the weekdays it may run on
               (none pressed = every day). SEND: the chat space, then To and Cc, their pills in one aligned column. -->
          <div class="script-schedule-group">
            <span v-explain="'scriptSchedule'" class="script-schedule-eyebrow">
              When<template v-if="scheduleForm.when === 'time'"> · {{ timeZone || 'tenant zone' }}</template>
            </span>
            <div class="script-popup-pair">
              <AppSelect v-model="scheduleForm.when" :options="WHEN_OPTIONS" test-id="script-schedule-when" />
              <AppSelect
                v-if="scheduleForm.when === 'audit'"
                v-model="scheduleForm.afterAuditId"
                :options="auditOptions"
                placeholder="Pick an audit"
                searchable
                test-id="script-schedule-audit"
              />
              <AppSelect
                v-else-if="scheduleForm.when === 'automation'"
                v-model="scheduleForm.afterAutomationId"
                :options="automationOptions"
                placeholder="Pick a routine"
                searchable
                test-id="script-schedule-automation"
              />
              <WorkflowTimeSelect v-else v-model="scheduleForm.time" test-id="script-schedule-time" aria-label="Time" />
            </div>
            <div class="script-schedule-days" role="group" aria-label="Days" data-testid="script-schedule-day">
              <button
                v-for="day in DAY_OPTIONS"
                :key="day.value"
                type="button"
                class="script-schedule-day"
                :class="{ 'script-schedule-day--on': scheduleForm.days.includes(day.value) }"
                :aria-label="day.label"
                :aria-pressed="scheduleForm.days.includes(day.value) ? 'true' : 'false'"
                :data-testid="`script-schedule-day-${day.value}`"
                @click="toggleDay(day.value)"
              >
                {{ day.label.charAt(0) }}
              </button>
            </div>
          </div>
          <div class="script-schedule-group script-schedule-group--send">
            <span v-explain="'scriptPostTo'" class="script-schedule-eyebrow">Send</span>
            <AppSelect
              v-model="scheduleForm.chatSpaceId"
              :options="chatSpaceOptions"
              placeholder="No chat"
              test-id="script-schedule-space"
            />
            <label class="script-schedule-recipients">
              <span v-explain="'scriptEmailTo'" class="script-schedule-recipients-label">To</span>
              <WorkflowChipTextInput
                ref="emailToInput"
                v-model="scheduleForm.emailTo"
                inline
                placeholder="name@company.com"
                test-id="script-schedule-email-to"
                :suggestions="memberSuggestions"
                :split-on="RECIPIENT_SEPARATORS"
                :accept="isEmailAddress"
                @reject="popupError = `${$event} is not an email address.`"
                @update:pending="popupError = ''"
              />
            </label>
            <label class="script-schedule-recipients">
              <span class="script-schedule-recipients-label">Cc</span>
              <WorkflowChipTextInput
                ref="emailCcInput"
                v-model="scheduleForm.emailCc"
                inline
                placeholder="name@company.com"
                test-id="script-schedule-email-cc"
                :suggestions="memberSuggestions"
                :split-on="RECIPIENT_SEPARATORS"
                :accept="isEmailAddress"
                @reject="popupError = `${$event} is not an email address.`"
                @update:pending="popupError = ''"
              />
            </label>
          </div>
        </WorkflowStepForm>

        <WorkflowStepForm
          v-else-if="activePopup === 'preview'"
          class="workflow-form--popup-compact"
          question="What it would send."
          primary-label="Send now"
          primary-test-id="script-send-now"
          :show-primary-action="isOwner"
          :submit-disabled="popupBusy || !preview"
          :show-enter-hint="false"
          show-cancel-action
          cancel-label="Close"
          cancel-test-id="script-preview-close"
          @cancel="closePopup"
          @submit="sendNow"
        >
          <InlineValidation v-if="popupError" tone="error" :message="popupError" />
          <LoadingState v-if="popupBusy && !preview" noun="preview" />
          <template v-if="preview">
            <p class="section-note" data-testid="script-preview-message">
              {{ preview.message || statusWords(preview.status) }}
            </p>
            <pre v-if="preview.result?.summary" class="script-preview-text" data-testid="script-preview-text">{{ preview.result.summary }}</pre>
            <QueryFilePreview
              v-for="file in previewFiles"
              :key="file.name"
              :file="file"
              :limit="PREVIEW_ROWS"
              file-test-id="script-preview-file"
              row-test-id="script-preview-row"
            />
          </template>
          <p v-if="!isOwner" class="section-note" data-testid="script-preview-owner-note">
            Only {{ savedSchedule?.ownerName || 'its owner' }} can send it now.
          </p>
        </WorkflowStepForm>

        <WorkflowStepForm
          v-else-if="activePopup === 'delete'"
          class="workflow-form--popup-compact"
          :question="`Delete ${draft.queryName}?`"
          :show-primary-action="false"
        >
          <InlineValidation v-if="popupError" tone="error" :message="popupError" />
          <p class="section-note">Its schedule stops with it.</p>
          <div class="wizard-actions">
            <button
              type="button"
              class="app-icon-action app-icon-action--large app-icon-action--danger"
              aria-label="Confirm delete"
              data-testid="script-delete-confirm"
              :disabled="popupBusy"
              @click="deleteQuery"
            >
              <AppIcon name="trash" />
            </button>
            <AppCancelAction test-id="script-delete-cancel" :disabled="popupBusy" @click="closePopup" />
          </div>
        </WorkflowStepForm>
      </div>
    </section>
  </AppDialog>

  <QueryDataPopup
    v-if="dataEdit && draft"
    :input="dataEdit.input"
    :catalog="catalog"
    :catalog-error="catalogError"
    :taken-names="dataEdit.takenNames"
    @save="saveData"
    @cancel="dataEdit = null"
  />
</template>

<script setup lang="ts">
// DAR-BE-334 (was DAR-UI-124's script page), DAR-UI-138. One tenant query on a page of its own, read top to bottom as a
// notebook: its name and schedule facts, the ask box, then 1 Data (each input as a sentence by name; a part opens the
// Data popup; the raw read JSON one icon away), 2 Script, 3 Result (this visit's runs, each file with a 20-row preview).
// The read JSON stays the one source of truth: the popup's changes are written into it. One Save keeps the query and
// its schedule together; the popups and the toggle only change this page until then. DAR-OPS-029 U09: the ask box
// (useQueryAsk), this visit's runs (useQueryRuns) and the schedule (useQuerySchedule) live in their own composables.
// DRP-188: the schedule's send preview shows each file the way Result does (QueryFilePreview), capped at 5 rows.
// DAR-UI-188: a run shows every row of each file, and each file downloads as the CSV a send would attach, from the rows
// already here (no second run).
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import QueryDataPopup from '../../components/settings/QueryDataPopup.vue'
import QueryFilePreview from '../../components/settings/QueryFilePreview.vue'
import AppCancelAction from '../../components/ui/AppCancelAction.vue'
import AppDialog from '../../components/ui/AppDialog.vue'
import AppIcon from '../../components/ui/AppIcon.vue'
import AppSaveAction from '../../components/ui/AppSaveAction.vue'
import AppSelect from '../../components/ui/AppSelect.vue'
import AppToggleSwitch from '../../components/ui/AppToggleSwitch.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import StaticFactStrip, { type StaticFact } from '../../components/ui/StaticFactStrip.vue'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import StaticPageSection from '../../components/ui/StaticPageSection.vue'
import StaticRecordTitle from '../../components/ui/StaticRecordTitle.vue'
import WorkflowChipTextInput, { type ChipSuggestion } from '../../components/workflow/WorkflowChipTextInput.vue'
import WorkflowStepForm from '../../components/workflow/WorkflowStepForm.vue'
import WorkflowTimeSelect from '../../components/workflow/WorkflowTimeSelect.vue'
import { useQueryAsk } from '../../composables/useQueryAsk'
import { outcomeFile, queryErrorText as errorText, useQueryRuns } from '../../composables/useQueryRuns'
import { DAY_OPTIONS, WHEN_OPTIONS, querySchedules, useQuerySchedule, type ScheduleTarget } from '../../composables/useQuerySchedule'
import { agentFacade, scriptFacade } from '../../lib/api/facade'
import { errorMessage } from '../../lib/api/client'
import { automations as automationList, chatSpaceNames, tenantMembers, tenantQueries } from '../../lib/api/queries'
import { cachedRead, readQueryOnce } from '../../lib/api/readCache'
import { toCsv } from '../../lib/csv'
import type { QueryFile, QueryScheduleOutcome, TenantQuery } from '../../lib/api/scriptTypes'
import type { TenantChatSpace, TenantMember } from '../../lib/api/types'
import {
  MAX_INPUTS,
  describeInput,
  editLimits,
  inputName,
  parseRead,
  serializeRead,
  type QueryCatalog,
  type ReadInput,
} from '../../lib/queryRead'
import { RECIPIENT_SEPARATORS, inWeekOrder, statusWords } from '../../lib/scriptDeployment'
import { formatDateTime } from '../../lib/utils/date'
import { downloadTextFile } from '../../lib/utils/download'
import { isEmailAddress } from '../../lib/utils/strings'
import { hintsFor } from '../../lib/mascotHints'
import { useAuthStore } from '../../stores/auth'
import { useMascotStore } from '../../stores/mascot'
import { usePermissionsStore } from '../../stores/permissions'

interface Draft {
  tenantQueryId: string
  queryName: string
  description: string
  readSpecJson: string
  scriptBody: string
}

type Popup = 'schedule' | 'preview' | 'delete'

/** The Data popup: the input it changes (null adds one) at its place in the read. */
interface DataEdit {
  index: number | null
  input: ReadInput | null
  takenNames: string[]
}

// DAR-UI-170. The page's side reads, through the cache: names and choices only, never the draft.
const agentStatus = {
  key: 'agent.getAgentStatus',
  fetch: (signal?: AbortSignal) => agentFacade.getAgentStatus({}, signal),
}
const queryCatalog = {
  key: 'scripts.getTenantQueryCatalog',
  fetch: (signal?: AbortSignal) => scriptFacade.getTenantQueryCatalog(signal),
}

const FUNCTIONS_DOCS_URL = 'https://developers.drpn.ai/tenant-queries/functions'
/** DRP-188. The send preview shows each file's header and this many rows: enough to check the columns before Send now. */
const PREVIEW_ROWS = 5
/** A new query's name starts blank and shows this, muted, as its placeholder: it still has to be given. */
const NEW_NAME = 'New insight'
/** A new query reads the tenant's first audit, so the example runs as it opens; blank only when the tenant has none. */
function starterRead(auditId = ''): string {
  return `{
  "inputs": [
    { "name": "findings", "source": "auditFindings", "auditId": ${JSON.stringify(auditId)}, "fields": ["recordKey", "headline", "firstFoundDate"] }
  ]
}`
}
const STARTER_BODY = `// input.findings is the read's rows. Return a summary and files.
var rows = [...];
for (var f : input.findings) { fn:push(rows, [f.recordKey, f.headline, f.firstFoundDate]); }
{ 'summary': fn:str(size(rows)) + ' open findings',
  'files': [{ 'name': 'findings.csv', 'columns': ['record', 'headline', 'first found'], 'rows': rows }] }`

const route = useRoute()
const mascot = useMascotStore()
const titleRef = ref<InstanceType<typeof StaticRecordTitle> | null>(null)
const router = useRouter()
const permissionsStore = usePermissionsStore()
const authStore = useAuthStore()
const canEdit = computed(() => permissionsStore.canEditTenantSettings)
const canSchedule = computed(() => permissionsStore.canScheduleQueries)

const routeQueryId = computed(() => String(route.params.tenantScriptId ?? ''))

const saved = ref<TenantQuery | null>(null)
const timeZone = ref('')
const chatSpaces = ref<TenantChatSpace[]>([])
// DAR-UI-181: the tenant's people, offered under the schedule's Email to and Cc.
const members = ref<TenantMember[]>([])
const memberSuggestions = computed<ChipSuggestion[]>(() => members.value.map((member) => ({ value: member.email, label: member.name })))
const emailToInput = ref<InstanceType<typeof WorkflowChipTextInput> | null>(null)
const emailCcInput = ref<InstanceType<typeof WorkflowChipTextInput> | null>(null)
const loading = ref(false)
const pageError = ref('')

const draft = ref<Draft | null>(null)
const baseline = ref('')
/** The read as raw JSON, for inputs the popup cannot change and for those who would rather type it. */
const showReadJson = ref(false)
/** What a query may read, by name (audits, saved runs, datasets); without it the read shows ids. */
const catalog = ref<QueryCatalog | null>(null)
const catalogError = ref('')
/** DAR-BE-452. What a schedule can run after: the catalog's audits, and the run automations (an audit's own automation
 *  runs under its audit, which is offered as itself). */
const scheduleAudits = computed<ScheduleTarget[]>(() => (catalog.value?.audits ?? [])
  .map((audit) => ({ id: audit.auditId, name: audit.auditName || audit.auditCode || audit.auditId })))
const scheduleAutomations = ref<ScheduleTarget[]>([])
const dataEdit = ref<DataEdit | null>(null)

const saving = ref(false)
const running = ref(false)
const runError = ref('')
/** The ask box shows only when the agent is on and this person has live AI access here. */
const agentReady = ref(false)

const activePopup = ref<Popup | null>(null)
const popupBusy = ref(false)
const popupError = ref('')
const preview = ref<QueryScheduleOutcome | null>(null)
const previewFiles = computed(() => (preview.value?.result?.files ?? []).map(outcomeFile))

const { runs, errorLine, addRun } = useQueryRuns()
const {
  savedSchedule, schedule, scheduleForm, formReady, isOwner, chatSpaceOptions, auditOptions, automationOptions, scheduleText,
  sendsToText, lastRunFailed, lastRunText, adopt: adoptSchedule, fillForm, stageForm, setActive,
  persist: persistSchedule, reread, runSaved,
} = useQuerySchedule({ timeZone, chatSpaces, audits: scheduleAudits, automations: scheduleAutomations,
  userId: () => authStore.userId })

/** DAR-UI-187. A weekday square turns its day on or off; the days stay in week order, none = every day. */
function toggleDay(day: string): void {
  const days = scheduleForm.value.days
  scheduleForm.value.days = inWeekOrder(days.includes(day) ? days.filter((picked) => picked !== day) : [...days, day])
}
const { askText, askReply, askOptions, asking, previousDraft, ask, answer, putBackDraft } = useQueryAsk({
  draft,
  isBusy: () => busy.value,
  onRun: addRun,
  setError: (message) => { runError.value = message },
})

const busy = computed(() => saving.value || running.value || asking.value || popupBusy.value)
const toggleLabel = computed(() => {
  if (!canSchedule.value) return 'On schedule: scheduling needs tenant admin'
  if (!schedule.value) return 'On schedule: set up a schedule first'
  return 'On schedule'
})

function snapshot(): string {
  return JSON.stringify({ draft: draft.value, schedule: schedule.value })
}
const nameMissing = computed(() => draft.value !== null && !draft.value.queryName.trim())
const dirty = computed(() => Boolean(draft.value) && snapshot() !== baseline.value)

const readParse = computed(() => parseRead(draft.value?.readSpecJson))
const readInputs = computed(() => (readParse.value.ok ? readParse.value.read.inputs : []))
/** Each input as a sentence of parts; one the popup cannot change in full shows as plain words and says why. */
const readRows = computed(() => readInputs.value.map((input) => {
  const limits = editLimits(input)
  return { name: inputName(input), parts: describeInput(input, catalog.value), limits, editable: canEdit.value && !limits.length }
}))

// The header strip (DAR-UI-126): the two that change open the schedule popup (tenant admins only); Sends as (the
// schedule's owner) and Last run only read.
const facts = computed<StaticFact[]>(() => {
  const changeable = { interactive: canEdit.value && canSchedule.value, disabled: busy.value }
  const owner = savedSchedule.value?.ownerName
  return [
    { key: 'schedule', label: 'Schedule', value: scheduleText.value, explain: 'scriptSchedule', testId: 'script-fact-schedule', ...changeable },
    { key: 'sendsTo', label: 'Sends to', value: sendsToText.value, explain: 'scriptPostTo',
      testId: 'script-fact-sends-to', ...changeable },
    ...(owner ? [{ key: 'sendsAs', label: 'Sends as', value: owner, testId: 'script-fact-sends-as' }] : []),
    { key: 'lastRun', label: 'Last run', value: lastRunText.value, explain: 'scriptLastRun', testId: 'script-fact-last-run' },
  ]
})

const lineCount = computed(() => Math.max((draft.value?.scriptBody ?? '').split('\n').length, 12))

const popupTitle = computed(() => {
  switch (activePopup.value) {
    case 'schedule': return 'Schedule'
    case 'preview': return 'Preview send'
    case 'delete': return 'Delete insight'
    default: return ''
  }
})

function resetDraft(): void {
  const query = saved.value
  draft.value = query
    ? { tenantQueryId: query.tenantQueryId, queryName: query.queryName, description: query.description ?? '',
        readSpecJson: query.readSpecJson ?? '', scriptBody: query.scriptBody }
    : { tenantQueryId: '', queryName: '', description: '', readSpecJson: starterRead(firstAuditId()), scriptBody: STARTER_BODY }
  baseline.value = snapshot()
}

function firstAuditId(): string {
  return catalog.value?.audits?.[0]?.auditId ?? ''
}

/** The catalog can land after a new query's draft: an untouched starter read takes the audit then, still unedited. */
function fillStarterAudit(): void {
  const current = draft.value
  if (!current || current.tenantQueryId || current.readSpecJson !== starterRead() || !firstAuditId()) return
  const wasClean = !dirty.value
  current.readSpecJson = starterRead(firstAuditId())
  if (wasClean) baseline.value = snapshot()
}

async function load(tenantQueryId: string): Promise<void> {
  loading.value = true
  pageError.value = ''
  try {
    // These seed the draft and the staged schedule, so one answer each (DAR-UI-170): a recent copy (the list just
    // drawn, or a prefetch) opens the editor at once, and no second answer lands over what the user typed.
    const [listed, scheduled] = await Promise.all([
      tenantQueryId ? readQueryOnce(tenantQueries) : Promise.resolve(null),
      readQueryOnce(querySchedules(tenantQueryId)),
    ])
    timeZone.value = scheduled.timeZone ?? ''
    if (tenantQueryId) {
      const query = (listed?.queries ?? []).find((item) => item.tenantQueryId === tenantQueryId) ?? null
      if (!query) {
        pageError.value = 'No such insight in this tenant.'
        return
      }
      saved.value = query
      adoptSchedule((scheduled.schedules ?? [])[0] ?? null)
    }
    resetDraft()
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    pageError.value = errorMessage(error, 'Could not load the insight.')
  } finally {
    loading.value = false
  }
}

// Names and choices only: the page still reads without them, as ids. Through the cache (the last copy, then the fresh
// one): none of them is typed into. Chat spaces come without their webhook URLs (chatSpaceNames).
async function loadChoices(): Promise<void> {
  const [spaces, agent, reads, runAutomations] = await Promise.allSettled([
    cachedRead(chatSpaceNames.key, () => chatSpaceNames.fetch(), (out) => { chatSpaces.value = out.chatSpaces ?? [] }),
    cachedRead(agentStatus.key, () => agentStatus.fetch(), (out) => {
      agentReady.value = out.state === 'ON' && out.grantState === 'LIVE'
    }),
    cachedRead(queryCatalog.key, () => queryCatalog.fetch(), (out) => {
      catalog.value = out
      catalogError.value = ''
      fillStarterAudit()
    }),
    cachedRead(automationList.key, () => automationList.fetch(), (out) => {
      scheduleAutomations.value = (out.automations ?? []).filter((automation) => !automation.audit)
        .map((automation) => ({ id: automation.automationId, name: automation.automationName }))
    }),
  ])
  if (spaces.status === 'rejected') chatSpaces.value = []
  if (runAutomations.status === 'rejected') scheduleAutomations.value = []
  if (agent.status === 'rejected') agentReady.value = false
  if (reads.status === 'rejected') {
    catalog.value = null
    catalogError.value = errorMessage(reads.reason, 'Could not read what insights can read; sources show as ids.')
  }
  fillStarterAudit()
}

/** Open the Data popup on one input of the read, or on a new one (index null). */
function openData(index: number | null): void {
  if (!canEdit.value || busy.value || !readParse.value.ok) return
  const inputs = readInputs.value
  const input = index == null ? null : inputs[index] ?? null
  if (index != null && (!input || editLimits(input).length)) return
  dataEdit.value = {
    index,
    input,
    takenNames: inputs.filter((_, at) => at !== index).map(inputName).filter(Boolean),
  }
}

/** Write the read back with these inputs; the draft's JSON is what Save and Run send. */
function writeInputs(inputs: ReadInput[]): void {
  const current = draft.value
  const parsed = readParse.value
  if (!current || !parsed.ok) return
  current.readSpecJson = serializeRead(parsed.read, inputs)
}

function saveData(input: ReadInput): void {
  const edit = dataEdit.value
  if (!edit) return
  const inputs = [...readInputs.value]
  if (edit.index == null) inputs.push(input)
  else inputs.splice(edit.index, 1, input)
  writeInputs(inputs)
  dataEdit.value = null
}

function removeInput(index: number): void {
  if (!canEdit.value || busy.value) return
  writeInputs(readInputs.value.filter((_, at) => at !== index))
}

function renameDraft(name: string): void {
  if (draft.value) draft.value.queryName = name
}

function setOnSchedule(on: boolean): void {
  if (canSchedule.value) setActive(on)
}

function openPopup(popup: Popup): void {
  if (!canEdit.value || busy.value) return
  popupError.value = ''
  activePopup.value = popup
}

function closePopup(): void {
  if (popupBusy.value) return
  activePopup.value = null
  popupError.value = ''
  preview.value = null
}

function openSchedule(): void {
  if (!canSchedule.value) return
  fillForm()
  openPopup('schedule')
  // DAR-UI-181: the people offered under Email to and Cc. Unread, the boxes still take any address.
  readQueryOnce(tenantMembers).then((out) => { members.value = out.members ?? [] }).catch(() => { members.value = [] })
}

function saveSchedule(): void {
  // Text typed but not Entered is a recipient too; a refused one keeps the popup open on its error.
  const flushed = [emailToInput.value, emailCcInput.value].map((input) => input?.commitPendingValue() ?? true)
  if (flushed.includes(false)) return
  const refusal = stageForm()
  if (refusal) popupError.value = refusal
  else closePopup()
}

async function openPreview(): Promise<void> {
  if (!savedSchedule.value) return
  openPopup('preview')
  if (activePopup.value !== 'preview') return
  popupBusy.value = true
  preview.value = null
  try {
    preview.value = await runSaved(false)
  } catch (error) {
    popupError.value = errorMessage(error, 'Could not preview.')
  } finally {
    popupBusy.value = false
  }
}

async function sendNow(): Promise<void> {
  const current = savedSchedule.value
  if (!current || popupBusy.value || !isOwner.value) return
  popupBusy.value = true
  popupError.value = ''
  try {
    preview.value = await runSaved(true)
    await reread(current.tenantQueryId)
  } catch (error) {
    popupError.value = errorMessage(error, 'Could not send.')
  } finally {
    popupBusy.value = false
  }
}

async function deleteQuery(): Promise<void> {
  const id = draft.value?.tenantQueryId
  if (!id || popupBusy.value) return
  popupBusy.value = true
  popupError.value = ''
  try {
    await scriptFacade.deleteTenantQuery({ tenantQueryId: id })
    popupBusy.value = false
    closePopup()
    void router.push({ name: 'settings-tenant-scripts' })
  } catch (error) {
    popupError.value = errorMessage(error, 'Could not delete the insight.')
  } finally {
    popupBusy.value = false
  }
}

/** Run the draft (read and script as they are on this page) on the tenant's data; nothing is sent. */
async function runDraft(): Promise<void> {
  const current = draft.value
  if (!current || busy.value || !canEdit.value || !current.scriptBody.trim()) return
  runError.value = ''
  running.value = true
  try {
    const out = await scriptFacade.runTenantQuery({
      tenantQueryId: current.tenantQueryId || undefined,
      readSpecJson: current.readSpecJson,
      scriptBody: current.scriptBody,
    })
    // A play the server turned away while busy never ran: it is a notice the next play clears, not a run.
    if (out.result?.error?.kind === 'BUSY') runError.value = out.result.error.message
    else addRun(out.result)
  } catch (error) {
    runError.value = errorMessage(error, 'Could not run the insight.')
  } finally {
    running.value = false
  }
}

/** A run's file as the CSV a send would attach, from the rows already here. */
function downloadFile(file: QueryFile): void {
  downloadTextFile(file.name, toCsv(file.columns, file.rows), 'text/csv;charset=utf-8')
}

/** One Save: the query, then its schedule when there is one and it changed. */
async function save(): Promise<void> {
  const current = draft.value
  if (!current || busy.value || !canEdit.value) return
  if (!current.queryName.trim()) {
    // Not saved: the mascot says what is missing (its words are data) and the caret goes where the name is typed.
    const [why] = hintsFor(String(route.name ?? ''), document)
    if (why) mascot.nudge(why)
    titleRef.value?.focus()
    return
  }
  saving.value = true
  pageError.value = ''
  let savedId = ''
  let scheduleSaved = false
  try {
    const out = await scriptFacade.saveTenantQuery({
      tenantQueryId: current.tenantQueryId || undefined,
      queryName: current.queryName.trim(),
      description: current.description || undefined,
      readSpecJson: current.readSpecJson,
      scriptBody: current.scriptBody,
    })
    saved.value = out.query
    savedId = out.query.tenantQueryId
    current.tenantQueryId = out.query.tenantQueryId
    current.queryName = out.query.queryName
    await persistSchedule(savedId, canSchedule.value)
    scheduleSaved = true
    baseline.value = snapshot()
  } catch (error) {
    pageError.value = savedId
      ? `The insight is saved, but its schedule step failed: ${errorMessage(error, 'try Save again.')}`
      : errorMessage(error, 'Could not save the insight.')
  } finally {
    saving.value = false
  }
  // A new query moves to its own page only once all of it saved: the move remounts the page (App keys the RouterView
  // on the full path), which would drop a refusal and the staged schedule. Held here, a retry updates the query, since
  // the draft now carries its id.
  if (!routeQueryId.value && savedId && scheduleSaved) {
    void router.replace({ name: 'settings-tenant-script', params: { tenantScriptId: savedId } })
  }
}

// Esc closes a popup; the delete popup has no cancel of WorkflowStepForm's own to catch it.
onMounted(() => {
  void load(routeQueryId.value)
  void loadChoices()
})
</script>

<style scoped>
/* Only an anchor for the mascot's save-blocked line: it must not add a box to the action row. */
.script-save {
  display: contents;
}


/* The ask box: one line to the queries agent, its Ask beside it. */
.script-ask {
  display: flex;
  align-items: flex-end;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.script-ask__field {
  display: grid;
  flex: 1;
  gap: var(--space-0);
  min-width: 0;
}

.script-ask-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* DAR-UI-138. The three numbered steps: a head with its number, title and its own actions on the right. */
.query-step {
  --surface-section-body-gap: var(--space-2);
}

.query-step__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: 2.8rem;
  padding-bottom: var(--space-1);
  border-bottom: 1px solid var(--border-soft);
}

.query-step__head h2 {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
}

.query-step__n {
  color: var(--text-dim);
  font-size: var(--type-note-size);
  font-variant-numeric: tabular-nums;
}

.query-step__hint {
  color: var(--text-dim);
  font-size: var(--type-note-size);
}

.query-step__actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

/* One bordered row per input: its name, the sentence, the remove. */
.query-reads {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.query-read {
  display: grid;
  grid-template-columns: minmax(6rem, auto) minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--static-tile-border);
  border-radius: var(--static-surface-radius);
  background: var(--static-tile-bg);
}

.query-read--empty {
  display: block;
  border-style: dashed;
  background: transparent;
  color: var(--text-muted);
  font-size: var(--type-note-size);
}

.query-read__name {
  justify-self: start;
}

.query-read__sentence {
  margin: 0;
  line-height: 2;
  overflow-wrap: anywhere;
}

/* A part of the sentence the Data popup changes: a dashed underline, a tint on hover. */
.query-read__part {
  margin: 0;
  padding: 0 var(--space-00);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  text-decoration: underline dashed;
  text-decoration-color: var(--text-dim);
  text-underline-offset: 0.3em;
  cursor: pointer;
  transition: background-color var(--motion-fast) var(--ease-out);
}

.query-read__part:hover:not(:disabled) {
  background: color-mix(in oklab, var(--static-tile-bg) 88%, var(--accent));
}

.query-read__part:focus-visible {
  outline: 2px solid color-mix(in oklab, var(--accent) 68%, transparent);
  outline-offset: 1px;
}

.query-read__part:disabled {
  cursor: default;
}

/* A kept field: a small chip at the text's height that wraps like a word (DRP-239). */
.query-read__part--field {
  padding: 0 var(--space-1-5);
  border: 1px solid color-mix(in oklab, var(--text) 14%, transparent);
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  font-size: var(--type-meta-size);
  text-decoration: none;
  line-height: 1.5;
  white-space: nowrap;
}

.query-read__keep {
  white-space: nowrap;
}

.query-read__limits {
  display: block;
  color: var(--text-muted);
  font-size: var(--type-note-size);
  line-height: 1.4;
}

/* The code with a line-number gutter. Both sides share one line height and the textarea is as tall as its lines,
   so the numbers stay beside their lines without syncing a scroll. */
.script-code {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  overflow: hidden;
  font-size: var(--type-mono-copy-size);
  line-height: 1.6;
}

.script-code__gutter {
  margin: 0;
  padding: var(--space-1-5) var(--space-1);
  list-style: none;
  border-right: 1px solid var(--border-soft);
  color: var(--text-dim);
  text-align: right;
  user-select: none;
  font-variant-numeric: tabular-nums;
}

.script-code__gutter li {
  min-width: 2ch;
  padding: 0 var(--space-00);
  border-radius: var(--radius-sm);
}

.script-code__line--error {
  background: var(--accent);
  color: var(--accent-ink);
}

.script-code__text {
  display: block;
  width: 100%;
  min-height: 0;
  margin: 0;
  padding: var(--space-1-5) var(--space-2);
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: inherit;
  white-space: pre;
  tab-size: 2;
  overflow: auto hidden;
  resize: none;
}

.script-code__text:focus-visible {
  outline: 2px solid color-mix(in oklab, var(--accent) 68%, transparent);
  outline-offset: -2px;
}

.script-docs-link {
  color: var(--text-soft);
  text-underline-offset: 0.22em;
}

.script-docs-link:hover {
  color: var(--text);
}

.script-runs {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.script-run {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.script-run--latest {
  border-color: color-mix(in oklab, var(--accent) 50%, var(--border));
}

.script-run--scheduled,
.script-run--empty {
  background: transparent;
}

.script-run--failed {
  border-style: dashed;
  border-color: var(--text);
}

.script-run--empty {
  border-style: dashed;
  color: var(--text-muted);
  font-size: var(--type-note-size);
}

.script-run__head {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  color: var(--text-dim);
  font-size: var(--type-badge-size);
  font-variant-numeric: tabular-nums;
}

.script-run__out {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--type-mono-copy-size);
}

.script-run__summary {
  margin: 0;
  overflow-wrap: anywhere;
}

/* The summary and each file's download share one line (Aditi 2026-12-10). */
.script-run__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  min-width: 0;
}

.script-run__downloads {
  display: flex;
  flex: none;
  gap: var(--space-0);
  margin-left: auto;
}

.script-run__logs {
  margin: 0;
  padding-left: var(--space-3);
  color: var(--text-soft);
  font-size: var(--type-mono-copy-size);
}

.script-run__meta {
  color: var(--text-dim);
  font-size: var(--type-badge-size);
}

.script-sample {
  white-space: pre;
  tab-size: 2;
  overflow-x: auto;
}

.script-popup-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
}

/* DAR-UI-187: the schedule popup's two groups, set apart by space and one hairline, never boxes. */
.script-schedule-group {
  /* The popup's form lines its children up at the start, content-sized; a group takes the full width. */
  width: 100%;
  display: grid;
  gap: var(--space-2);
}

.script-schedule-group--send {
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-soft);
}

.script-schedule-eyebrow {
  color: var(--text-dim);
  font-size: var(--type-eyebrow-size);
  letter-spacing: var(--type-eyebrow-tracking);
  text-transform: uppercase;
}

.script-schedule-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: var(--space-1);
}

.script-schedule-day {
  min-height: 2.6rem;
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-dim);
  font: inherit;
  cursor: pointer;
  transition: border-color var(--motion-fast) var(--ease-out), background-color var(--motion-fast) var(--ease-out);
}

.script-schedule-day:hover {
  border-color: var(--border);
  color: var(--text-soft);
}

.script-schedule-day--on,
.script-schedule-day--on:hover {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

/* To and Cc: the label in its own narrow column, so wrapped pills start under the first one. */
.script-schedule-recipients {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
  column-gap: var(--space-2);
  align-items: start;
}

.script-schedule-recipients-label {
  padding-top: var(--space-1);
  color: var(--text-dim);
  font-size: var(--type-label-size);
}

.script-preview-text {
  margin: 0;
  padding: var(--space-2);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 560px) {
  .script-popup-pair {
    grid-template-columns: minmax(0, 1fr);
  }

  /* An input's row stacks: its name and remove on top, the sentence under them. */
  .query-read {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-1);
  }

  .query-read__sentence {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .query-step__head {
    flex-wrap: wrap;
  }
}
</style>
