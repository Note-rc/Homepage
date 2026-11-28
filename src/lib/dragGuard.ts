/**
 * 拖动结束的瞬间浏览器仍会在松手的元素上触发一次 click（比如拖动链接磁贴会误跳转）。
 * 看板在拖动结束时调用 markDragEnd，组件在 click 里用 justDragged 判断并忽略。
 */
let lastDragEnd = 0

/** 记录一次拖动刚刚结束 */
export function markDragEnd(): void {
  lastDragEnd = performance.now()
}

/** 是否刚刚拖动完（此时的 click 应当忽略） */
export function justDragged(): boolean {
  return performance.now() - lastDragEnd < 250
}
