<template>
  <Teleport to="body">
    <div class="command-overlay app-popup-backdrop" @click.self="close">
      <section
        :class="['command-panel', { 'command-panel--keyboard': interactionMode === 'keyboard' }]"
        role="dialog"
        aria-modal="true"
        aria-label="Command launcher"
        @keydown="handlePanelKeydown"
      >
        <header class="command-head">
          <label class="sr-only" for="command-palette-search">Search pages and workflows</label>
          <input
            id="command-palette-search"
            ref="searchInput"
            v-model="query"
            type="text"
            name="command-search"
            class="command-input"
            role="combobox"
            aria-autocomplete="list"
            :aria-activedescendant="activeActionDomId"
            :aria-controls="resultsListId"
            aria-describedby="command-palette-hint"
            aria-expanded="true"
            inputmode="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="Search pages, workflows, settings, or common terms…"
          />
          <button type="button" class="ghost-btn" @click="close">Close</button>
        </header>

        <p id="command-palette-hint" class="sr-only">
          Up and down arrows move through results, Enter opens the selected one, and typing a
          slash lists commands.
        </p>
        <p class="command-keyline" aria-hidden="true">
          <span>&#8593;&#8595; move</span>
          <span>&#8629; open</span>
          <span>/ commands</span>
        </p>
        <p v-if="showDataSearchLoading" class="mono-copy" role="status">Searching records...</p>
        <p v-if="slashNotice" class="mono-copy" role="status">{{ slashNotice }}</p>

        <div v-if="grouped.length === 0 && !slashNotice" class="empty-state compact">
          <h3>No matching results</h3>
          <p>Try words like compare files, API key, schema upload, or SFTP.</p>
        </div>

        <div v-else :id="resultsListId" class="command-results">
          <div v-for="group in grouped" :key="group.name" class="command-group">
            <p v-if="showGroupLabels" class="command-group-label">{{ group.name }}</p>
            <div class="stack-sm">
              <button
                v-for="row in group.rows"
                :id="getActionDomId(row.id)"
                :key="row.id"
                :ref="setActionRef"
                type="button"
                :aria-current="row.id === activeActionId ? 'true' : undefined"
                :aria-disabled="row.disabled ? 'true' : undefined"
                :data-needs="row.needs"
                :class="['command-item', { 'command-item--active': row.id === activeActionId }]"
                @focus="handleActionFocus(row.id)"
                @mouseenter="handleActionMouseenter(row.id)"
                @click="execute(row)"
              >
                <span>{{ row.label }}</span>
                <span class="muted-copy">{{ row.description }}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUpdate, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { rankCommandActions } from '../../lib/commandSearch'
import {
  DEFAULT_SLASH_COMMANDS,
  resolveSlashResults,
  SLASH_PREFIX,
  type SlashCommandContext,
  type SlashResultRow,
} from '../../lib/slashCommands'
import type { CommandNeeds, GatedCommandAction } from '../../lib/commandDataSearch'

/** The shell mounts the palette only while it is open (App.vue's v-if), so each opening starts fresh. */
const props = defineProps<{
  /** DAR-UI-119. What the search box holds when the palette opens, e.g. '/switch-tenant '. */
  initialQuery?: string
  /** DAR-UI-173: an action the role can't take comes in `disabled`, with the access it `needs`; it stays listed. */
  actions: GatedCommandAction[]
  recentCommandIds?: string[]
  dataSearchLoading?: boolean
  slashContext?: SlashCommandContext
}>()

const emit = defineEmits<{
  close: []
  execute: [action: GatedCommandAction]
  runSlash: [row: SlashResultRow]
}>()

/** A navigation result and a slash result share one list so keyboard nav stays a single code path. */
interface PaletteRow {
  id: string
  label: string
  description: string
  group: string
  kind: 'action' | 'command' | 'option' | 'run'
  /** Listed, reachable by the arrow keys, but Enter and click do nothing (DAR-UI-173). */
  disabled: boolean
  needs: CommandNeeds | undefined
  action: GatedCommandAction | null
  slashRow: SlashResultRow | null
}

