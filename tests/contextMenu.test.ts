import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextMenuHost, showContextMenu } from '@/components/basic/ContextMenu'

const container = document.createElement('div')
document.body.append(container)
let root: ReturnType<typeof createRoot> | undefined

afterEach(() => {
  act(() => window.dispatchEvent(new Event('blur')))
  act(() => root?.unmount())
  root = undefined
  vi.unstubAllGlobals()
})

describe('ContextMenu 滚动', () => {
  it('内部滚动保留菜单且菜单项仍可点击，页面滚动关闭菜单', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    root = createRoot(container)
    act(() => root!.render(createElement(ContextMenuHost)))
    const selected = vi.fn()
    const open = () => act(() => showContextMenu({
      clientX: 20, clientY: 20, preventDefault() {}, stopPropagation() {},
    }, Array.from({ length: 40 }, (_, i) => ({ label: `选项 ${i}`, onSelect: selected }))))

    open()
    const menu = document.querySelector('.context-menu')!
    act(() => menu.dispatchEvent(new Event('scroll')))
    expect(document.querySelector('.context-menu')).toBe(menu)
    act(() => (menu.querySelector('button:last-child') as HTMLButtonElement).click())
    expect(selected).toHaveBeenCalledOnce()
    expect(document.querySelector('.context-menu')).toBeNull()

    open()
    act(() => document.dispatchEvent(new Event('scroll')))
    expect(document.querySelector('.context-menu')).not.toBeNull()
    vi.stubGlobal('scrollY', window.scrollY + 100)
    act(() => document.dispatchEvent(new Event('scroll')))
    expect(document.querySelector('.context-menu')).toBeNull()
  })
})
