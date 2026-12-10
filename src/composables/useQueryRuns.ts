// DAR-UI-138, DAR-OPS-029 U09. A query page's runs from this visit: the newest three, each with its files' rows, and
// the words the Result step shows for them. Nothing here is saved; leaving the page clears them.
import { computed, ref } from 'vue'
import type { QueryError, QueryFile, QueryOutcomeFile, QueryRun } from '../lib/api/scriptTypes'
import { statusWords } from '../lib/scriptDeployment'
import { countLabel } from '../lib/utils/strings'

export interface QueryRunCell {
  n: number
  run: QueryRun
  meta: string
}

const MAX_RUNS = 3
const READ_KINDS: ReadonlySet<string> = new Set(['READ_ERROR', 'READ_NOT_ALLOWED', 'READ_TOO_LARGE'])

/** A read failure names its kind; a script error names its line. */
export function queryErrorText(error: QueryError): string {
  if (READ_KINDS.has(error.kind)) return `${statusWords(error.kind)}: ${error.message}`
  return `${error.line ? `Line ${error.line}: ` : ''}${error.message}`
}

export function rowsWords(count: number): string {
  return countLabel(count, 'row')
}

/** DRP-188. A schedule outcome's file as a QueryFile: a preview's first rows as they came, a send's full rows. */
export function outcomeFile(file: QueryOutcomeFile): QueryFile {
  const rows = file.previewRows ?? file.rows ?? []
  return {
    name: file.name,
    columns: file.columns ?? [],
    rowCount: file.rowCount ?? file.rows?.length ?? rows.length,
    rows,
  }
}

/** "120 units · 9 ms": what the run cost. */
export function runMeta(run: QueryRun): string {
  return [
    ...(run.units != null ? [`${run.units.toLocaleString()} units`] : []),
    ...(run.elapsedMs != null ? [`${run.elapsedMs} ms`] : []),
  ].join(' · ')
}

export function useQueryRuns() {
  const runs = ref<QueryRunCell[]>([])
  let runCount = 0
  /** The line the newest run's script error names, for the gutter. */
  const errorLine = computed(() => runs.value[0]?.run.error?.line ?? null)

  function addRun(run: QueryRun): void {
    runCount += 1
    runs.value = [{ n: runCount, run, meta: runMeta(run) }, ...runs.value].slice(0, MAX_RUNS)
  }

  return { runs, errorLine, addRun }
}
