<template>
  <div
    class="popup-workflow-overlay"
    role="dialog"
    v-dialog-focus
    aria-modal="true"
    aria-labelledby="connection-diagnostics-title"
    data-testid="connection-diagnostics-popup"
    @click.self="requestClose"
  >
    <section class="popup-workflow-modal workflow-panel connection-diagnostics-popup">
      <header class="workflow-panel-header connection-diagnostics-header section-header-row">
        <h2 id="connection-diagnostics-title">Diagnostics</h2>
        <button
          type="button"
          class="app-icon-action connection-diagnostics-close"
          data-testid="connection-diagnostics-close"
          aria-label="Close diagnostics"
          @click="requestClose"
        >
          <AppIcon name="close" />
        </button>
      </header>

      <div aria-live="polite" data-testid="connection-diagnostics-body">
        <InlineValidation v-if="error" tone="error" :message="error" />

        <p
          v-else-if="!available"
          class="section-note"
          data-testid="connection-diagnostics-unavailable"
        >
          Diagnostics are not available for this connector.
        </p>

        <template v-else>
          <!-- The answer first; the checks below are the evidence for it. -->
          <p class="connection-diagnostics-verdict" data-testid="connection-diagnostics-verdict">
            {{ headline }}
          </p>
          <p class="connection-diagnostics-summary" data-testid="connection-diagnostics-summary">
            {{ summary }}
          </p>

          <ul class="connection-diagnostics-rail" data-testid="connection-diagnostics-checks">
            <li
              v-for="check in checks"
              :key="check.key"
              class="connection-diagnostics-step"
              data-testid="connection-diagnostics-check"
              :data-check-key="check.key"
              :data-check-status="check.status"
            >
              <!-- A skipped check was not checked, so its node stays empty; the status reaches a reader as words below. -->
              <span class="connection-diagnostics-node" aria-hidden="true">
                <AppIcon v-if="check.status === 'PASS'" name="check" />
                <AppIcon v-else-if="check.status === 'FAIL'" name="close" />
              </span>
              <div class="connection-diagnostics-step-body">
                <span class="connection-diagnostics-label">{{ check.label }}</span>
                <!-- The glyph is decorative and the palette is monochrome, so the status has to
                     reach a screen reader as words. -->
                <span class="sr-only">{{ statusLabel(check.status) }}</span>
                <p v-if="check.detail" class="connection-diagnostics-detail">{{ check.detail }}</p>
              </div>
            </li>

            <li
              v-if="running"
              class="connection-diagnostics-step connection-diagnostics-step--running"
              data-testid="connection-diagnostics-running"
            >
              <span class="connection-diagnostics-node" aria-hidden="true">·</span>
              <div class="connection-diagnostics-step-body">
                <span class="connection-diagnostics-label">Checking…</span>
              </div>
            </li>
          </ul>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '../../components/ui/AppIcon.vue'
import { computed, onBeforeUnmount } from 'vue'
import InlineValidation from '../ui/InlineValidation.vue'
import type { ConnectionCheck, ConnectionCheckStatus } from '../../lib/api/types'
import { vDialogFocus } from '../../directives/vDialogFocus'

const props = defineProps<{
  running: boolean
  available: boolean
  connectionOk: boolean
  checks: ConnectionCheck[]
  error: string | null
}>()

const emit = defineEmits<{ (event: 'close'): void }>()


// The popup never dismisses itself, on any outcome. A passing result is still something an
// operator reads, so it waits to be closed.
function requestClose(): void {
  emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    requestClose()
  }
}

window.addEventListener('keydown', onKeydown)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})

const headline = computed(() => {
  if (props.running) return 'Running diagnostics…'
  return props.connectionOk ? 'Connection is valid.' : 'Connection is not usable.'
})

function plural(count: number): string {
  return count === 1 ? 'check' : 'checks'
}

/**
 * Deliberately gives no total while the run is in flight. Checks arrive stage by stage and the
 * server does not announce how many are coming, so "2 of 4" would mean hardcoding a per-connector
 * stage count here — the exact connector knowledge this component is built to avoid.
 */
const summary = computed(() => {
  const counted = props.checks.length
  if (props.running) {
    return counted === 0 ? 'Starting…' : `${counted} ${plural(counted)} complete`
  }

  const passed = props.checks.filter((check) => check.status === 'PASS').length
  const skipped = props.checks.filter((check) => check.status === 'SKIP').length
  const firstFailed = props.checks.find((check) => check.status === 'FAIL')

  // A skipped check was not checked, so it is always counted: a clean summary never hides one.
  const skippedTally = skipped > 0 ? `, ${skipped} skipped` : ''
  if (!firstFailed) return `${passed} ${plural(passed)} passed${skippedTally}`

  // Name what broke: it is the one thing the operator has to act on.
  return `${firstFailed.label} failed · ${passed} passed${skippedTally}`
})

function statusLabel(status: ConnectionCheckStatus): string {
  if (status === 'PASS') return 'Passed'
  if (status === 'FAIL') return 'Failed'
  return 'Skipped'
}
</script>

<style scoped>

.connection-diagnostics-verdict {
  /* A 4px optical nudge. --space-1 is 6.4px, which is visibly looser at this density. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  margin: 0 0 4px;
  /* Display text. The nearest role (--type-tile-size) is 1.12px away, past the point where folding is invisible. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  font-size: 1.05rem;
  font-weight: 400;
}

.connection-diagnostics-summary {
  margin: 0 0 var(--space-3);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
  font-size: var(--type-table-head-size);
}

/*
 * A rail rather than a stack of cards: the checks arrive in sequence, and a connecting line says
 * "sequence" where separate tiles say "collection". The line is drawn once on the list, not per
 * step, so it cannot fragment as rows stream in.
 */
.connection-diagnostics-rail {
  position: relative;
  list-style: none;
  margin: 0;
  /* A pixel value aligning this with an adjacent icon column, not scale spacing. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  padding: 0 0 0 26px;
}

.connection-diagnostics-rail::before {
  content: '';
  position: absolute;
  left: 9px;
  top: 9px;
  bottom: 12px;
  width: 1px;
  background: var(--border);
}

.connection-diagnostics-step {
  position: relative;
  padding-bottom: var(--space-3);
  font-size: var(--type-note-size);
}

.connection-diagnostics-step:last-child {
  padding-bottom: 0;
}

.connection-diagnostics-node {
  position: absolute;
  left: -26px;
  top: -1px;
  width: 19px;
  height: 19px;
  display: grid;
  place-items: center;
  line-height: 17px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  /* Opaque, so the node sits on the rail rather than the rail crossing through it. */
  background: var(--surface);
  font-size: var(--type-table-head-size);
  color: var(--text-soft);
}

.connection-diagnostics-node svg {
  width: 0.6rem;
  height: 0.6rem;
}

.connection-diagnostics-step[data-check-status='FAIL'] .connection-diagnostics-node {
  border-color: var(--text-soft);
  color: var(--text);
}

.connection-diagnostics-step--running {
  color: var(--text-muted);
}

.connection-diagnostics-step--running .connection-diagnostics-node {
  border-style: dashed;
  color: var(--text-muted);
}

.connection-diagnostics-step-body {
  min-width: 0;
}

.connection-diagnostics-detail {
  /* A 3px optical nudge. --space-1 is 6.4px, more than double. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  margin: 3px 0 0;
  color: var(--text-muted);
  font-size: var(--type-summary-label-size);
  overflow-wrap: anywhere;
}
</style>
