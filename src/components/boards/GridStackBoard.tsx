import { useLayoutEffect, useReducer, useRef } from 'react'
import { createPortal } from 'react-dom'
import { GridStack, type GridStackWidget } from 'gridstack'
import 'gridstack/dist/gridstack.css'
import { markDragEnd } from '@/lib/dragGuard'
import { GRID_COLS, GRID_MARGIN, MIN_SIZE, ROW_HEIGHT } from '@/lib/layout'
import { useAppStore } from '@/store/useAppStore'
import type { Widget } from '@/types/data'
import { WidgetFrame } from '@/widgets/WidgetFrame'
import type { BoardProps, LayoutMode } from './BoardProps'
import { FlowEngine } from './FlowEngine'

/** 一行的步长：组件高度 + 间距。gridstack 的 margin 是每个组件四周各留一份，所以相邻组件的间隙是 2×margin */
const CELL_HEIGHT = ROW_HEIGHT + GRID_MARGIN
const ITEM_MARGIN = GRID_MARGIN / 2

/** 整齐排列 = list（每行靠左、自动靠拢，行不用排满，具体排法见 FlowEngine）；自由摆放 = float（只在碰撞时推开） */
const engineMode = (mode: LayoutMode) => (mode === 'flow' ? ('list' as const) : ('float' as const))

function toItems(widgets: Widget[]): GridStackWidget[] {
  return widgets.map((w) => ({
    id: w.id,
    x: w.layout.x,
    y: w.layout.y,
    w: w.layout.w,
    h: w.layout.h,
    minW: MIN_SIZE[w.type].w,
    minH: MIN_SIZE[w.type].h,
    // 单链接只有小 / 中 / 大三档，用右键菜单或编辑对话框切换
    noResize: w.type === 'link',
  }))
}

/** 网格里的当前状态和要求的是否完全一致；一致就不用再 load，避免多余的重排 */
function inSync(grid: GridStack, items: GridStackWidget[]): boolean {
  const nodes = grid.engine.nodes
  if (nodes.length !== items.length) return false
  const byId = new Map(nodes.map((n) => [String(n.id), n]))
  return items.every((it) => {
    const n = byId.get(String(it.id))
    return !!n && n.x === it.x && n.y === it.y && n.w === it.w && n.h === it.h && !!n.noResize === !!it.noResize
  })
}

/**
 * 把网格引擎里所有组件的位置写回数据（没变的组件 applyLayouts 会跳过）。
 * 引擎会自己重新排布：拖动 / 缩放时挤开别的组件，外部改动（改大小、删除、导入、切换布局方式）后靠拢补位。
 * 写回之后「数据 = 屏幕上看到的」，刷新页面才不会再排出另一个样子；
 * 整齐排列下组件所在的行也是由数据里的位置推出来的，数据落后于屏幕就会串行。
 */
function writeBack(grid: GridStack, pageId: string): void {
  const patches = grid.engine.nodes
    .filter((n) => n.id !== undefined)
    .map((n) => ({ id: String(n.id), layout: { x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 1, h: n.h ?? 1 } }))
  if (patches.length) useAppStore.getState().applyLayouts(pageId, patches)
}

/**
 * 基于 gridstack 的看板。
 * gridstack 自己管理组件的 DOM 和位置（拖动时直接改样式，不经过 React 渲染），
 * React 只负责把每个组件的内容通过 portal 放进 gridstack 创建的容器里。
 */
export function GridStackBoard({ page, widgets, editMode, layoutMode, selected, onToggleSelect }: BoardProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<GridStack | null>(null)
  /** 组件 id → gridstack 为它创建的内容容器 */
  const hosts = useRef(new Map<string, HTMLElement>())
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const pageIdRef = useRef(page.id)
  pageIdRef.current = page.id
  const appliedMode = useRef(layoutMode)
  /** 正在把数据同步进网格：这期间引擎里还是旧的位置，gridstack 触发的 change 不能写回数据 */
  const syncing = useRef(false)

  // 创建 / 销毁。切换页面时父组件用 key 重建整个看板
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const grid = GridStack.init(
      {
        column: GRID_COLS,
        cellHeight: CELL_HEIGHT,
        margin: ITEM_MARGIN,
        mode: engineMode(appliedMode.current),
        engineClass: FlowEngine,
        animate: true,
        // 缩放始终启用，手柄的显隐交给 CSS（只在编辑模式出现），所以让 gridstack 不要自动隐藏
        resizable: { handles: 'se' },
        alwaysShowResizeHandle: true,
        draggable: { cancel: '.no-drag', scroll: true },
        acceptWidgets: false,
      },
      root,
    )
    if (!grid) return
    gridRef.current = grid

    // 拖动 / 缩放结束后，把引擎算出的最终位置（包括被挤开的组件）写回数据
    grid.on('change', () => {
      if (!syncing.current) writeBack(grid, pageIdRef.current)
    })
    grid.on('dragstop resizestop', () => markDragEnd())

    return () => {
      grid.destroy(false)
      root.replaceChildren()
      gridRef.current = null
      hosts.current.clear()
    }
  }, [])

  // 数据 → 网格：增删组件、位置或尺寸被外部改动（右键菜单改大小、导入、其他设备同步等）、切换布局方式时同步
  useLayoutEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    syncing.current = true
    try {
      // 先切布局方式再加载数据：同步可能同时改了两者，顺序反了会按旧的方式把新数据排一遍
      if (appliedMode.current !== layoutMode) {
        appliedMode.current = layoutMode
        grid.mode(engineMode(layoutMode))
      }
      const items = toItems(widgets)
      if (!inSync(grid, items)) grid.load(items)
    } finally {
      syncing.current = false
    }
    // 引擎重新排布过（靠拢补位、折行、切换布局方式）的话，数据要跟上
    writeBack(grid, pageIdRef.current)

    // 收集 gridstack 创建的内容容器，新增的组件在下一轮渲染里通过 portal 挂进去
    let changed = false
    const seen = new Set<string>()
    for (const el of grid.getGridItems()) {
      const id = el.gridstackNode?.id
      const content = el.querySelector<HTMLElement>(':scope > .grid-stack-item-content')
      if (id === undefined || !content) continue
      seen.add(String(id))
      if (hosts.current.get(String(id)) !== content) {
        hosts.current.set(String(id), content)
        changed = true
      }
    }
    for (const id of [...hosts.current.keys()]) {
      if (!seen.has(id)) {
        hosts.current.delete(id)
        changed = true
      }
    }
    if (changed) rerender()
  }, [widgets, layoutMode])

  // 缩放手柄只在编辑模式出现（样式里用 .is-edit 控制）。
  // 这里直接操作 classList：gridstack 会往同一个元素上加自己的 class，交给 React 的 className 会被覆盖
  useLayoutEffect(() => {
    rootRef.current?.classList.toggle('is-edit', editMode)
  }, [editMode])

  return (
    <>
      <div ref={rootRef} className="grid-stack" />
      {widgets.map((widget) => {
        const host = hosts.current.get(widget.id)
        if (!host) return null
        return createPortal(
          <WidgetFrame
            widget={widget}
            pageId={page.id}
            editMode={editMode}
            selected={selected.has(widget.id)}
            onToggleSelect={onToggleSelect}
          />,
          host,
          widget.id,
        )
      })}
    </>
  )
}
