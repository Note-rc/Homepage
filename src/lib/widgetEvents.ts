/**
 * 组件之间的轻量通知：右键菜单里的"立即刷新"通过它告诉对应的 RSS / 天气组件重新取数据，
 * 不需要把取数据的状态提升到 store 里（这些数据只在本机、只在界面上用）。
 */
const bus = new EventTarget()
const REFRESH = 'widget-refresh'

/** 通知指定组件立即刷新数据 */
export function requestWidgetRefresh(widgetId: string): void {
  bus.dispatchEvent(new CustomEvent<string>(REFRESH, { detail: widgetId }))
}

/** 监听指定组件的刷新请求，返回取消订阅函数 */
export function onWidgetRefresh(widgetId: string, callback: () => void): () => void {
  const handler = (event: Event) => {
    if ((event as CustomEvent<string>).detail === widgetId) callback()
  }
  bus.addEventListener(REFRESH, handler)
  return () => bus.removeEventListener(REFRESH, handler)
}
