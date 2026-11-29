import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { config, mount, type VueWrapper } from '@vue/test-utils'
import TimezonePopup from '../TimezonePopup.vue'

// DAR-UI-166: AppDialog teleports to <body>; render it in place so this spec's wrapper finds the popup.
config.global.stubs = { ...config.global.stubs, teleport: true }

// S99-122: the tenant and user settings pages each drew the same timezone popup.
const options = [
  { value: 'UTC', label: 'UTC' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata' },
]

const base = {
  titleId: 'tz-title',
  question: 'Which timezone?',
  modelValue: 'UTC',
  options,
  primaryLabel: 'Save Timezone',
  saving: false,
  error: null,
  primaryTestId: 'save-tz',
  cancelTestId: 'cancel-tz',
  selectTestId: 'tz-select',
}

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('TimezonePopup', () => {
  it('is a labelled dialog with the question, the select and the error', () => {
    wrapper = mount(TimezonePopup, { props: { ...base, error: 'Not saved.' } })
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.attributes('aria-labelledby')).toBe('tz-title')
    expect(wrapper.get('#tz-title').text()).toBe('Timezone')
    expect(wrapper.text()).toContain('Which timezone?')
    expect(wrapper.text()).toContain('Not saved.')
    expect(wrapper.find('[data-testid="tz-select"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="save-tz"]').attributes('aria-label')).toBe('Save Timezone')
  })

  it('cancels once on Esc, wherever focus is (the dialog takes the key before the form would)', async () => {
    wrapper = mount(TimezonePopup, { props: base, attachTo: document.body })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('emits submit and cancel, and cancel on a press on the backdrop', async () => {
    wrapper = mount(TimezonePopup, { props: base })
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toHaveLength(1)
    await wrapper.get('[data-testid="cancel-tz"]').trigger('click')
    await wrapper.get('[role="dialog"]').trigger('pointerdown')
    expect(wrapper.emitted('cancel')).toHaveLength(2)
  })

  it('read only: no save, and the select is disabled', () => {
    wrapper = mount(TimezonePopup, { props: { ...base, readOnly: true } })
    expect(wrapper.find('[data-testid="save-tz"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="tz-select"]').attributes('disabled')).toBeDefined()
  })

  it('carries each page’s own form classes and cancel label', () => {
    wrapper = mount(TimezonePopup, { props: { ...base, dense: true, cancelLabel: 'Close' } })
    expect(wrapper.get('form').classes()).toEqual(expect.arrayContaining(['workflow-form--popup-compact', 'workflow-form--edit-single-page', 'workflow-form--dense-popup']))
    expect(wrapper.get('[data-testid="cancel-tz"]').attributes('aria-label')).toBe('Close')
  })

  it('is the one both settings pages use', () => {
    for (const file of ['src/pages/settings/TenantSettingsPage.vue', 'src/pages/settings/UserSettingsPage.vue']) {
      const source = readFileSync(file, 'utf-8')
      expect(source, file).toContain('<TimezonePopup')
      expect(source, `${file} still draws its own timezone select`).not.toContain('search-placeholder="Search timezones"')
    }
  })
})
