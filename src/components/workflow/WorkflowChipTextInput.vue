<template>
  <!-- DAR-UI-181: with suggestions, focus opens a list of them under the box (the schedule's people), narrowed by what is
       typed; a pick or Enter on a highlighted one adds it as a chip, Enter with none adds the typed text. -->
  <!-- DAR-UI-187: inline puts the pills first and the input after them on one underlined line, wrapping in its own
       column (the schedule's To and Cc). -->
  <div
    class="workflow-chip-text"
    :class="{ 'workflow-chip-text--inline': inline }"
    :data-enter-submit="menuOpen ? 'off' : undefined"
  >
    <input
      type="text"
      :data-testid="testId || 'workflow-chip-text-input'"
      class="wizard-answer-control workflow-chip-text-input"
      :placeholder="placeholder"
      :disabled="disabled"
      v-model="pendingValue"
      :role="suggestions.length ? 'combobox' : undefined"
      :aria-expanded="suggestions.length ? menuOpen : undefined"
      :aria-controls="menuOpen ? listboxId : undefined"
      :aria-activedescendant="menuOpen && activeIndex >= 0 ? optionId(activeIndex) : undefined"
      aria-autocomplete="list"
      @focus="focused = true"
      @keydown.enter.prevent="pickActiveOrCommit"
      @keydown.down.prevent="moveActive(1)"
      @keydown.up.prevent="moveActive(-1)"
      @keydown.escape="closeMenu"
      @blur="onBlur"
    />
    <div v-if="menuOpen" :id="listboxId" class="workflow-select-menu workflow-chip-text-menu" role="listbox">
      <button
        v-for="(option, index) in matches"
        :id="optionId(index)"
        :key="option.value"
        type="button"
        tabindex="-1"
        role="option"
        class="workflow-select-option workflow-chip-text-option"
        :class="{ 'workflow-select-option--selected': index === activeIndex }"
        :aria-selected="index === activeIndex ? 'true' : 'false'"
        data-testid="workflow-chip-text-option"
        @mousedown.prevent="pick(option.value)"
      >
        <span v-if="option.label">{{ option.label }}</span>
        <span :class="{ 'workflow-chip-text-option-sub': option.label }">{{ option.value }}</span>
      </button>
    </div>
    <div v-if="modelValue.length" class="workflow-select-chip-row">
      <span
        v-for="value in modelValue"
        :key="value"
        data-testid="workflow-chip-text-chip"
        class="workflow-select-chip"
      >
        {{ value }}
        <button
          type="button"
          data-testid="workflow-chip-text-chip-remove"
          class="workflow-select-chip-remove"
          :aria-label="`Remove ${value}`"
          @click="removeChip(value)"
        ><AppIcon name="close" /></button>
      </span>
    </div>
  </div>
</template>

<script lang="ts">
export interface ChipSuggestion {
  value: string
  label?: string | null
}
</script>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AppIcon from '../ui/AppIcon.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    placeholder: string
    disabled?: boolean
    testId?: string
    /** Pills first, then the input, on one underlined line (DAR-UI-187). */
    inline?: boolean
    /** A value it refuses stays typed, and `reject` names it, rather than becoming a chip. */
    accept?: (value: string) => boolean
    /** Values offered under the box (a label shown above the value), picked as they are; typed text still commits. */
    suggestions?: readonly ChipSuggestion[]
    /** Typed or pasted text splits on this into one chip per part (a list of addresses); one refused part adds none. */
    splitOn?: RegExp
  }>(),
  {
    disabled: false,
    testId: '',
    accept: () => true,
    suggestions: () => [],
    splitOn: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  'update:pending': [value: string]
  reject: [value: string]
}>()

const pendingValue = ref('')
const focused = ref(false)
const dismissed = ref(false)
const activeIndex = ref(-1)
const listboxId = useId()

/** The suggestions not yet chosen whose value or label holds the typed text, case aside. */
const matches = computed(() => {
  const typed = pendingValue.value.trim().toLowerCase()
  return props.suggestions.filter((option) => !props.modelValue.includes(option.value)
    && (!typed || option.value.toLowerCase().includes(typed) || Boolean(option.label?.toLowerCase().includes(typed))))
})
const menuOpen = computed(() => focused.value && !dismissed.value && !props.disabled && matches.value.length > 0)

const optionId = (index: number) => `${listboxId}-${index}`

// Typing reopens a list Escape closed, and a new set of matches starts with none highlighted.
watch(pendingValue, () => { dismissed.value = false })
watch(matches, () => { activeIndex.value = -1 })

function moveActive(step: number): void {
  if (!menuOpen.value) { dismissed.value = false; return }
  const count = matches.value.length
  activeIndex.value = activeIndex.value < 0 ? (step > 0 ? 0 : count - 1) : (activeIndex.value + step + count) % count
}

function closeMenu(event: KeyboardEvent): void {
  if (!menuOpen.value) return
  event.preventDefault()
  dismissed.value = true
}

function pick(value: string): void {
  emit('update:modelValue', [...props.modelValue, value])
  pendingValue.value = ''
}

function pickActiveOrCommit(): void {
  const option = menuOpen.value ? matches.value[activeIndex.value] : undefined
  if (option) pick(option.value)
  else commitPendingValue()
}

function onBlur(): void {
  focused.value = false
  dismissed.value = false
  commitPendingValue()
}

// Report uncommitted text upward so a step can tell "typed but not Entered" apart from "empty".
// Without this the wizard's canProceed sees only committed chips, disables its own OK button, and
// the operator cannot submit OR blur their way out of it -- a disabled button receives no mouse
// events and takes no focus, so @blur below never fires either.
watch(pendingValue, (value) => emit('update:pending', value))

// False when typed text was refused and is still in the box, so a parent's save can stop on it.
function commitPendingValue(): boolean {
  const trimmed = pendingValue.value.trim()
  const parts = (props.splitOn ? trimmed.split(props.splitOn) : [trimmed]).map((part) => part.trim())
  const fresh = [...new Set(parts.filter((part) => part && !props.modelValue.includes(part)))]
  if (!fresh.length) {
    pendingValue.value = trimmed && props.splitOn ? '' : pendingValue.value
    return true
  }
  const refused = fresh.find((part) => !props.accept(part))
  if (refused) {
    emit('reject', refused)
    return false
  }

  emit('update:modelValue', [...props.modelValue, ...fresh])
  pendingValue.value = ''
  return true
}

function removeChip(value: string): void {
  emit('update:modelValue', props.modelValue.filter((entry) => entry !== value))
}

// Typed text only becomes a chip on Enter, so anything still pending when the step is submitted
// would be silently dropped -- and because the step's canProceed reads the committed chips, the
// operator gets a Next button that does nothing rather than an error. @blur covers the ordinary
// browser sequence (pointerdown blurs the input before the button's click fires); this exposed
// flush is what a parent calls to guarantee it regardless of where focus happens to be.
defineExpose({ commitPendingValue })
</script>

<style scoped>
.workflow-chip-text {
  position: relative;
  display: grid;
  gap: var(--space-00);
}

/* Panel and option look in style.css (the selects' menu); this one hangs under the box and scrolls itself. */
.workflow-chip-text-menu {
  top: calc(2.6rem + 0.35rem);
  display: grid;
  max-height: min(16rem, 40vh);
  overflow: auto;
}

.workflow-chip-text-option {
  display: grid;
  gap: var(--space-00);
}

.workflow-chip-text-option-sub {
  color: var(--text-dim);
  font-size: var(--type-meta-size);
}

.workflow-chip-text-input {
  width: 100%;
}

/* DAR-UI-187: the row's pills become the line's items and sit before the input; the underline moves to the line. */
.workflow-chip-text--inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1-5);
  padding-bottom: var(--space-1-5);
  border-bottom: 1px solid var(--border-soft);
}

.workflow-chip-text--inline .workflow-select-chip-row {
  display: contents;
}

.workflow-chip-text--inline .workflow-select-chip {
  order: -1;
}

/* Doubled class: the popup form's own underline rule on .wizard-answer-control is as specific as one class pair,
   and it must lose here, or the input keeps its underline under the line's. */
.workflow-chip-text.workflow-chip-text--inline .workflow-chip-text-input {
  flex: 1 1 10rem;
  width: auto;
  min-width: 0;
  padding-bottom: 0;
  border-bottom: 0;
}

.workflow-chip-text--inline .workflow-chip-text-menu {
  top: calc(100% + 0.35rem);
}
</style>
