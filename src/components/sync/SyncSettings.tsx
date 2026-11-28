import { useEffect, useState } from 'react'
import { useSyncState } from '@/hooks/useSyncState'
import { intlLocale, msg } from '@/i18n'
import { useT } from '@/i18n/react'
import { deleteHandle, getHandle, saveHandle } from '@/storage/images'
import { FILE_HANDLE_KEY, createDefaultDeps, saveSyncConfig, syncNow } from '@/sync/runtime'
import { requestFilePermission } from '@/sync/providers/file'
import { requestWebDavPermission } from '@/sync/providers/webdav'
import type { ProviderId, SyncConfig } from '@/sync/types'
import { Button } from '../basic/Button'
import { CheckboxField, SelectField, TextField } from '../basic/Field'
import { Rich } from '../basic/Rich'
import { toast } from '../basic/Toast'

const PROVIDER_HINTS = {
  gist: msg('数据存放在你自己的私有 Gist 里，免费，适合大多数人。'),
  webdav: msg('适合坚果云、群晖、NextCloud 等已有 WebDAV 的用户。目录需要事先建好。'),
  file: msg('选一个放在 iCloud / Dropbox / 坚果云同步文件夹里的文件，多台电脑共用同一个文件即可，不需要账号。仅支持 Chrome / Edge 等 Chromium 浏览器。'),
} satisfies Record<ProviderId, string>

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function SyncSettings() {
  const t = useT()
  const state = useSyncState()
  // 配置读取完成后再渲染表单，让表单初始值就是已保存的配置
  if (!state.loaded) return <p className="muted">{t('加载中…')}</p>
  return <SyncForm {...state} />
}

