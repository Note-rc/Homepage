declare module '*?raw' {
  const content: string
  export default content
}

/** File System Access API：Chromium 才有，TypeScript 自带的 DOM 类型里还没有 */
interface Window {
  showSaveFilePicker?(options?: {
    suggestedName?: string
    types?: Array<{ description?: string; accept: Record<string, string[]> }>
  }): Promise<FileSystemFileHandle>
}
