import { t } from '@/i18n'

/**
 * 可选的端到端加密：上传前用口令加密，云端只看到密文。
 * PBKDF2-SHA256（200k 次）派生 AES-GCM-256 密钥，每次加密使用新的随机 salt 与 iv。
 * 口令只保存在本机；忘记口令无法恢复云端数据（本地数据不受影响）。
 */

const ENVELOPE_TAG = 'homepage-enc/v1'
const PBKDF2_ITERATIONS = 200_000

interface Envelope {
  /**
   * enc: 固定标记，用于识别加密信封
   */
  enc: typeof ENVELOPE_TAG
  /**
   * salt: PBKDF2 的随机盐（base64）
   */
  salt: string
  /**
   * iv: AES-GCM 的随机初始向量（base64）
   */
  iv: string
  /**
   * data: 密文（base64）
   */
  data: string
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptText(plain: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt)
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain))
  const envelope: Envelope = {
    enc: ENVELOPE_TAG,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(cipher)),
  }
  return JSON.stringify(envelope)
}

/** 判断一段文本是不是加密信封 */
export function isEncrypted(text: string): boolean {
  try {
    const value = JSON.parse(text) as Partial<Envelope>
    return value?.enc === ENVELOPE_TAG
  } catch {
    return false
  }
}

/** 解密信封；口令错误或数据损坏时抛出带中文说明的 Error */
export async function decryptText(text: string, passphrase: string): Promise<string> {
  const envelope = JSON.parse(text) as Envelope
  try {
    const key = await deriveKey(passphrase, fromBase64(envelope.salt))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data))
    return new TextDecoder().decode(plain)
  } catch {
    throw new Error(t('解密失败：口令不正确，或云端数据已损坏'))
  }
}
