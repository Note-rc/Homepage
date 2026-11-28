import { useRef } from 'react'
import { DEFAULT_BACKGROUND } from '@/lib/appData'
import { SEARCH_ENGINES } from '@/lib/engines'
import { setLanguagePreference } from '@/i18n/preference'
import { useLanguage, useT } from '@/i18n/react'
import type { LanguagePreference } from '@/i18n'
import { newId } from '@/lib/id'
import { deleteImage, saveImage } from '@/storage/images'
import { useAppStore } from '@/store/useAppStore'
import type { Background, Settings } from '@/types/data'
import { Button } from './basic/Button'
import { SelectField } from './basic/Field'
import { Modal } from './basic/Modal'
import { toast } from './basic/Toast'
import { SyncSettings } from './sync/SyncSettings'

const GRADIENTS = [
  DEFAULT_BACKGROUND,
  'linear-gradient(135deg, #4c1d95 0%, #be185d 100%)',
  'linear-gradient(145deg, #0c1b22 0%, #134e4a 42%, #0e7490 78%, #164e63 100%)',
  'linear-gradient(160deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
  'linear-gradient(160deg, #0a0a0b 0%, #18181b 100%)',
  'linear-gradient(145deg, #fde7d9 0%, #fbcfe8 55%, #c7d2fe 100%)',
  'linear-gradient(145deg, #eef0f2 0%, #d5efef 55%, #c7e0e8 100%)',
  'linear-gradient(160deg, #f8fafc 0%, #e2e8f0 100%)',
]

const COLORS = ['#0b0d1a', '#18181b', '#134e4a', '#1e3a8a', '#eef0f2', '#f8fafc']

export interface SettingsDialogProps {
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function SettingsDialog({ onClose }: SettingsDialogProps) {
  const t = useT()
  const { preference } = useLanguage()
  const settings = useAppStore((s) => s.data.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const fileRef = useRef<HTMLInputElement>(null)

  const setBackground = (background: Background) => {
    // 切换掉旧的本地图片时顺手清理
    if (settings.background.kind === 'image' && background.value !== settings.background.value) {
      void deleteImage(settings.background.value)
    }
    updateSettings({ background })
  }

  const onImage = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast(t('请选择图片文件'), 'error')
      return
    }
    const id = newId()
    await saveImage(id, file)
    setBackground({ kind: 'image', value: id })
    toast(t('背景图片已设置（仅保存在本机）'))
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <Modal title={t('设置')} onClose={onClose} width={620}>
      <div className="settings">
        <section>
          <h3>{t('外观')}</h3>
          <SelectField
            label="语言 / Language"
            value={preference}
            onChange={(e) => void setLanguagePreference(e.target.value as LanguagePreference)}
          >
            <option value="auto">{t('跟随浏览器')}</option>
            <option value="zh">简体中文</option>
            <option value="en">English</option>
          </SelectField>
          <SelectField label={t('主题')} value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as Settings['theme'] })}>
            <option value="system">{t('跟随系统')}</option>
            <option value="light">{t('浅色')}</option>
            <option value="dark">{t('深色')}</option>
          </SelectField>
          <SelectField
            label={t('布局方式')}
            value={settings.layoutMode ?? 'flow'}
            onChange={(e) => updateSettings({ layoutMode: e.target.value as 'flow' | 'free' })}
          >
            <option value="flow">{t('整齐排列（每行靠左、自动靠拢，一行不用排满，可随时另起一行）')}</option>
            <option value="free">{t('自由摆放（保留空隙，不允许重叠）')}</option>
          </SelectField>

          <div className="field">
            <span className="field-label">{t('背景')}</span>
            <div className="swatches">
              {GRADIENTS.map((g) => (
                <button
                  key={g}
                  className={`swatch ${settings.background.value === g ? 'swatch-active' : ''}`}
                  style={{ background: g }}
                  onClick={() => setBackground({ kind: 'gradient', value: g })}
                  aria-label={t('渐变背景')}
                />
              ))}
              {COLORS.map((c) => (
                <button
                  key={c}
                  className={`swatch ${settings.background.value === c ? 'swatch-active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setBackground({ kind: 'color', value: c })}
                  aria-label={t('纯色背景')}
                />
              ))}
              <input
                type="color"
                className="swatch swatch-picker"
                title={t('自定义颜色')}
                value={settings.background.kind === 'color' ? settings.background.value : '#0b0d1a'}
                onChange={(e) => setBackground({ kind: 'color', value: e.target.value })}
              />
            </div>
            <div className="analyzer-bar">
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onImage(e.target.files?.[0])} />
              <Button size="sm" onClick={() => fileRef.current?.click()}>
                {t('上传本地图片')}
              </Button>
              <span className="muted">{t('图片只保存在本机，不参与同步和导出')}</span>
            </div>
          </div>
        </section>

        <section>
          <h3>{t('搜索')}</h3>
          <SelectField
            label={t('搜索面板无结果时使用的搜索引擎')}
            value={settings.searchEngine}
            onChange={(e) => updateSettings({ searchEngine: e.target.value })}
          >
            {SEARCH_ENGINES.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </SelectField>
        </section>

        <section>
          <h3>{t('数据同步')}</h3>
          <SyncSettings />
        </section>
      </div>
    </Modal>
  )
}
