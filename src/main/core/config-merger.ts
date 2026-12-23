import yaml from 'js-yaml'
import {
  CN_DNS_FALLBACK_DOMAINS,
  FAKE_IP_FILTERS,
  GOOGLE_AI_DOMAINS,
  GOOGLE_AI_GROUP_NAME,
  GOOGLE_CORE_DOMAINS,
  INFO_NODE_REGEX,
  PROBE_GROUP_NAME,
  PROBE_LISTENER_NAME,
  RESTRICTED_AI_REGION_REGEX
} from '@shared/defaults'
import type { AppSettings, RuntimeConfigPreview } from '@shared/types'

interface RawProxy {
  name: string
  [key: string]: unknown
}

interface RawProxyGroup {
  name: string
  type: string
  proxies?: string[]
  hidden?: boolean
  [key: string]: unknown
}

interface RawListener {
  name: string
  type: string
  port: number
  listen?: string
  proxy?: string
  [key: string]: unknown
}

interface RawClashConfig {
  proxies?: RawProxy[]
  'proxy-groups'?: RawProxyGroup[]
  rules?: string[]
  listeners?: RawListener[]
  dns?: Record<string, unknown>
  sniffer?: Record<string, unknown>
  tun?: Record<string, unknown>
  [key: string]: unknown
}

export interface MergeOptions {
  hasGeositeDat: boolean
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function buildInjectedRules(settings: AppSettings): { rules: string[]; labels: string[] } {
  const rules: string[] = []
  const labels: string[] = []
  const { hardening } = settings

  if (hardening.blockQuic) {
    rules.push('AND,((NETWORK,UDP),(DST-PORT,443)),REJECT')
    labels.push('阻断 QUIC (UDP 443)')
  }

  if (hardening.enableGoogleAiGroup) {
    for (const domain of GOOGLE_AI_DOMAINS) {
      rules.push(`DOMAIN-SUFFIX,${domain},${GOOGLE_AI_GROUP_NAME}`)
    }
    labels.push(`置顶 ${GOOGLE_AI_GROUP_NAME} 专属分流 (${GOOGLE_AI_DOMAINS.length} 域名)`)

    if (hardening.routeAllGoogleToAiGroup) {
      for (const domain of GOOGLE_CORE_DOMAINS) {
        rules.push(`DOMAIN-SUFFIX,${domain},${GOOGLE_AI_GROUP_NAME}`)
      }
      labels.push('全量 Google 核心域名统一走 AI 策略组')
    }
  }

  return { rules, labels }
}

function isAlreadyInjectedRule(rule: string): boolean {
  const trimmed = rule.trim()
  if (trimmed === 'AND,((NETWORK,UDP),(DST-PORT,443)),REJECT') return true
  if (trimmed.endsWith(`,${GOOGLE_AI_GROUP_NAME}`)) return true
  return false
}

export function mergeRuntimeConfig(
  rawYaml: string,
  settings: AppSettings,
  options: MergeOptions
): RuntimeConfigPreview {
  const appliedHardening: string[] = []
  const warnings: string[] = []

  let doc: RawClashConfig = {}
  const trimmed = rawYaml.trim()
  if (trimmed.length > 0) {
    const parsed = yaml.load(trimmed)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      doc = { ...(parsed as RawClashConfig) }
    } else {
      warnings.push('订阅配置根节点不是有效对象，已回退至基础模板。')
    }
  } else {
    warnings.push('当前未激活任何订阅，仅以直连基础模式生成运行时配置。')
  }

  // Base controller & listener settings
  doc['mixed-port'] = settings.mixedPort
  doc['allow-lan'] = settings.allowLan
  doc['bind-address'] = settings.allowLan ? '*' : '127.0.0.1'
  doc['mode'] = settings.mode
  doc['log-level'] = settings.logLevel
  doc['external-controller'] = `127.0.0.1:${settings.controllerPort}`
  doc['secret'] = settings.controllerSecret
  doc['unified-delay'] = true
  doc['tcp-concurrent'] = true
  doc['find-process-mode'] = 'strict'

  // IPv6 leak protection
  const ipv6Enabled = !settings.hardening.blockIpv6Leak
  doc['ipv6'] = ipv6Enabled
  if (settings.hardening.blockIpv6Leak) {
    appliedHardening.push('关闭内核 IPv6 (防直连泄漏)')
  }

  // DNS + Fake-IP takeover
  if (settings.hardening.takeoverDns) {
    const nameserverPolicy: Record<string, string[]> = {}
    if (options.hasGeositeDat) {
      nameserverPolicy['geosite:cn,private'] = [
        'https://dns.alidns.com/dns-query',
        'https://doh.pub/dns-query'
      ]
    } else {
      warnings.push('未检测到 geosite.dat，DNS 分流政策已自动降级为内置中国域名列表，避免内核启动失败。')
      for (const domain of CN_DNS_FALLBACK_DOMAINS) {
        nameserverPolicy[domain] = [
          'https://dns.alidns.com/dns-query',
          'https://doh.pub/dns-query'
        ]
      }
    }

    doc['dns'] = {
      enable: true,
      listen: '127.0.0.1:1053',
      ipv6: ipv6Enabled,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      'respect-rules': true,
      'default-nameserver': ['223.5.5.5', '119.29.29.29'],
      'proxy-server-nameserver': [
        'https://dns.alidns.com/dns-query',
        'https://doh.pub/dns-query'
      ],
      nameserver: ['https://1.1.1.1/dns-query', 'https://dns.google/dns-query'],
      'fake-ip-filter': FAKE_IP_FILTERS,
      'nameserver-policy': nameserverPolicy
    }
    appliedHardening.push('DNS + Fake-IP + respect-rules 接管')
  }

