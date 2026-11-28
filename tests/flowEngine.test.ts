import { GridStackEngine, type GridStackNode } from 'gridstack'
import { describe, expect, it } from 'vitest'
import { FlowEngine } from '@/components/boards/FlowEngine'

type Layout = Record<string, [x: number, y: number, w: number, h: number]>

/** 按给定位置建一个引擎，一次性加入全部组件（和 grid.load 一样，加完再统一排布） */
function build(Engine: typeof GridStackEngine, layout: Layout): GridStackEngine {
  const engine = new Engine({ column: 12, mode: 'list' })
  engine.batchUpdate()
  for (const [id, [x, y, w, h]] of Object.entries(layout)) engine.addNode({ id, x, y, w, h })
  engine.batchUpdate(false)
  return engine
}

const node = (engine: GridStackEngine, id: string): GridStackNode => engine.nodes.find((n) => n.id === id)!
const pos = (engine: GridStackEngine, id: string) => {
  const n = node(engine, id)
  return [n.x, n.y, n.w, n.h]
}

describe('FlowEngine（gridstack 整齐排列）', () => {
  it('加载已经排好的布局不会改动，行没排满也一样', () => {
    const layout: Layout = { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [0, 1, 2, 1], d: [2, 1, 1, 1] }
    const engine = build(FlowEngine, layout)
    for (const [id, p] of Object.entries(layout)) expect(pos(engine, id)).toEqual(p)
  })

  it('对照：gridstack 自带的 list 模式会把下一行的组件顶到上一行', () => {
    const engine = build(GridStackEngine, { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [0, 1, 2, 1] })
    expect(pos(engine, 'c')).toEqual([2, 0, 2, 1])
  })

  it('把组件拖到下面的空白处：另起新的一行，上一行没排满也不会被补上', () => {
    const engine = build(FlowEngine, { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [2, 0, 1, 1], d: [3, 0, 1, 1] })
    engine.moveNode(node(engine, 'd'), { x: 7, y: 4 })
    expect(pos(engine, 'd')).toEqual([0, 1, 1, 1])
    for (const [id, x] of [['a', 0], ['b', 1], ['c', 2]] as const) expect(pos(engine, id)).toEqual([x, 0, 1, 1])
  })

  it('拖到已有行的空位上：接在这一行的最后', () => {
    const engine = build(FlowEngine, { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [0, 1, 1, 1] })
    engine.moveNode(node(engine, 'c'), { x: 8, y: 0 })
    expect(pos(engine, 'c')).toEqual([2, 0, 1, 1])
  })

  it('拖走一行里的组件：后面的靠拢补上，下一行不会跟着上来', () => {
    const engine = build(FlowEngine, { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [2, 0, 1, 1], d: [0, 1, 1, 1] })
    engine.moveNode(node(engine, 'a'), { x: 0, y: 5 })
    expect(pos(engine, 'b')).toEqual([0, 0, 1, 1])
    expect(pos(engine, 'c')).toEqual([1, 0, 1, 1])
    expect(pos(engine, 'd')).toEqual([0, 1, 1, 1])
    expect(pos(engine, 'a')).toEqual([0, 2, 1, 1]) // 拖到最底下，紧接着最后一行另起一行
  })

  it('删除组件：同一行靠拢，整行删光后下面的行上移', () => {
    const engine = build(FlowEngine, { a: [0, 0, 1, 1], b: [1, 0, 1, 1], c: [0, 1, 1, 1], d: [0, 2, 1, 1] })
    engine.removeNode(node(engine, 'a'))
    expect(pos(engine, 'b')).toEqual([0, 0, 1, 1])
    engine.removeNode(node(engine, 'c'))
    expect(pos(engine, 'd')).toEqual([0, 1, 1, 1])
  })

  it('从自由摆放切换回来：保持各组件所在的行，只做靠左和收起空行', () => {
    const engine = new FlowEngine({ column: 12, mode: 'float' })
    for (const [id, [x, y]] of Object.entries({ a: [5, 0], b: [9, 0], c: [3, 4] })) engine.addNode({ id, x, y, w: 1, h: 1 })
    engine.mode = 'list'
    expect(pos(engine, 'a')).toEqual([0, 0, 1, 1])
    expect(pos(engine, 'b')).toEqual([1, 0, 1, 1])
    expect(pos(engine, 'c')).toEqual([0, 1, 1, 1])
  })
})
