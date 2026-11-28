/** 生成 12 位随机 id（页面、组件、节点共用） */
export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12)
}
