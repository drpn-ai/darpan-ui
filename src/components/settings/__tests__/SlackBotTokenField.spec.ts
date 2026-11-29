import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SlackBotTokenField from '../SlackBotTokenField.vue'

// S99-122: Add space and the Notifications page each drew the same Slack bot-token field.
describe('SlackBotTokenField', () => {
  it('is a password field that never autocompletes, with where to find the token', async () => {
    const wrapper = mount(SlackBotTokenField, { props: { modelValue: '', testId: 'token', disabled: false } })
    const input = wrapper.get('[data-testid="token"]')
    expect(input.attributes()).toMatchObject({ type: 'password', name: 'slackBotToken', autocomplete: 'off', spellcheck: 'false', placeholder: 'xoxb-...' })
    expect(wrapper.text()).toContain('Bot user OAuth token')
    expect(wrapper.text()).toContain('Bot User OAuth Token.')
    await input.setValue('xoxb-1')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['xoxb-1'])
  })

  it('disables the input while saving', () => {
    const wrapper = mount(SlackBotTokenField, { props: { modelValue: '', testId: 'token', disabled: true } })
    expect(wrapper.get('[data-testid="token"]').attributes('disabled')).toBeDefined()
  })

  it('is the one both Slack flows use', () => {
    for (const file of ['src/components/settings/AddChatSpaceFlow.vue', 'src/pages/settings/NotificationsPage.vue']) {
      const source = readFileSync(file, 'utf-8')
      expect(source, file).toContain('<SlackBotTokenField')
      expect(source, `${file} still draws its own token input`).not.toContain('name="slackBotToken"')
    }
  })
})