function SyncForm({ config, status, reload }: ReturnType<typeof useSyncState>) {
  const t = useT()
  const [provider, setProvider] = useState<ProviderId | ''>(config.provider ?? '')
  const [token, setToken] = useState(config.gist?.token ?? '')
  const [gistId, setGistId] = useState(config.gist?.gistId ?? '')
  const [davUrl, setDavUrl] = useState(config.webdav?.url ?? '')
  const [davUser, setDavUser] = useState(config.webdav?.username ?? '')
  const [davPass, setDavPass] = useState(config.webdav?.password ?? '')
  const [encrypt, setEncrypt] = useState(config.encryption?.enabled ?? false)
  const [passphrase, setPassphrase] = useState(config.encryption?.passphrase ?? '')
  const [busy, setBusy] = useState(false)
  const [fileName, setFileName] = useState('')

  const enabled = config.provider !== null

  // 读取已选文件的名字用于展示
  useEffect(() => {
    void getHandle(FILE_HANDLE_KEY).then((handle) => setFileName(handle?.name ?? ''))
  }, [])

  const buildConfig = (): SyncConfig | null => {
    if (!provider) return null
    if (encrypt && passphrase.length < 6) {
      toast(t('加密口令至少 6 位'), 'error')
      return null
    }
    const encryptionChanged = (config.encryption?.enabled ?? false) !== encrypt
    const providerChanged = config.provider !== provider
    return {
      provider,
      gist: provider === 'gist' ? { token: token.trim(), gistId: gistId.trim() || undefined } : config.gist,
      webdav: provider === 'webdav' ? { url: davUrl.trim(), username: davUser.trim(), password: davPass } : config.webdav,
      encryption: { enabled: encrypt, passphrase },
      lastRevision: providerChanged ? undefined : config.lastRevision,
      // 加密开关变化后，需要用新格式重写远端
      forcePush: encryptionChanged || providerChanged || config.forcePush,
    }
  }

  const onSave = async () => {
    if (!provider) return
    // 申请权限必须是点击事件里的第一个 await
    if (provider === 'webdav') {
      let granted = false
      try {
        granted = await requestWebDavPermission(davUrl.trim())
      } catch {
        toast(t('WebDAV 地址不合法'), 'error')
        return
      }
      if (!granted) {
        toast(t('需要允许访问该 WebDAV 服务器才能同步'), 'error')
        return
      }
    }

    const next = buildConfig()
    if (!next) return
    setBusy(true)
    try {
      if (provider === 'gist' && !next.gist?.token) throw new Error(t('请填写 GitHub Token'))
      if (provider === 'webdav' && !next.webdav?.url) throw new Error(t('请填写 WebDAV 地址'))
      if (provider === 'file' && !(await getHandle(FILE_HANDLE_KEY))) throw new Error(t('请先选择同步文件'))

      const instance = await createDefaultDeps().createProvider(next)
      await instance?.test()
      await saveSyncConfig(next)
      toast(t('已保存，开始同步…'))
      const result = await syncNow()
      if (result.state === 'error') toast(t('同步失败：{error}', { error: result.error ?? '' }), 'error')
      else toast(t('同步完成'))
    } catch (err) {
      toast(errorText(err), 'error')
    } finally {
      setBusy(false)
      await reload()
    }
  }

  const onChooseFile = async () => {
    if (!window.showSaveFilePicker) {
      toast(t('当前浏览器不支持本地文件同步，请使用 Chrome / Edge'), 'error')
      return
    }
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'homepage-data.json',
        types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
      })
      await saveHandle(FILE_HANDLE_KEY, handle)
      setFileName(handle.name)
      toast(t('已选择 {name}，点击「保存并同步」生效', { name: handle.name }))
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') toast(errorText(err), 'error')
    }
  }

  const onGrantFile = async () => {
    const handle = await getHandle(FILE_HANDLE_KEY)
    if (!handle) return
    if (await requestFilePermission(handle)) {
      toast(t('已授权，开始同步…'))
      await syncNow()
      await reload()
    } else {
      toast(t('未获得文件权限'), 'error')
    }
  }

  const onSyncNow = async () => {
    setBusy(true)
    try {
      const result = await syncNow()
      if (result.state === 'error') toast(t('同步失败：{error}', { error: result.error ?? '' }), 'error')
      else if (result.state === 'needs-permission') toast(t('需要先重新授权本地文件'), 'error')
      else toast(t('同步完成'))
    } finally {
      setBusy(false)
      await reload()
    }
  }

  const onDisable = async () => {
    await saveSyncConfig({ provider: null })
    if (config.provider === 'file') await deleteHandle(FILE_HANDLE_KEY)
    setProvider('')
    setFileName('')
    toast(t('已关闭同步，本机数据不受影响'))
    await reload()
  }

  return (
    <div className="sync-settings">
      <p className="muted">
        {t('数据默认只保存在本机。开启同步后，会把全部页面和组件的快照放到你自己选择的位置，多台设备自动合并（后修改的优先）。')}
        {t('背景图片、同步凭据只保留在本机。')}
      </p>

      <SelectField label={t('同步方式')} value={provider} onChange={(e) => setProvider(e.target.value as ProviderId | '')}>
        <option value="">{t('不同步（仅本机）')}</option>
        <option value="gist">GitHub Gist</option>
        <option value="webdav">WebDAV</option>
        <option value="file">{t('本地文件')}</option>
      </SelectField>
      {provider && <p className="muted">{t(PROVIDER_HINTS[provider])}</p>}

      {provider === 'gist' && (
        <>
          <TextField
            label="GitHub Token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={t('ghp_xxx（只需要 gist 权限）')}
            hint={<Rich text={t('在 GitHub → Settings → Developer settings → Personal access tokens 创建，勾选 <code>gist</code> 权限。')} />}
          />
          <TextField
            label={t('Gist ID（可选）')}
            value={gistId}
            onChange={(e) => setGistId(e.target.value)}
            placeholder={t('留空则自动查找或新建')}
            hint={t('换新设备时，留空会自动找到之前创建的 Gist')}
          />
        </>
      )}

      {provider === 'webdav' && (
        <>
          <TextField label={t('目录地址')} value={davUrl} onChange={(e) => setDavUrl(e.target.value)} placeholder="https://dav.jianguoyun.com/dav/homepage/" />
          <TextField label={t('用户名')} value={davUser} onChange={(e) => setDavUser(e.target.value)} autoComplete="off" />
          <TextField
            label={t('密码')}
            type="password"
            value={davPass}
            onChange={(e) => setDavPass(e.target.value)}
            autoComplete="off"
            hint={t('坚果云等请使用「应用密码」而不是登录密码')}
          />
        </>
      )}

      {provider === 'file' && (
        <div className="field">
          <span className="field-label">{t('同步文件')}</span>
          <div className="analyzer-bar">
            <Button size="sm" onClick={() => void onChooseFile()}>
              {fileName ? t('更换文件') : t('选择文件')}
            </Button>
            <span className="muted">{fileName || t('尚未选择')}</span>
            {status?.state === 'needs-permission' && (
              <Button size="sm" variant="primary" onClick={() => void onGrantFile()}>
                {t('重新授权')}
              </Button>
            )}
          </div>
          <span className="field-hint">{t('浏览器重启后需要点一次「重新授权」，这是浏览器的安全限制。')}</span>
        </div>
      )}

      {provider && (
        <div className="sync-encryption">
          <CheckboxField label={t('端到端加密（推荐）')} checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} />
          {encrypt && (
            <TextField
              label={t('加密口令')}
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              autoComplete="new-password"
              hint={t('数据在本机加密后才上传，云端看不到内容。口令丢失无法找回，其他设备需要输入相同口令。')}
            />
          )}
        </div>
      )}

      {enabled && status && (
        <p className={`sync-status ${status.state === 'error' ? 'sync-status-error' : 'muted'}`}>
          {status.state === 'error' && t('上次同步失败：{error}', { error: status.error ?? '' })}
          {status.state === 'needs-permission' && t('本地文件需要重新授权')}
          {status.state === 'syncing' && t('同步中…')}
          {status.state === 'idle' &&
            (status.lastSyncAt
              ? t('上次同步：{time}', { time: new Date(status.lastSyncAt).toLocaleString(intlLocale()) })
              : t('尚未同步'))}
        </p>
      )}

      <div className="modal-footer-inline">
        {enabled && (
          <>
            <Button size="sm" disabled={busy} onClick={() => void onSyncNow()}>
              {t('立即同步')}
            </Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => void onDisable()}>
              {t('关闭同步')}
            </Button>
          </>
        )}
        {provider && (
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void onSave()}>
            {busy ? t('处理中…') : t('保存并同步')}
          </Button>
        )}
      </div>
    </div>
  )
}
