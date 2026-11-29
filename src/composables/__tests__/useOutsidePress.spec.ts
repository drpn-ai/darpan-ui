import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useOutsidePress } from '../useOutsidePress'

// S99-119: AuditPopover, RuleSetBoard and useInlineSelect each hand-rolled "a press outside closes it".
const open = ref(true)
const onOutside = vi.fn()

const Host = defineComponent({
  props: { event: { type: String as () => 'pointerdown' | 'mousedown', default: undefined }, noBox: Boolean },
  setup(props) {
    const box = ref<HTMLElement | null>(null)
    useOutsidePress(() => (props.noBox ? null : box.value), onOutside, () => open.value, props.event ? { event: props.event } : {})
    return () => h('div', [h('div', { ref: box, class: 'box' }, [h('button', { class: 'inner' })]), h('button', { class: 'outside' })])
  },
})

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  open.value = true
  onOutside.mockReset()
})

function press(selector: string, type = 'pointerdown') {
  wrapper!.get(selector).element.dispatchEvent(new Event(type, { bubbles: true }))
}

describe('useOutsidePress', () => {
  it('calls back on a press outside the element, not on one inside it', () => {
    wrapper = mount(Host, { attachTo: document.body })
    press('.inner')
    expect(onOutside).not.toHaveBeenCalled()
    press('.outside')
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('stays quiet while closed', () => {
    open.value = false
    wrapper = mount(Host, { attachTo: document.body })
    press('.outside')
    expect(onOutside).not.toHaveBeenCalled()
  })

  it('treats every press as outside while there is no element yet', () => {
    wrapper = mount(Host, { props: { noBox: true }, attachTo: document.body })
    press('.outside')
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('listens to the event it is given (useInlineSelect keeps mousedown)', () => {
    wrapper = mount(Host, { props: { event: 'mousedown' }, attachTo: document.body })
    press('.outside', 'pointerdown')
    expect(onOutside).not.toHaveBeenCalled()
    press('.outside', 'mousedown')
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('stops listening once its component is gone', () => {
    wrapper = mount(Host, { attachTo: document.body })
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    wrapper.unmount()
    wrapper = null
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()
    outside.remove()
  })

  it('is the only outside-press listener in the three places that each drew their own', () => {
    for (const file of ['src/components/audit/AuditPopover.vue', 'src/components/reconciliation/RuleSetBoard.vue', 'src/lib/useInlineSelect.ts']) {
      const source = readFileSync(file, 'utf-8')
      expect(source, file).toContain('useOutsidePress(')
      expect(source, `${file} still adds its own press listener`).not.toMatch(/addEventListener\('(pointerdown|mousedown)'/)
    }
  })
})
