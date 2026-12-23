import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HARDENING,
  DEFAULT_SETTINGS,
  GOOGLE_AI_AUTO_GROUP_NAME,
  GOOGLE_AI_GROUP_NAME,
  PROBE_GROUP_NAME,
  PROBE_LISTENER_NAME
} from '@shared/defaults'
import type { AppSettings } from '@shared/types'
import { mergeRuntimeConfig } from '../src/main/core/config-merger'

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    controllerSecret: 'test-secret',
    ...overrides,
    hardening: {
      ...DEFAULT_HARDENING,
      ...(overrides.hardening ?? {})
    }
  }
}

const SAMPLE_YAML = `
proxies:
  - name: "🇭🇰 香港 01"
    type: ss
    server: hk.example.com
    port: 443
  - name: "过滤掉10条线路"
    type: hysteria2
    server: banner.example.com
    port: 1443
  - name: "本地假节点"
    type: vmess
    server: 127.0.0.1
    port: 443
  - name: "🇺🇸 美国 01"
    type: ss
    server: us.example.com
    port: 443
  - name: "🇯🇵 日本 02"
    type: vmess
    server: jp.example.com
    port: 443
  - name: "新加坡-优化-GPT"
    type: vmess
    server: sg.example.com
    port: 443
  - name: "美国LA-优化-GPT"
    type: vmess
    server: usla.example.com
    port: 443
  - name: "剩余流量: 80GB"
    type: ss
    server: info.example.com
    port: 443
  - name: "🇷🇺 俄罗斯 01"
    type: ss
    server: ru.example.com
    port: 443
proxy-groups:
  - name: "Proxy"
    type: select
    proxies:
      - "🇺🇸 美国 01"
      - "🇭🇰 香港 01"
rules:
  - MATCH,Proxy
`

