import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import AppSelect from '../AppSelect.vue'
import WorkflowSelect from '../../workflow/WorkflowSelect.vue'
import { shouldAbortWorkflowOnEscape } from '../../../lib/keyboard'

// OC251: a wizard card focuses its select's trigger. The trigger marked every Esc handled, even with its menu closed,
// so the shell (App.vue, on window) never left the wizard until the person clicked away. Closed, Esc is the shell's;
// open, it closes only the menu.
const options = [
  { value: 'A', label: 'Alpha' },
  { value: 'B', label: 'Beta' },
]

let wrapper: VueWrapper | null = null
let shellSaw: boolean[] = []
function shell(event: KeyboardEvent): void {
  shellSaw.push(shouldAbortWorkflowOnEscape(event, { workflowActive: true }))
}

afterEach(() => {
  window.removeEventListener('keydown', shell)
  wrapper?.unmount()
  wrapper = null
  shellSaw = []
})

for (const [name, component, triggerSelector] of [
  ['AppSelect', AppSelect, '.app-select-trigger'],
  ['WorkflowSelect', WorkflowSelect, '.workflow-select-trigger'],
] as const) {
  describe(`${name} trigger and Esc`, () => {
    function mountSelect() {
      wrapper = mount(component, { props: { modelValue: '', options, testId: 'pick' }, attachTo: document.body })
      window.addEventListener('keydown', shell)
      return wrapper.get(triggerSelector)
    }

    function pressEscape(target: Element): void {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    }

    it('closed: Esc goes on to the shell, which leaves the workflow', () => {
      const trigger = mountSelect()
      expect(trigger.attributes('aria-expanded')).toBe('false')
      pressEscape(trigger.element)
      expect(shellSaw).toEqual([true])
    })

    it('open: Esc closes only the menu, and the shell leaves it alone', async () => {
      const trigger = mountSelect()
      await trigger.trigger('click')
      expect(trigger.attributes('aria-expanded')).toBe('true')
      pressEscape(trigger.element)
      await nextTick()
      expect(trigger.attributes('aria-expanded')).toBe('false')
      expect(shellSaw).toEqual([false])
    })
  })
}
