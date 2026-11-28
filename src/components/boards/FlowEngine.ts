import { GridStackEngine, type GridStackNode } from 'gridstack'
import { flowLayout } from '@/lib/layout'

/** gridstack 内部的重排方法（没有出现在类型声明里） */
type Relayout = (this: GridStackEngine, layout?: string, doSort?: boolean) => GridStackEngine
const baseRelayout = (GridStackEngine.prototype as unknown as { _relayout: Relayout })._relayout

/**
 * 「整齐排列」用的排布引擎。
 *
 * gridstack 自带的 list 模式是一条连续的队列：每个组件都紧跟在前一个后面，一行不排满就永远不会换行，
 * 也就没法把组件拖到新的一行。这里只替换它的重排方法，改成 {@link flowLayout}：
 * 仍然是从左到右、自动靠拢、往中间插入时后面的依次顶开，但组件原来所在的行会被记住，
 * 上一行没排满也可以直接拖到新的一行。
 * 拖动、缩放、增删时 gridstack 对排序、碰撞、占位框的处理都沿用原来的 list 模式。
 */
export class FlowEngine extends GridStackEngine {
  _relayout(layout?: string, doSort = true): GridStackEngine {
    if (layout !== 'list') return baseRelayout.call(this, layout, doSort)
    if (this.nodes.length === 0) return this
    if (doSort) this.sortNodes()
    const placed = flowLayout(
      this.nodes.map((n) => ({ x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 1, h: n.h ?? 1 })),
      this.column,
    )
    this.nodes.forEach((node, i) => {
      const pos = placed[i]!
      if (node.x === pos.x && node.y === pos.y) return
      node.x = pos.x
      node.y = pos.y
      ;(node as GridStackNode & { _dirty?: boolean })._dirty = true
    })
    return this
  }
}
