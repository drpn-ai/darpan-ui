<template>
  <div class="query-file" :data-testid="fileTestId">
    <span class="query-file__head" :class="{ 'query-file__head--actions-only': !showName }">
      <span v-if="showName" class="query-file__name">{{ file.name }} · {{ rowsWords(file.rowCount) }}</span>
      <slot name="actions" />
    </span>
    <div class="query-file__table-wrap">
      <table class="query-file__table">
        <thead>
          <tr><th v-for="column in file.columns" :key="column" scope="col">{{ column }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(row, rowIndex) in shownRows" :key="rowIndex" :data-testid="rowTestId">
            <td v-for="(value, valueIndex) in row" :key="valueIndex">{{ cellText(value) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <span v-if="moreRows > 0" class="query-file__more" data-testid="query-file-more">… {{ countLabel(moreRows, 'more row') }}</span>
  </div>
</template>

<script setup lang="ts">
// DAR-UI-138, DRP-188, DAR-UI-188. One file a query made: its name and row count (send preview only), the header row, and its rows. The
// Result step shows every row, in a box that scrolls; the send preview caps them (5) and says how many more there are.
import { computed } from 'vue'
import { rowsWords } from '../../composables/useQueryRuns'
import type { QueryFile } from '../../lib/api/scriptTypes'
import { cellText } from '../../lib/csv'
import { countLabel } from '../../lib/utils/strings'

const props = withDefaults(defineProps<{
  file: QueryFile
  /** At most this many rows, then "… N more rows". Unset: every row, no count. */
  limit?: number
  /** The "name · N rows" line. The Result step leaves it out (Aditi 2026-12-10); the send preview keeps it. */
  showName?: boolean
  fileTestId?: string
  rowTestId?: string
}>(), {
  limit: undefined,
  showName: true,
  fileTestId: 'query-file',
  rowTestId: 'query-file-row',
})

const shownRows = computed(() => (props.limit == null ? props.file.rows : props.file.rows.slice(0, props.limit)))
const moreRows = computed(() => (props.limit == null ? 0 : props.file.rowCount - shownRows.value.length))
</script>

<style scoped>
.query-file {
  display: grid;
  gap: var(--space-0);
  min-width: 0;
}

.query-file__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  min-width: 0;
}

.query-file__head--actions-only {
  justify-content: flex-end;
}

.query-file__name,
.query-file__more {
  color: var(--text-soft);
  font-size: var(--type-note-size);
}

/* The app table's header and rules, small and scrolling sideways. */
.query-file__table-wrap {
  max-height: 16rem;
  overflow: auto;
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
}

.query-file__table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--type-mono-copy-size);
}

.query-file__table th,
.query-file__table td {
  padding: var(--space-00) var(--space-1);
  border-bottom: 1px solid var(--border-soft);
  text-align: left;
  white-space: nowrap;
}

/* The header as the file will carry it: no uppercasing, so its case can be checked before it is sent. */
.query-file__table th {
  position: sticky;
  top: 0;
  color: var(--text-muted);
  font-size: var(--type-table-head-size);
  font-weight: inherit;
  background: var(--surface-2);
}
</style>
