import { mount, RouterLinkStub } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import AppActionLink from '../AppActionLink.vue'

// DAR-UI-173. A navigating action the role can't take stays on the page, disabled: an anchor with no href, so it can't be
// followed, that keeps the page's class, name and test id (the mascot still resolves it) and drops the page's click.
describe('AppActionLink', () => {
  function link(props: Record<string, unknown>, attrs: Record<string, unknown> = {}) {
    return mount(AppActionLink, {
      props: { to: '/settings/sync-pairs/new', ...props },
      attrs: { class: 'app-icon-action', 'aria-label': 'Add sync pair', 'data-testid': 'sync-pair-add', ...attrs },
      slots: { default: '<span class="icon">+</span>' },
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
  }

  it('is a router link with the page attributes when the role can take it', () => {
    const wrapper = link({ disabled: false })
    const routerLink = wrapper.getComponent(RouterLinkStub)
    expect(routerLink.props('to')).toBe('/settings/sync-pairs/new')
    expect(wrapper.attributes('data-testid')).toBe('sync-pair-add')
    expect(wrapper.attributes('aria-disabled')).toBeUndefined()
    expect(wrapper.find('.icon').exists()).toBe(true)
  })

  it('is a disabled anchor with no href, keeping class, name, test id and content, when it cannot', () => {
    const wrapper = link({ disabled: true, needs: 'edit' })
    expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false)
    const anchor = wrapper.get('a')
    expect(anchor.attributes('href')).toBeUndefined()
    expect(anchor.attributes('aria-disabled')).toBe('true')
    expect(anchor.attributes('role')).toBe('link')
    expect(anchor.classes()).toContain('app-icon-action')
    expect(anchor.attributes('aria-label')).toBe('Add sync pair')
    expect(anchor.attributes('data-testid')).toBe('sync-pair-add')
    expect(anchor.attributes('data-needs')).toBe('edit')
    expect(anchor.find('.icon').exists()).toBe(true)
  })

  it('never runs the page click handler while disabled, and runs it while enabled', async () => {
    const onClick = vi.fn()
    await link({ disabled: true, needs: 'run' }, { onClick }).get('a').trigger('click')
    expect(onClick).not.toHaveBeenCalled()

    await link({ disabled: false }, { onClick }).getComponent(RouterLinkStub).trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('carries what access it needs while enabled too, so the marker is the same in both states', () => {
    expect(link({ disabled: false, needs: 'tenant-admin' }).attributes('data-needs')).toBe('tenant-admin')
  })
})