const EMPTY_SLASH_CONTEXT: SlashCommandContext = { availableTenants: [], activeTenantUserGroupId: null }

const query = ref(props.initialQuery ?? '')
const activeIndex = ref(-1)
const actionRefs = ref<HTMLButtonElement[]>([])
const searchInput = ref<HTMLInputElement | null>(null)
const interactionMode = ref<'keyboard' | 'pointer'>('keyboard')
const resultsListId = 'command-palette-results'

const slashResolution = computed(() =>
  resolveSlashResults(query.value, DEFAULT_SLASH_COMMANDS, props.slashContext ?? EMPTY_SLASH_CONTEXT),
)
const isSlashMode = computed(() => slashResolution.value.isSlashQuery)
const slashNotice = computed(() => (isSlashMode.value ? slashResolution.value.notice : null))

/**
 * Ranked, but NOT the order anything is drawn in: rankCommandActions scores rows without regard
 * to their group, so a Data hit can land between two Navigate hits. Grouping below is what the
 * operator actually sees, so grouping is what keyboard navigation counts in.
 */
const rankedRows = computed<PaletteRow[]>(() => {
  if (isSlashMode.value) {
    return slashResolution.value.rows.map((slashRow) => ({
      id: slashRow.id,
      label: slashRow.label,
      description: slashRow.description,
      group: 'Commands',
      kind: slashRow.kind,
      disabled: false,
      needs: undefined,
      action: null,
      slashRow,
    }))
  }

  // Ranking returns the very objects it was given, so the gate fields ride along.
  const ranked = rankCommandActions(props.actions, query.value, props.recentCommandIds ?? []) as GatedCommandAction[]
  return ranked.map((action) => ({
    id: action.id,
    label: action.label,
    description: action.description,
    group: action.group,
    kind: 'action' as const,
    disabled: action.disabled === true,
    needs: action.needs,
    action,
    slashRow: null,
  }))
})

const grouped = computed(() => {
  const groups: Array<{ name: string; rows: PaletteRow[] }> = []

  for (const row of rankedRows.value) {
    const existing = groups.find((item) => item.name === row.group)
    if (existing) {
      existing.rows.push(row)
    } else {
      groups.push({ name: row.group, rows: [row] })
    }
  }

  return groups
})

/**
 * The one order that counts. activeIndex indexes this, and actionRefs is filled in render order,
 * so the two must be the same list or the arrow keys scroll to a row other than the highlighted
 * one. Reading it back out of the groups is what keeps them the same list. The leading group is
 * the one holding the top-ranked row, so rows[0] is still the best match.
 */
const rows = computed<PaletteRow[]>(() => grouped.value.flatMap((group) => group.rows))

const activeActionId = computed(() => rows.value[activeIndex.value]?.id ?? null)
const activeActionDomId = computed(() => (activeActionId.value ? getActionDomId(activeActionId.value) : undefined))

const showGroupLabels = computed(() => grouped.value.length > 1)
const showDataSearchLoading = computed(
  () => props.dataSearchLoading === true && query.value.trim().length > 0 && !isSlashMode.value,
)

onBeforeUpdate(() => {
  actionRefs.value = []
})

function setActionRef(element: Element | ComponentPublicInstance | null): void {
  if (element instanceof HTMLButtonElement) {
    actionRefs.value.push(element)
  }
}

function close(): void {
  emit('close')
}

function getActionDomId(actionId: string): string {
  return `command-palette-option-${actionId}`
}

/**
 * The text that typing this row out in full would produce. A command row stops at the trailing
 * space that opens argument mode; an option row spells out its label so Enter can confirm it; a
 * run row is already whole.
 */
function completionFor(row: PaletteRow): string | null {
  if (!row.slashRow) return null
  // A run row completes to the bare name and stops. The trailing space IS argument mode, so adding
  // one to a command that takes no argument would push it straight past itself.
  if (row.kind === 'run') return `${SLASH_PREFIX}${row.slashRow.commandName}`

  const prefix = `${SLASH_PREFIX}${row.slashRow.commandName} `
  return row.kind === 'command' ? prefix : `${prefix}${row.label}`
}