  // Domain sniffer
  if (settings.hardening.enableSniffer) {
    doc['sniffer'] = {
      enable: true,
      'force-dns-mapping': true,
      'parse-pure-ip': true,
      'override-destination': false,
      sniff: {
        TLS: { ports: [443, 8443] },
        HTTP: { ports: [80, '8080-8880'], 'override-destination': true },
        QUIC: { ports: [443, 8443] }
      },
      'skip-domain': ['Mijia Cloud', '+.push.apple.com']
    }
    appliedHardening.push('TLS/HTTP/QUIC 域名嗅探 (Sniffer)')
  }

  // TUN config
  if (settings.tunEnabled) {
    doc['tun'] = {
      enable: true,
      stack: 'mixed',
      'auto-route': true,
      'auto-detect-interface': true,
      'dns-hijack': ['any:53', 'tcp://any:53'],
      'strict-route': true
    }
    appliedHardening.push('TUN 虚拟网卡全流量接管 (mixed + strict-route)')
  } else {
    doc['tun'] = { enable: false }
  }

  // Extract proxy names
  const rawProxies = Array.isArray(doc.proxies) ? doc.proxies : []
  const allProxyNames = rawProxies
    .map((p) => (p && typeof p.name === 'string' ? p.name.trim() : ''))
    .filter((name) => name.length > 0)

  // Clean existing proxy groups idempotently
  const existingGroups = Array.isArray(doc['proxy-groups']) ? doc['proxy-groups'] : []
  const filteredGroups = existingGroups.filter(
    (g) => g && g.name !== GOOGLE_AI_GROUP_NAME && g.name !== PROBE_GROUP_NAME
  )

  // Build Google AI dedicated group
  let googleAiNodeCount = 0
  if (settings.hardening.enableGoogleAiGroup) {
    const nonInfoNodes = allProxyNames.filter((name) => !INFO_NODE_REGEX.test(name))
    let candidates = settings.hardening.excludeRestrictedAiRegions
      ? nonInfoNodes.filter((name) => !RESTRICTED_AI_REGION_REGEX.test(name))
      : nonInfoNodes

    if (candidates.length === 0 && nonInfoNodes.length > 0) {
      candidates = nonInfoNodes
      warnings.push('排除受限地区后无可用节点，Google AI 策略组已回退为包含全部节点。')
    } else if (candidates.length === 0 && allProxyNames.length > 0) {
      candidates = allProxyNames
    }

    googleAiNodeCount = candidates.length
    const groupProxies = candidates.length > 0 ? candidates : ['DIRECT']

    if (settings.hardening.excludeRestrictedAiRegions) {
      appliedHardening.push('自动过滤 HK/MO/CN/RU 等受限地区节点')
    }

    const googleAiGroup: RawProxyGroup = {
      name: GOOGLE_AI_GROUP_NAME,
      type: 'select',
      proxies: groupProxies
    }
    filteredGroups.unshift(googleAiGroup)
  }

  // Inject hidden zero-disruption probe group
  const probeCandidates = allProxyNames.length > 0 ? [...allProxyNames, 'DIRECT'] : ['DIRECT']
  const probeGroup: RawProxyGroup = {
    name: PROBE_GROUP_NAME,
    type: 'select',
    hidden: true,
    proxies: probeCandidates
  }
  filteredGroups.push(probeGroup)
  doc['proxy-groups'] = filteredGroups

  // Inject hidden local probe listener idempotently
  const existingListeners = Array.isArray(doc.listeners) ? doc.listeners : []
  const filteredListeners = existingListeners.filter(
    (l) => l && l.name !== PROBE_LISTENER_NAME
  )
  filteredListeners.push({
    name: PROBE_LISTENER_NAME,
    type: 'mixed',
    port: settings.probePort,
    listen: '127.0.0.1',
    proxy: PROBE_GROUP_NAME
  })
  doc['listeners'] = filteredListeners

  // Prepend high-priority rules idempotently
  const existingRules = asStringArray(doc.rules).filter((r) => !isAlreadyInjectedRule(r))
  const { rules: injectedRules, labels: ruleLabels } = buildInjectedRules(settings)
  appliedHardening.push(...ruleLabels)

  if (existingRules.length === 0) {
    doc['rules'] = [...injectedRules, 'MATCH,DIRECT']
  } else {
    doc['rules'] = [...injectedRules, ...existingRules]
  }

  const outputYaml = yaml.dump(doc, {
    lineWidth: -1,
    noRefs: true,
    quotingType: "'"
  })

  return {
    yaml: outputYaml,
    appliedHardening,
    googleAiNodeCount,
    warnings
  }
}
