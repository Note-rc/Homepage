import { t } from '@/i18n'

/**
 * 同步相关类型。同步配置、凭据、状态只保存在本机（getLocal / setLocal），不进快照、不进导出。
 */

export interface RemoteSnapshot {
  /**
   * data: 远端文件内容（可能是加密信封，也可能是明文 AppData JSON）
   */
  data: string
  /**
   * revision: 远端版本号（Gist 的 version、WebDAV 的 ETag、本地文件的 lastModified），用于冲突检测
   */
  revision: string
}

export interface SyncProvider {
  /**
   * id: Provider 标识，gist | webdav | file
   */
  id: string
  /**
   * test: 校验凭据与连通性，失败时抛出带中文说明的 Error
   */
  test(): Promise<void>
  /**
   * pull: 拉取远端快照，远端还没有数据时返回 null
   */
  pull(): Promise<RemoteSnapshot | null>
  /**
   * push: 带版本号推送，baseRevision 与远端当前版本不一致时抛出 SyncConflictError，由引擎重新 pull 再合并
   */
  push(data: string, baseRevision: string | null): Promise<{ revision: string }>
}

/** 远端在我们 pull 之后又被别的设备修改了 */
export class SyncConflictError extends Error {
  constructor() {
    super(t('远端数据已被其他设备更新'))
    this.name = 'SyncConflictError'
  }
}

export interface GistConfig {
  /**
   * token: GitHub Personal Access Token，只需要 gist 权限
   */
  token: string
  /**
   * gistId: 已绑定的 Gist id；首次同步时自动查找或创建后回填
   */
  gistId?: string
}

export interface WebDavConfig {
  /**
   * url: 目录地址，如 https://dav.jianguoyun.com/dav/homepage/（目录需已存在）
   */
  url: string
  /**
   * username: 用户名
   */
  username: string
  /**
   * password: 密码或应用专用密码
   */
  password: string
}

export type ProviderId = 'gist' | 'webdav' | 'file'

export interface SyncConfig {
  /**
   * provider: 当前启用的同步方式，null 表示未启用
   */
  provider: ProviderId | null
  /**
   * gist: GitHub Gist 配置
   */
  gist?: GistConfig
  /**
   * webdav: WebDAV 配置
   */
  webdav?: WebDavConfig
  /**
   * encryption: 端到端加密配置，开启后上传前用口令加密
   */
  encryption?: { enabled: boolean; passphrase: string }
  /**
   * lastRevision: 上一次同步成功时的远端版本号
   */
  lastRevision?: string
  /**
   * forcePush: 下一次同步无论内容是否变化都推送（开启或关闭加密后需要用新格式重写远端）
   */
  forcePush?: boolean
}

export interface SyncStatus {
  /**
   * state: idle 空闲 | syncing 同步中 | error 出错 | needs-permission 本地文件需要重新授权
   */
  state: 'idle' | 'syncing' | 'error' | 'needs-permission'
  /**
   * lastSyncAt: 上一次成功同步的时间戳(ms)
   */
  lastSyncAt?: number
  /**
   * error: 出错时的说明
   */
  error?: string
}
