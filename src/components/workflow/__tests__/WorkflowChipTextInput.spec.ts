import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import WorkflowChipTextInput from '../WorkflowChipTextInput.vue'

describe('WorkflowChipTextInput', () => {
  it('renders existing chips and commits a new one on Enter', async () => {
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: ['return_id'], placeholder: 'Add a column...' },
    })

    expect(wrapper.findAll('[data-testid="workflow-chip-text-chip"]')).toHaveLength(1)

    const input = wrapper.find('[data-testid="workflow-chip-text-input"]')
    await input.setValue('product_id')
    await input.trigger('keydown.enter')

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['return_id', 'product_id'])
  })

  it('inline puts every pill before the input on one line, and only when asked (DAR-UI-187)', async () => {
    const inline = mount(WorkflowChipTextInput, {
      props: { modelValue: ['a@x.co', 'b@x.co'], placeholder: 'name@company.com', inline: true },
    })
    expect(inline.get('.workflow-chip-text').classes()).toContain('workflow-chip-text--inline')
    const pills = inline.findAll('[data-testid="workflow-chip-text-chip"]')
    expect(pills.map((pill) => pill.text())).toEqual(['a@x.co', 'b@x.co'])
    const stacked = mount(WorkflowChipTextInput, { props: { modelValue: ['a@x.co'], placeholder: 'name@company.com' } })
    expect(stacked.get('.workflow-chip-text').classes()).not.toContain('workflow-chip-text--inline')
  })

  it('ignores blank input and duplicate values on Enter', async () => {
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: ['return_id'], placeholder: 'Add a column...' },
    })
    const input = wrapper.find('[data-testid="workflow-chip-text-input"]')

    await input.setValue('   ')
    await input.trigger('keydown.enter')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await input.setValue('return_id')
    await input.trigger('keydown.enter')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('commits pending text on blur', async () => {
    // Every test above presses Enter, which is the author's habit and not the operator's: typing a
    // value and reaching straight for the step's Next button used to discard it silently. In a
    // browser the pointerdown on that button blurs the input first, so blur is the natural flush.
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: ['return_id'], placeholder: 'Add a column...' },
    })

    const input = wrapper.find('[data-testid="workflow-chip-text-input"]')
    await input.setValue('product_id')
    await input.trigger('blur')

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['return_id', 'product_id'])
  })

  it('flushes pending text when commitPendingValue is called directly', async () => {
    // Blur depends on focus actually moving, so the component also exposes this flush for a parent
    // to call at submit time (ReconciliationCreateFlowPage.handlePrimarySubmit).
    //
    // NOTE: this test cannot prove the `defineExpose` is present. vue-test-utils reaches
    // <script setup> internals through the dev-mode proxy, so wrapper.vm.commitPendingValue
    // resolves with or without it -- while a PRODUCTION build closes the component and would
    // leave the parent calling undefined. The real guard for the exposure + wiring is the
    // create-flow page spec ("advances the step when a primary id is typed but never Enter-ed").
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: [], placeholder: 'Add a column...' },
    })

    await wrapper.find('[data-testid="workflow-chip-text-input"]').setValue('order_id')
    wrapper.vm.commitPendingValue()

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['order_id'])
  })

  it('does not re-commit the same pending text twice', async () => {
    // blur and the parent's explicit flush can both fire for one submit; the second must be a
    // no-op rather than a duplicate chip.
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: [], placeholder: 'Add a column...' },
    })

    const input = wrapper.find('[data-testid="workflow-chip-text-input"]')
    await input.setValue('order_id')
    await input.trigger('blur')
    wrapper.vm.commitPendingValue()

    expect(wrapper.emitted('update:modelValue')).toHaveLength(1)
  })

  it('removes a chip when its remove button is clicked', async () => {
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: ['return_id', 'product_id'], placeholder: 'Add a column...' },
    })

    await wrapper.findAll('[data-testid="workflow-chip-text-chip-remove"]')[0]!.trigger('click')

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['product_id'])
  })

  it('splits a pasted list into one chip per part, and adds none while one part is refused', async () => {
    const wrapper = mount(WorkflowChipTextInput, {
      props: { modelValue: ['a@x.example'], placeholder: '', splitOn: /[\s,;]+/, accept: (value: string) => value.includes('@') },
    })
    const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
    await input.setValue('b@x.example; a@x.example, finance  c@x.example')
    await input.trigger('keydown.enter')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.emitted('reject')?.[0]).toEqual(['finance'])
    expect((input.element as HTMLInputElement).value).toBe('b@x.example; a@x.example, finance  c@x.example')

    await input.setValue('b@x.example; a@x.example,  c@x.example b@x.example')
    await input.trigger('keydown.enter')
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['a@x.example', 'b@x.example', 'c@x.example'])
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  // DAR-UI-181: the schedule's recipients pick from the tenant's people as well as take any typed address.
  describe('with suggestions', () => {
    const people = [
      { value: 'mia@krewe.example', label: 'Mia Member' },
      { value: 'noname@krewe.example' },
      { value: 'ops@krewe.example', label: 'Ops Desk' },
    ]
    const mountWith = (modelValue: string[] = ['ops@krewe.example']) => mount(WorkflowChipTextInput, {
      props: { modelValue, placeholder: 'name@company.com', suggestions: people },
      attachTo: document.body,
    })
    const optionTexts = (wrapper: ReturnType<typeof mountWith>) =>
      wrapper.findAll('[data-testid="workflow-chip-text-option"]').map((option) => option.findAll('span').map((part) => part.text()).join(' '))

    it('lists the people not yet chosen on focus, by name and address, and narrows as you type', async () => {
      const wrapper = mountWith()
      const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
      expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
      await input.trigger('focus')
      expect(optionTexts(wrapper)).toEqual(['Mia Member mia@krewe.example', 'noname@krewe.example'])
      expect(input.attributes('aria-expanded')).toBe('true')
      await input.setValue('MIA')
      expect(optionTexts(wrapper)).toEqual(['Mia Member mia@krewe.example'])
      await input.setValue('member')
      expect(optionTexts(wrapper), 'matches the name too').toEqual(['Mia Member mia@krewe.example'])
      wrapper.unmount()
    })

    it('adds a person as a pill on click, without committing the typed text', async () => {
      const wrapper = mountWith()
      const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
      await input.trigger('focus')
      await input.setValue('mi')
      await wrapper.get('[data-testid="workflow-chip-text-option"]').trigger('mousedown')
      expect(wrapper.emitted('update:modelValue')).toEqual([[['ops@krewe.example', 'mia@krewe.example']]])
      expect((input.element as HTMLInputElement).value).toBe('')
      wrapper.unmount()
    })

    it('arrows move through the people and Enter adds the highlighted one; Enter with none adds the typed address', async () => {
      const wrapper = mountWith([])
      const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
      await input.trigger('focus')
      await input.trigger('keydown', { key: 'ArrowDown' })
      await input.trigger('keydown', { key: 'ArrowDown' })
      await input.trigger('keydown', { key: 'ArrowUp' })
      const options = wrapper.findAll('[data-testid="workflow-chip-text-option"]')
      expect(input.attributes('aria-activedescendant')).toBe(options[0]!.attributes('id'))
      expect(options[0]!.attributes('aria-selected')).toBe('true')
      await input.trigger('keydown.enter')
      expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['mia@krewe.example'])

      await wrapper.setProps({ modelValue: ['mia@krewe.example'] })
      await input.setValue('finance@other.example')
      await input.trigger('keydown.enter')
      expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toEqual(['mia@krewe.example', 'finance@other.example'])
      wrapper.unmount()
    })

    it('Escape closes the list and stops there, so the popup around it stays open', async () => {
      const wrapper = mountWith()
      const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
      await input.trigger('focus')
      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      input.element.dispatchEvent(escape)
      await wrapper.vm.$nextTick()
      expect(escape.defaultPrevented).toBe(true)
      expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('shows no list when every person is chosen or nothing matches', async () => {
      const wrapper = mountWith(people.map((person) => person.value))
      const input = wrapper.get('[data-testid="workflow-chip-text-input"]')
      await input.trigger('focus')
      expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
      await wrapper.setProps({ modelValue: [] })
      await input.setValue('zzz')
      expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
      wrapper.unmount()
    })
  })
})
