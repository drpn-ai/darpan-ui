import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ConclusionPart from '../ConclusionPart.vue'

// S99-115: the conclusions editor's edit-in-place part (name, explains, asks, shows as, fix) was written five times.
describe('ConclusionPart', () => {
  const props = { label: 'Asks', fieldLabel: 'Change the question: none', editTestId: 'edit-q', fieldTestId: 'field-q' }

  it('reads as a button naming the part, and asks to edit on press', async () => {
    const w = mount(ConclusionPart, { props: { ...props, editing: false, saving: false }, slots: { default: '<span class="v">Is it done?</span>' } })
    const field = w.get('[data-testid="field-q"]')
    expect(field.element.tagName).toBe('BUTTON')
    expect(field.attributes('aria-label')).toBe('Change the question: none')
    expect(field.get('.concl-part__key').text()).toBe('Asks')
    expect(field.get('.v').text()).toBe('Is it done?')
    await field.trigger('click')
    expect(w.emitted('edit')).toHaveLength(1)
  })

  it('while editing shows the control with a Done button, and nothing to press open', async () => {
    const w = mount(ConclusionPart, { props: { ...props, editing: true, saving: false }, slots: { edit: '<div class="concl-part__control"><input name="q" /></div>' } })
    expect(w.find('[data-testid="field-q"]').exists()).toBe(false)
    const part = w.get('[data-testid="edit-q"]')
    expect(part.classes()).toEqual(expect.arrayContaining(['concl-part', 'concl-part--edit']))
    expect(part.get('.concl-part__key').text()).toBe('Asks')
    expect(part.find('input[name="q"]').exists()).toBe(true)
    await part.get('[aria-label="Done with this line"]').trigger('click')
    expect(w.emitted('done')).toHaveLength(1)
  })

  it('is disabled while the editor saves', () => {
    expect(mount(ConclusionPart, { props: { ...props, editing: false, saving: true } }).get('[data-testid="field-q"]').attributes('disabled')).toBeDefined()
    expect(mount(ConclusionPart, { props: { ...props, editing: true, saving: true } }).get('[aria-label="Done with this line"]').attributes('disabled')).toBeDefined()
  })
})
