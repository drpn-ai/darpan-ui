/* eslint-disable vue/one-component-per-file -- two hosts: a page with a popover, and a popover inside a dialog */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import AppDialog from '../AppDialog.vue'
import AppPopover from '../AppPopover.vue'
import { isModalOpen, resetDialogLayerForTests } from '../../../lib/dialogLayer'

// A trigger that toggles a popover holding a text box, the shape of the audit acknowledgement popover.
const Host = defineComponent({
  components: { AppPopover },
  props: { placement: { type: String, default: undefined } },
  setup() {
    const open = ref(false)
    return { open }
  },
  template: `
    <div>
      <button data-testid="elsewhere">Elsewhere</button>
      <AppPopover :open="open" :placement="placement" label="Acknowledge" data-testid="host-popover" @close="open = false">
        <template #trigger="{ attrs }">
          <button v-bind="attrs" data-testid="trigger" @click="open = !open">Ack</button>
        </template>
        <textarea autofocus data-testid="note" />
      </AppPopover>
    </div>
  `,
})

const mounted: VueWrapper[] = []
function mountHost(props: Record<string, unknown> = {}): VueWrapper {
  const wrapper = mount(Host, { props, attachTo: document.body })
  mounted.push(wrapper)
  return wrapper
}

async function openHost(wrapper: VueWrapper): Promise<void> {
  const trigger = wrapper.get<HTMLButtonElement>('[data-testid="trigger"]').element
  trigger.focus()
  trigger.click()
  await nextTick()
}

function pressEscape(target: EventTarget = document.activeElement ?? document.body): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
}

afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  resetDialogLayerForTests()
  document.body.innerHTML = ''
})

describe('AppPopover', () => {
  it('ties the trigger to the dialog it opens, and names the dialog', async () => {
    const wrapper = mountHost()
    const trigger = wrapper.get('[data-testid="trigger"]')
    expect(trigger.attributes('aria-haspopup')).toBe('dialog')
    expect(trigger.attributes('aria-expanded')).toBe('false')

    await openHost(wrapper)
    const dialog = wrapper.get('[data-testid="host-popover"]')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(trigger.attributes('aria-controls')).toBe(dialog.attributes('id'))
    expect(dialog.attributes('role')).toBe('dialog')
    expect(dialog.attributes('aria-label')).toBe('Acknowledge')
    expect(dialog.attributes('aria-modal')).toBeUndefined()
  })

  it('hangs below the trigger by default and beside it when asked', async () => {
    const below = mountHost()
    await openHost(below)
    expect(below.get('[data-testid="host-popover"]').classes()).toContain('app-popover--below-end')

    const beside = mountHost({ placement: 'right' })
    await openHost(beside)
    expect(beside.get('[data-testid="host-popover"]').classes()).toContain('app-popover--right')
  })

  it('takes focus on open and hands it back to the trigger when Esc closes it', async () => {
    const wrapper = mountHost()
    await openHost(wrapper)
    expect(document.activeElement).toBe(wrapper.get('[data-testid="note"]').element)

    pressEscape()
    await nextTick()
    await nextTick()

    expect(wrapper.find('[data-testid="host-popover"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('[data-testid="trigger"]').element)
  })

  it('hands focus back while it is still fading out, not after it has left the page', async () => {
    // The real Transition, not the test stub: the popover stays in the page for its exit, holding the focus, so the
    // focus directive alone would see no fall to the body and leave the person stranded once it goes.
    const wrapper = mount(Host, { attachTo: document.body, global: { stubs: { transition: false } } })
    mounted.push(wrapper)
    await openHost(wrapper)

    pressEscape()
    await nextTick()
    await nextTick()

    expect(document.activeElement).toBe(wrapper.get('[data-testid="trigger"]').element)
  })

  it('closes on a press outside, and leaves focus where that press put it', async () => {
    const wrapper = mountHost()
    await openHost(wrapper)
    const elsewhere = wrapper.get<HTMLButtonElement>('[data-testid="elsewhere"]').element

    wrapper.get('[data-testid="note"]').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[data-testid="host-popover"]').exists()).toBe(true)

    elsewhere.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    elsewhere.focus()
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-testid="host-popover"]').exists()).toBe(false)
    expect(document.activeElement).toBe(elsewhere)
  })

  it('does not count a press on its own trigger as outside (the trigger toggles it)', async () => {
    const wrapper = mountHost()
    await openHost(wrapper)
    wrapper.get('[data-testid="trigger"]').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[data-testid="host-popover"]').exists()).toBe(true)
  })

  it('is not modal: the page stays sharp', async () => {
    const wrapper = mountHost()
    await openHost(wrapper)
    expect(isModalOpen.value).toBe(false)
  })

  it('opened inside a dialog, takes Esc before the dialog does', async () => {
    const InDialog = defineComponent({
      components: { AppDialog, AppPopover },
      setup: () => ({ dialogOpen: ref(true), popoverOpen: ref(false) }),
      template: `
        <AppDialog v-if="dialogOpen" label="Outer" @close="dialogOpen = false">
          <section>
            <AppPopover :open="popoverOpen" label="Inner" data-testid="inner" @close="popoverOpen = false">
              <template #trigger="{ attrs }"><button v-bind="attrs">i</button></template>
              <p>help</p>
            </AppPopover>
          </section>
        </AppDialog>
      `,
    })
    const wrapper = mount(InDialog, { attachTo: document.body })
    mounted.push(wrapper)
    // Opened from inside the dialog, after it, the way a person reaches it.
    ;(wrapper.vm as unknown as { popoverOpen: boolean }).popoverOpen = true
    await nextTick()
    expect(document.querySelector('[data-testid="inner"]')).not.toBeNull()

    pressEscape(document.body)
    await nextTick()
    expect(document.querySelector('[data-testid="inner"]')).toBeNull()
    expect(document.querySelector('[aria-label="Outer"]')).not.toBeNull()

    pressEscape(document.body)
    await nextTick()
    expect(document.querySelector('[aria-label="Outer"]')).toBeNull()
  })
})
