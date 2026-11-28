import type { ReactNode } from 'react'

export interface RichProps {
  /**
   * text: 已翻译的文本，其中 `<b>…</b>` 渲染为加粗，`<code>…</code>` 渲染为等宽字体，其余字符原样显示（不会当成 HTML）
   */
  text: string
}

/**
 * 带少量强调标记的翻译文本。
 * 英文和中文的语序不同，不能把一句话拆成「文字 + <strong> + 文字」分别翻译，
 * 所以把标记写在整句翻译里，由这个组件转成元素。
 */
export function Rich({ text }: RichProps) {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(/<(b|code)>(.*?)<\/\1>/g)) {
    const start = match.index ?? 0
    if (start > last) parts.push(text.slice(last, start))
    parts.push(match[1] === 'b' ? <strong key={start}>{match[2]}</strong> : <code key={start}>{match[2]}</code>)
    last = start + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
