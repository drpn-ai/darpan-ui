/* eslint-disable vue/one-component-per-file -- small hosts: a page with a dialog, and a page whose dialog holds steps */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import AppDialog from '../AppDialog.vue'
import { dialogPlacement, isModalOpen, resetDialogLayerForTests } from '../../../lib/dialogLayer'

// This spec proves the real placement: on <body>, outside the page frame (setup.ts renders dialogs in place).
dialogPlacement.inPlace = false

// A page with an opener button and a dialog it toggles, the way every popup call site looks.
const Host = defineComponent({
  components: { AppDialog },
  props: { autofocusField: { type: Boolean, default: false } },
  emits: ['closed'],
  setup() {
    const open = ref(false)
    return { open }
  },
  template: `
    <main class="static-page-frame">
      <button data-testid="opener" @click="open = true">Open</button>
      <AppDialog v-if="open" labelledby="host-title" data-testid="host-dialog" @close="open = false; $emit('closed')">
        <section class="popup-workflow-modal workflow-panel" data-testid="host-panel">
          <h2 id="host-title">Title</h2>
          <input v-if="autofocusField" autofocus data-testid="host-field" />
        </section>
      </AppDialog>
    </main>
  `,
})

const mounted: VueWrapper[] = []
function mountHost(props: Record<string, unknown> = {}): VueWrapper {
  const wrapper = mount(Host, { props, attachTo: document.body })
  mounted.push(wrapper)
  return wrapper
}

async function openHost(wrapper: VueWrapper): Promise<HTMLElement> {
  const opener = wrapper.get<HTMLButtonElement>('[data-testid="opener"]').element
  opener.focus()
  opener.click()
  await nextTick()
  return document.querySelector<HTMLElement>('[data-testid="host-dialog"]')!
}

function pressEscape(target: EventTarget = document.activeElement ?? document.body, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  resetDialogLayerForTests()
  document.body.innerHTML = ''
})

describe('AppDialog', () => {
  it('renders on <body>, outside the page frame, with the role, the label and the caller attributes on the overlay', async () => {
    const wrapper = mountHost()
    const dialog = await openHost(wrapper)

    expect(dialog.parentElement).toBe(document.body)
    expect(dialog.closest('.static-page-frame')).toBeNull()
    expect(dialog.getAttribute('role')).toBe('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-labelledby')).toBe('host-title')
    expect(dialog.classList.contains('popup-workflow-overlay')).toBe(true)
    expect(dialog.querySelector('[data-testid="host-panel"]')).not.toBeNull()
  })

  it('names itself with `label` when it has no heading to point at', () => {
    const wrapper = mount(AppDialog, { props: { label: 'Command launcher' }, attachTo: document.body })
    mounted.push(wrapper)
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-label')).toBe('Command launcher')
    expect(dialog.hasAttribute('aria-labelledby')).toBe(false)
  })

  it('takes focus on open (the autofocus control, else itself) and hands it back to the opener on close', async () => {
    const plain = mountHost()
    const dialog = await openHost(plain)
    expect(document.activeElement).toBe(dialog)

    pressEscape()
    await nextTick()
    expect(document.activeElement).toBe(plain.get('[data-testid="opener"]').element)
    plain.unmount()
    mounted.pop()

    const withField = mountHost({ autofocusField: true })
    await openHost(withField)
    expect(document.activeElement).toBe(document.querySelector('[data-testid="host-field"]'))
  })

  it('closes on Esc wherever focus is, even before the person tabs into it', async () => {
    const wrapper = mountHost()
    await openHost(wrapper)
    ;(document.activeElement as HTMLElement).blur()

    const event = pressEscape(document.body)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
    expect(wrapper.emitted('closed')).toHaveLength(1)
    expect(document.querySelector('[data-testid="host-dialog"]')).toBeNull()
  })

  it('leaves Esc to a control inside that already took it (an open select menu), and ignores a held or modified Esc', async () => {
    const wrapper = mountHost()
    const dialog = await openHost(wrapper)
    dialog.addEventListener('keydown', (event) => event.preventDefault(), { once: true })

    pressEscape(dialog)
    pressEscape(dialog, { repeat: true })
    pressEscape(dialog, { shiftKey: true })
    await nextTick()

    expect(wrapper.emitted('closed')).toBeUndefined()
  })

  it('gives Esc to the top dialog only', async () => {
    const lower = mountHost()
    await openHost(lower)
    const upper = mount(AppDialog, { props: { label: 'Upper' }, attachTo: document.body })
    mounted.push(upper)

    pressEscape(document.body)
    await nextTick()

    expect(upper.emitted('close')).toHaveLength(1)
    expect(lower.emitted('closed')).toBeUndefined()
  })

  it('closes on a press outside the panel, not on one inside it', async () => {
    const wrapper = mountHost()
    const dialog = await openHost(wrapper)

    const inside = new Event('pointerdown', { bubbles: true, cancelable: true })
    dialog.querySelector('[data-testid="host-panel"]')!.dispatchEvent(inside)
    await nextTick()
    expect(wrapper.emitted('closed')).toBeUndefined()
    // A press inside keeps its default, so a field still takes focus and text still selects.
    expect(inside.defaultPrevented).toBe(false)

    const outside = new Event('pointerdown', { bubbles: true, cancelable: true })
    dialog.dispatchEvent(outside)
    await nextTick()
    expect(wrapper.emitted('closed')).toHaveLength(1)
    // Its default is cancelled: otherwise the mousedown after it focuses the page under the wash, and focus never gets
    // back to the opener (seen in the browser, 2026-11-29).
    expect(outside.defaultPrevented).toBe(true)
  })

  it('keeps its contents mounted when the page behind it updates, on <body> and rendered in place for specs', async () => {
    // A popup's steps live in its children (PasskeyAddSteps' recovery codes). A remount on a parent update resets them,
    // which is what a teleport stub does, and why specs render dialogs in place instead (dialogPlacement).
    let mounts = 0
    const Step = defineComponent({ setup() { onMounted(() => { mounts += 1 }); return () => h('p', 'step') } })
    const Page = defineComponent({
      setup() { const tick = ref(0); return { tick } },
      render() { return h(AppDialog, { label: 'Steps' }, () => h('section', [h('span', String(this.tick)), h(Step)])) },
    })
    for (const inPlace of [false, true]) {
      dialogPlacement.inPlace = inPlace
      mounts = 0
      const wrapper = mount(Page, { attachTo: document.body })
      mounted.push(wrapper)
      ;(wrapper.vm as unknown as { tick: number }).tick = 1
      await nextTick()
      ;(wrapper.vm as unknown as { tick: number }).tick = 2
      await nextTick()
      expect(mounts, `inPlace=${inPlace}`).toBe(1)
      expect(document.querySelector('[aria-label="Steps"] span')?.textContent).toBe('2')
      wrapper.unmount()
      mounted.pop()
    }
    dialogPlacement.inPlace = false
  })

  it('marks a modal open for the page blur while it is up', async () => {
    const wrapper = mountHost()
    expect(isModalOpen.value).toBe(false)
    await openHost(wrapper)
    expect(isModalOpen.value).toBe(true)
    pressEscape(document.body)
    await nextTick()
    expect(isModalOpen.value).toBe(false)
  })
})
