import { setLocale } from '@/i18n'

// jsdom 的 navigator.language 是 en-US；现有断言都是按中文界面写的，所以测试默认用中文。
// 需要验证英文的用例自己 setLocale('en')，并在结束后恢复。
setLocale('zh')
