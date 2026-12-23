import { describe, expect, it } from 'vitest'
import {
  extractFilenameFromDisposition,
  parseSubscriptionUserInfo,
  validateClashYaml
} from '../src/main/profile/profile-manager'

describe('profile-manager helpers', () => {
  it('parses subscription-userinfo headers', () => {
    const info = parseSubscriptionUserInfo(
      'upload=1024; download=2048; total=1048576; expire=1767225600'
    )
    expect(info).toEqual({
      upload: 1024,
      download: 2048,
      total: 1048576,
      expire: 1767225600
    })

    expect(parseSubscriptionUserInfo(null)).toBeUndefined()
    expect(parseSubscriptionUserInfo('invalid=abc')).toBeUndefined()
  })

  it('extracts filenames from content-disposition headers', () => {
    expect(
      extractFilenameFromDisposition(`attachment; filename*=UTF-8''%E6%9C%BA%E5%9C%BA.yaml`)
    ).toBe('机场.yaml')
    expect(extractFilenameFromDisposition(`attachment; filename="my-sub.yaml"`)).toBe('my-sub.yaml')
    expect(extractFilenameFromDisposition(undefined)).toBeUndefined()
  })

  it('validates Clash YAML configs properly', () => {
    const valid = validateClashYaml(`
proxies:
  - name: US-1
    type: ss
    server: 1.2.3.4
    port: 443
`)
    expect(valid).toEqual({ valid: true, nodeCount: 1 })

    const providerOnly = validateClashYaml(`
proxy-providers:
  sub:
    type: http
    url: https://example.com/sub.yaml
`)
    expect(providerOnly.valid).toBe(true)

    expect(validateClashYaml('').valid).toBe(false)
    expect(validateClashYaml('not: [valid').valid).toBe(false)
    expect(validateClashYaml('foo: bar').valid).toBe(false)
  })
})
