import { t } from '@/i18n'
import { SyncConflictError, type RemoteSnapshot, type SyncProvider } from '../types'

/** 本地文件需要用户重新授权（浏览器重启后权限会失效，授权必须由用户点击触发） */
export class NeedsPermissionError extends Error {
  constructor() {
    super(t('本地文件需要重新授权'))
    this.name = 'NeedsPermissionError'
  }
}

type PermissionHandle = FileSystemFileHandle & {
  queryPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>
}

/** 在用户点击事件里调用：请求读写权限，返回是否已授权 */
export async function requestFilePermission(handle: FileSystemFileHandle): Promise<boolean> {
  return (await (handle as PermissionHandle).requestPermission({ mode: 'readwrite' })) === 'granted'
}

/**
 * 本地文件作为后台存储：把文件放在 iCloud / Dropbox / 坚果云等会自动同步的文件夹里，
 * 就能在多台电脑之间同步，不需要 token。仅支持 Chromium 内核浏览器，且只能在页面里运行（不能在后台）。
 */
export class FileProvider implements SyncProvider {
  readonly id = 'file'

  constructor(private readonly handle: FileSystemFileHandle) {}

  private async ensurePermission(): Promise<void> {
    const state = await (this.handle as PermissionHandle).queryPermission({ mode: 'readwrite' })
    if (state !== 'granted') throw new NeedsPermissionError()
  }

  async test(): Promise<void> {
    await this.ensurePermission()
    await this.handle.getFile()
  }

  async pull(): Promise<RemoteSnapshot | null> {
    await this.ensurePermission()
    const file = await this.handle.getFile()
    const data = await file.text()
    return data.trim() ? { data, revision: String(file.lastModified) } : null
  }

  async push(data: string, baseRevision: string | null): Promise<{ revision: string }> {
    await this.ensurePermission()
    if (baseRevision) {
      const current = await this.handle.getFile()
      // 文件非空且已被其他设备改过，才算冲突
      if (current.size > 0 && String(current.lastModified) !== baseRevision) throw new SyncConflictError()
    }
    const writable = await this.handle.createWritable()
    await writable.write(data)
    await writable.close()
    return { revision: String((await this.handle.getFile()).lastModified) }
  }
}