function completeInput(row: PaletteRow): void {
  const completion = completionFor(row)
  if (completion === null) return

  query.value = completion
  void nextTick(() => {
    searchInput.value?.focus()
  })
}

function execute(row: PaletteRow): void {
  if (row.disabled) return
  if (row.kind === 'action' && row.action) {
    emit('execute', row.action)
    return
  }

  // A command row names a command that still needs its argument, so Enter completes the input to
  // `/name ` and hands the user straight to the argument list. Option and run rows run.
  if (row.kind === 'command') {
    completeInput(row)
    return
  }

  if (row.slashRow) emit('runSlash', row.slashRow)
}

function resetActiveIndex(): void {
  activeIndex.value = rows.value.length > 0 ? 0 : -1
}

function moveActive(delta: number): void {
  const resultCount = rows.value.length
  if (resultCount === 0) return

  interactionMode.value = 'keyboard'
  const currentIndex = activeIndex.value >= 0 ? activeIndex.value : 0
  activeIndex.value = (currentIndex + delta + resultCount) % resultCount
}

function setActiveIndexById(actionId: string): void {
  const nextIndex = rows.value.findIndex((row) => row.id === actionId)
  if (nextIndex >= 0) {
    activeIndex.value = nextIndex
  }
}

function handleActionFocus(actionId: string): void {
  setActiveIndexById(actionId)
}

function handleActionMouseenter(actionId: string): void {
  interactionMode.value = 'pointer'
  setActiveIndexById(actionId)
}

function focusActiveAction(): void {
  void nextTick(() => {
    actionRefs.value[activeIndex.value]?.focus()
  })
}

function handlePanelKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return

  const target = event.target
  const searchIsFocused = target === searchInput.value
  const actionButtonIsFocused = target instanceof HTMLButtonElement && actionRefs.value.includes(target)

  switch (event.key) {
    case 'ArrowDown':
      if (!searchIsFocused && !actionButtonIsFocused) return
      event.preventDefault()
      moveActive(1)
      if (actionButtonIsFocused) focusActiveAction()
      return
    case 'ArrowUp':
      if (!searchIsFocused && !actionButtonIsFocused) return
      event.preventDefault()
      moveActive(-1)
      if (actionButtonIsFocused) focusActiveAction()
      return
    case 'Tab':
      // Tab only means "complete" while a slash command is being typed. Outside slash mode it stays
      // the browser's focus key, and Shift+Tab always does, so the palette never traps focus.
      if (!searchIsFocused && !actionButtonIsFocused) return
      if (!isSlashMode.value || event.shiftKey) return
      event.preventDefault()
      completeActive()
      return
    case 'Enter':
      if (!searchIsFocused) return
      event.preventDefault()
      executeActive()
      return
    default:
      return
  }
}

function readActiveRow(): PaletteRow | null {
  return (activeIndex.value >= 0 ? rows.value[activeIndex.value] : rows.value[0]) ?? null
}

function executeActive(): void {
  const activeRow = readActiveRow()
  if (!activeRow) return
  execute(activeRow)
}

function completeActive(): void {
  const activeRow = readActiveRow()
  if (!activeRow) return
  completeInput(activeRow)
}

watch(
  rows,
  (nextRows) => {
    if (nextRows.length === 0) {
      activeIndex.value = -1
      return
    }

    if (activeIndex.value < 0 || activeIndex.value >= nextRows.length) {
      activeIndex.value = 0
    }
  },
  { immediate: true },
)

watch(query, () => {
  interactionMode.value = 'keyboard'
  resetActiveIndex()
})

watch(activeIndex, async (nextIndex) => {
  if (nextIndex < 0) return

  await nextTick()
  actionRefs.value[nextIndex]?.scrollIntoView?.({ block: 'nearest' })
})

onMounted(() => {
  searchInput.value?.focus()
})
</script>

<style scoped>
/* DAR-UI-173: the shared disabled look (src/style.css). It keeps the pointer so hover still reaches the mascot. */
.command-item[aria-disabled='true'] {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
