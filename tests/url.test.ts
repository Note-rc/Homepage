import { describe, expect, it } from 'vitest'
import { urlKey } from '@/lib/url'

describe('urlKey', () => {
  it('区分同一主机的不同服务端口', () => {
    expect(urlKey('http://localhost:3000/')).not.toBe(urlKey('http://localhost:8080/'))
    expect(urlKey('https://example.com:8443/')).not.toBe(urlKey('https://example.com/'))
  })

  it('默认端口等同于省略端口', () => {
    expect(urlKey('http://example.com:80/path')).toBe(urlKey('http://example.com/path'))
    expect(urlKey('https://example.com:443/path')).toBe(urlKey('https://example.com/path'))
  })

  it('继续忽略协议、www、主机大小写、末尾斜杠和 hash', () => {
    expect(urlKey('http://WWW.Example.com/path/#one')).toBe(urlKey('https://example.com/path#two'))
    expect(urlKey('https://example.com/path?a=1')).not.toBe(urlKey('https://example.com/path?a=2'))
  })
})
