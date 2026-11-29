<template>
  <!-- S99-122: the timezone popup the tenant and user settings pages each drew. Rendered outside the page's frame, which
       blurs while it is open. Test ids come in as props so each page source still names them. -->
  <div
    class="popup-workflow-overlay"
    role="dialog"
    v-dialog-focus
    aria-modal="true"
    :aria-labelledby="titleId"
    @click.self="emit('cancel')"
  >
    <section class="popup-workflow-modal workflow-panel">
      <header class="workflow-panel-header">
        <h2 :id="titleId">Timezone</h2>
      </header>

      <div class="workflow-step-wrapper">
        <WorkflowStepForm
          :class="['workflow-form--popup-compact', { 'workflow-form--edit-single-page workflow-form--dense-popup': dense }]"
          :question="question"
          :primary-label="primaryLabel"
          primary-action-variant="save"
          :primary-test-id="primaryTestId"
          :submit-disabled="submitDisabled ?? saving"
          :show-primary-action="!readOnly"
          :show-enter-hint="showEnterHint"
          show-cancel-action
          :cancel-label="cancelLabel"
          :cancel-test-id="cancelTestId"
          @cancel="emit('cancel')"
          @submit="emit('submit')"
        >
          <InlineValidation v-if="error" tone="error" :message="error" />
          <label class="wizard-input-shell">
            <span class="workflow-context-label">Timezone</span>
            <AppSelect
              v-model="timeZone"
              :options="options"
              :disabled="readOnly || saving"
              searchable
              search-placeholder="Search timezones"
              :test-id="selectTestId"
            />
          </label>
        </WorkflowStepForm>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import AppSelect, { type AppSelectOption } from '../ui/AppSelect.vue'
import InlineValidation from '../ui/InlineValidation.vue'
import WorkflowStepForm from '../workflow/WorkflowStepForm.vue'
import { vDialogFocus } from '../../directives/vDialogFocus'

withDefaults(defineProps<{
  titleId: string
  question: string
  options: AppSelectOption[]
  primaryLabel: string
  saving: boolean
  error: string | null
  primaryTestId: string
  cancelTestId: string
  selectTestId: string
  /** Defaults to `saving`. */
  submitDisabled?: boolean
  /** No save, and the select is disabled (a tenant member who cannot edit settings). */
  readOnly?: boolean
  /** The tenant page's denser single-page form. */
  dense?: boolean
  showEnterHint?: boolean
  cancelLabel?: string
}>(), { submitDisabled: undefined, readOnly: false, dense: false, showEnterHint: true, cancelLabel: undefined })

const timeZone = defineModel<string>({ required: true })

const emit = defineEmits<{ cancel: []; submit: [] }>()
</script>
