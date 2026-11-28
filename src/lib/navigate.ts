/** 打开链接：newTab 为 true 时新开标签页，否则在当前标签页跳转 */
export function openUrl(url: string, newTab: boolean): void {
  if (newTab) window.open(url, '_blank', 'noopener,noreferrer')
  else window.location.href = url
}

/** 复制文本到剪贴板，失败时返回 false */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
