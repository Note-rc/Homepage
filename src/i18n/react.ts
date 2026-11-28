import { useSyncExternalStore } from 'react'
import { getLanguageState, subscribeLanguage, translators, type LanguageState, type TFunction } from './index'

/** 订阅当前语言状态；语言切换后用到它的组件会重新渲染 */
export function useLanguage(): LanguageState {
  return useSyncExternalStore(subscribeLanguage, getLanguageState)
}

/**
 * 组件里使用的翻译函数。
 * 返回的函数按语言区分引用（中文一个、英文一个），所以放进 useMemo / useEffect 的依赖里时，切换语言会正确重新计算。
 */
export function useT(): TFunction {
  return translators[useLanguage().locale]
}