describe('mergeRuntimeConfig', () => {
  it('filters fake/info/local nodes, sorts GPT nodes first, and pins AI auto-select url-test group', () => {
    const preview = mergeRuntimeConfig(SAMPLE_YAML, makeSettings(), { hasGeositeDat: true })
    const doc = yaml.load(preview.yaml) as Record<string, any>

    const aiGroup = doc['proxy-groups'][0]
    const autoGroup = doc['proxy-groups'][1]

    expect(aiGroup.name).toBe(GOOGLE_AI_GROUP_NAME)
    expect(aiGroup.proxies[0]).toBe(GOOGLE_AI_AUTO_GROUP_NAME)
    expect(aiGroup.proxies).not.toContain('过滤掉10条线路')
    expect(aiGroup.proxies).not.toContain('本地假节点')
    expect(aiGroup.proxies).not.toContain('剩余流量: 80GB')
    expect(aiGroup.proxies).not.toContain('🇭🇰 香港 01')
    expect(aiGroup.proxies.slice(1, 3)).toEqual(['新加坡-优化-GPT', '美国LA-优化-GPT'])

    expect(autoGroup.name).toBe(GOOGLE_AI_AUTO_GROUP_NAME)
    expect(autoGroup.type).toBe('url-test')
    expect(autoGroup.proxies).toEqual(['新加坡-优化-GPT', '美国LA-优化-GPT'])
    expect(preview.googleAiNodeCount).toBe(4)
  })

  it('falls back to non-info nodes when all nodes are restricted', () => {
    const onlyRestricted = `
proxies:
  - name: "HK 01"
    type: ss
    server: hk.example.com
    port: 443
  - name: "官网地址: example.com"
    type: ss
    server: info.example.com
    port: 443
  - name: "过滤掉5条线路"
    type: ss
    server: banner.example.com
    port: 443
rules:
  - MATCH,DIRECT
`
    const preview = mergeRuntimeConfig(onlyRestricted, makeSettings(), { hasGeositeDat: true })
    const doc = yaml.load(preview.yaml) as Record<string, any>

    expect(doc['proxy-groups'][0].proxies).toEqual([GOOGLE_AI_AUTO_GROUP_NAME, 'HK 01'])
    expect(preview.warnings.length).toBeGreaterThan(0)
  })

  it('prepends QUIC UDP 443 REJECT, Google AI and Google core rules', () => {
    const preview = mergeRuntimeConfig(SAMPLE_YAML, makeSettings(), { hasGeositeDat: true })
    const doc = yaml.load(preview.yaml) as Record<string, any>
    const rules = doc.rules as string[]

    expect(rules[0]).toBe('AND,((NETWORK,UDP),(DST-PORT,443)),REJECT')
    expect(rules).toContain(`DOMAIN-SUFFIX,gemini.google.com,${GOOGLE_AI_GROUP_NAME}`)
    expect(rules).toContain(`DOMAIN-SUFFIX,aistudio.google.com,${GOOGLE_AI_GROUP_NAME}`)
    expect(rules).toContain(`DOMAIN-SUFFIX,google.com,${GOOGLE_AI_GROUP_NAME}`)
    expect(rules[rules.length - 1]).toBe('MATCH,Proxy')
  })

  it('configures deadlock-free domestic DoH DNS and profile persistence', () => {
    const withGeo = mergeRuntimeConfig(SAMPLE_YAML, makeSettings(), { hasGeositeDat: true })
    const docWith = yaml.load(withGeo.yaml) as Record<string, any>

    expect(docWith.profile).toEqual({ 'store-selected': true, 'store-fake-ip': true })
    expect(docWith.dns['respect-rules']).toBe(false)
    expect(docWith.dns.nameserver).toEqual([
      'https://dns.alidns.com/dns-query',
      'https://doh.pub/dns-query'
    ])
    expect(Object.keys(docWith.dns['nameserver-policy'])).toContain('geosite:cn,private')

    const withoutGeo = mergeRuntimeConfig(SAMPLE_YAML, makeSettings(), { hasGeositeDat: false })
    const docWithout = yaml.load(withoutGeo.yaml) as Record<string, any>
    const keys = Object.keys(docWithout.dns['nameserver-policy'])
    expect(keys.some((k) => k.startsWith('geosite:'))).toBe(false)
    expect(keys).toContain('+.cn')
    expect(withoutGeo.warnings.some((w) => w.includes('geosite.dat'))).toBe(true)
  })

  it('handles IPv6 leak toggle, sniffer, and TUN config accurately', () => {
    const settings = makeSettings({
      tunEnabled: true,
      hardening: { ...DEFAULT_HARDENING, blockIpv6Leak: true, enableSniffer: true }
    })
    const preview = mergeRuntimeConfig(SAMPLE_YAML, settings, { hasGeositeDat: true })
    const doc = yaml.load(preview.yaml) as Record<string, any>

    expect(doc.ipv6).toBe(false)
    expect(doc.dns.ipv6).toBe(false)
    expect(doc.sniffer.enable).toBe(true)
    expect(doc.tun).toMatchObject({
      enable: true,
      stack: 'mixed',
      'auto-route': true,
      'strict-route': true
    })

    const offPreview = mergeRuntimeConfig(
      SAMPLE_YAML,
      makeSettings({
        tunEnabled: false,
        hardening: { ...DEFAULT_HARDENING, blockIpv6Leak: false }
      }),
      { hasGeositeDat: true }
    )
    const offDoc = yaml.load(offPreview.yaml) as Record<string, any>
    expect(offDoc.ipv6).toBe(true)
    expect(offDoc.tun).toEqual({ enable: false })
  })

  it('injects hidden probe group excluding dummy nodes and is fully idempotent', () => {
    const settings = makeSettings({ probePort: 17899 })
    const first = mergeRuntimeConfig(SAMPLE_YAML, settings, { hasGeositeDat: true })
    const second = mergeRuntimeConfig(first.yaml, settings, { hasGeositeDat: true })
    const doc = yaml.load(second.yaml) as Record<string, any>

    const aiGroups = doc['proxy-groups'].filter((g: any) => g.name === GOOGLE_AI_GROUP_NAME)
    const autoGroups = doc['proxy-groups'].filter((g: any) => g.name === GOOGLE_AI_AUTO_GROUP_NAME)
    const probeGroups = doc['proxy-groups'].filter((g: any) => g.name === PROBE_GROUP_NAME)
    const probeListeners = doc.listeners.filter((l: any) => l.name === PROBE_LISTENER_NAME)
    const quicRules = doc.rules.filter(
      (r: string) => r === 'AND,((NETWORK,UDP),(DST-PORT,443)),REJECT'
    )

    expect(aiGroups).toHaveLength(1)
    expect(autoGroups).toHaveLength(1)
    expect(probeGroups).toHaveLength(1)
    expect(probeGroups[0].hidden).toBe(true)
    expect(probeGroups[0].proxies).not.toContain('过滤掉10条线路')
    expect(probeListeners).toHaveLength(1)
    expect(probeListeners[0]).toMatchObject({
      listen: '127.0.0.1',
      port: 17899,
      proxy: PROBE_GROUP_NAME
    })
    expect(quicRules).toHaveLength(1)
  })

  it('prepends normalized customRules idempotently and skips comments/blanks', () => {
    const settings = makeSettings({
      customRules: [
        '',
        '   # user comment',
        'DOMAIN-SUFFIX,claude.ai,🤖 Google AI',
        'DOMAIN-SUFFIX,openai.com,Proxy',
        'DOMAIN-SUFFIX,claude.ai,🤖 Google AI',
        'invalid-no-comma'
      ]
    })
    const first = mergeRuntimeConfig(SAMPLE_YAML, settings, { hasGeositeDat: true })
    const second = mergeRuntimeConfig(first.yaml, settings, { hasGeositeDat: true })
    const doc = yaml.load(second.yaml) as Record<string, any>
    const rules = doc.rules as string[]

    expect(rules[0]).toBe('AND,((NETWORK,UDP),(DST-PORT,443)),REJECT')
    expect(rules[1]).toBe('DOMAIN-SUFFIX,claude.ai,🤖 Google AI')
    expect(rules[2]).toBe('DOMAIN-SUFFIX,openai.com,Proxy')
    expect(rules.filter((r) => r === 'DOMAIN-SUFFIX,claude.ai,🤖 Google AI')).toHaveLength(1)
    expect(rules.some((r) => r.includes('comment'))).toBe(false)
    expect(rules).not.toContain('invalid-no-comma')
  })
})
