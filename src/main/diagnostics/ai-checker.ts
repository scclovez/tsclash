import { Agent, ProxyAgent, fetch as undiciFetch } from 'undici'
import {
  GOOGLE_AI_GROUP_NAME,
  PROBE_GROUP_NAME,
  RESTRICTED_COUNTRY_CODES
} from '@shared/defaults'
import type {
  AiDiagnosticReport,
  AiUnlockResult,
  AiUnlockStatus,
  DiagnosticItem,
  NetworkIpInfo,
  NodeProbeProgress
} from '@shared/types'
import type { CoreManager } from '../core/core-manager'
import type { MihomoClient } from '../core/mihomo-client'
import type { PlatformAdapter } from '../platform/types'
import type { AppStore } from '../store'

export function detectRestrictedCountry(countryCode?: string): boolean {
  if (!countryCode) return false
  return RESTRICTED_COUNTRY_CODES.has(countryCode.trim().toUpperCase())
}

export function classifyGeminiResponse(
  status: number,
  finalUrl: string,
  bodyText: string
): { status: AiUnlockStatus; detail: string } {
  const lowerUrl = (finalUrl || '').toLowerCase()
  const lowerBody = (bodyText || '').toLowerCase()

  if (lowerUrl.includes('/sorry/') || lowerBody.includes('unusual traffic from your computer')) {
    return { status: 'blocked', detail: '触发 Google 人机验证风控 (sorry)' }
  }

  const blockPatterns = [
    "isn't supported in your country",
    'not available in your country',
    'not supported in your region',
    'not available in your region',
    'gemini is currently unavailable',
    'unsupported_location',
    'user location is not supported',
    '所在国家/地区暂不支持',
    '您所在的地区不支持',
    '不支持您所在的国家'
  ]
  for (const pattern of blockPatterns) {
    if (lowerBody.includes(pattern)) {
      return { status: 'blocked', detail: `地区受限 (${pattern})` }
    }
  }

  if (
    status === 200 ||
    status === 302 ||
    lowerUrl.includes('accounts.google.com') ||
    lowerBody.includes('gemini') ||
    lowerBody.includes('bard')
  ) {
    return { status: 'unlocked', detail: `可正常访问 (HTTP ${status})` }
  }

  if (status === 403) {
    return { status: 'blocked', detail: '访问被拒绝 (HTTP 403)' }
  }

  return { status: 'error', detail: `异常状态码 HTTP ${status}` }
}

export function classifyAiApiResponse(
  status: number,
  bodyText: string
): { status: AiUnlockStatus; detail: string } {
  const lowerBody = (bodyText || '').toLowerCase()

  if (
    lowerBody.includes('user location is not supported') ||
    lowerBody.includes('location is not supported for the api use') ||
    lowerBody.includes('unsupported country')
  ) {
    return { status: 'blocked', detail: 'Gemini API 地区受限 (User location is not supported)' }
  }

  if (status === 200) {
    return { status: 'unlocked', detail: 'Gemini API 可正常连通 (HTTP 200)' }
  }

  if (
    status === 400 ||
    status === 401 ||
    status === 403
  ) {
    if (
      lowerBody.includes('api key') ||
      lowerBody.includes('api_key') ||
      lowerBody.includes('unregistered callers') ||
      lowerBody.includes('missing or invalid') ||
      lowerBody.includes('permission_denied')
    ) {
      return {
        status: 'unlocked',
        detail: `地区已通过校验（未传 API Key 返回 HTTP ${status} 属正常）`
      }
    }
    return { status: 'blocked', detail: `API 访问受限 (HTTP ${status})` }
  }

  return { status: 'error', detail: `API 异常状态码 HTTP ${status}` }
}

async function fetchThroughProxy(
  url: string,
  proxyUrl: string | null,
  timeoutMs = 7000
): Promise<{ status: number; finalUrl: string; body: string; latencyMs: number }> {
  // Google AI / Gemini web pages return large CSP/cookie headers (>16KB)
  const dispatcher = proxyUrl
    ? new ProxyAgent({ uri: proxyUrl, maxHeaderSize: 131072 })
    : new Agent({ maxHeaderSize: 131072 })
  const started = Date.now()
  try {
    const res = await undiciFetch(url, {
      dispatcher,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      signal: AbortSignal.timeout(timeoutMs)
    })
    const body = await res.text()
    return {
      status: res.status,
      finalUrl: res.url || url,
      body: body.slice(0, 65536),
      latencyMs: Date.now() - started
    }
  } finally {
    if (dispatcher) {
      await dispatcher.close().catch(() => {})
    }
  }
}

export class AiChecker {
  private probing = false

  constructor(
    private readonly store: AppStore,
    private readonly coreManager: CoreManager,
    private readonly client: MihomoClient,
    private readonly platform: PlatformAdapter
  ) {}

  async checkNetworkIp(): Promise<NetworkIpInfo> {
    const settings = this.store.getSettings()
    const running = this.coreManager.getStatus().running
    const proxyUrl = running ? `http://127.0.0.1:${settings.mixedPort}` : null
    const res = await fetchThroughProxy('https://ipwho.is/', proxyUrl, 7000)
    const json = JSON.parse(res.body) as {
      ip?: string
      country_code?: string
      country?: string
      connection?: { isp?: string }
    }
    return {
      ip: json.ip || '未知',
      countryCode: json.country_code || '',
      country: json.country || '未知',
      isp: json.connection?.isp || '未知',
      latencyMs: res.latencyMs,
      checkedAt: Date.now()
    }
  }

  async runFullDiagnostics(): Promise<AiDiagnosticReport> {
    const items: DiagnosticItem[] = []
    const settings = this.store.getSettings()
    const coreStatus = this.coreManager.getStatus()
    const sysProxy = await this.platform.getSystemProxyStatus()

    // 1. Core status check
    if (coreStatus.running) {
      items.push({
        id: 'core',
        title: 'mihomo 代理内核',
        status: 'pass',
        summary: `运行中 (${coreStatus.version || '已连接'})`,
        detail: coreStatus.tunActive
          ? '已以提权模式启动并激活 TUN 虚拟网卡。'
          : `控制接口 127.0.0.1:${settings.controllerPort} 响应正常，混合代理端口 ${settings.mixedPort}。`
      })
    } else {
      items.push({
        id: 'core',
        title: 'mihomo 代理内核',
        status: 'fail',
        summary: '未运行',
        detail: coreStatus.error || '内核尚未启动，请先启动代理内核后再进行全链路体检。',
        fixAction: 'start-core'
      })
    }

    // 2. Traffic takeover check
    const expectedServer = `127.0.0.1:${settings.mixedPort}`
    const sysProxyOk = sysProxy.enabled && sysProxy.server.includes(String(settings.mixedPort))
    if (coreStatus.tunActive) {
      items.push({
        id: 'takeover',
        title: '流量接管状态',
        status: 'pass',
        summary: 'TUN 虚拟网卡全流量接管',
        detail: sysProxyOk
          ? 'TUN 与系统代理同时开启，浏览器与终端/IDE 均已接管。'
          : 'TUN 虚拟网卡已接管系统所有 TCP/UDP/DNS 流量。'
      })
    } else if (sysProxyOk) {
      items.push({
        id: 'takeover',
        title: '流量接管状态',
        status: 'pass',
        summary: `系统代理已指向 ${expectedServer}`,
        detail: '浏览器可走系统代理；若终端或部分桌面应用未生效，建议开启 TUN 虚拟网卡。'
      })
    } else {
      items.push({
        id: 'takeover',
        title: '流量接管状态',
        status: 'warn',
        summary: '未检测到系统代理或 TUN 接管',
        detail: sysProxy.enabled
          ? `当前系统代理指向 ${sysProxy.server}，并非 tsclash (${expectedServer})，可能与其他代理软件冲突。`
          : '系统代理与 TUN 均未开启，浏览器流量将直接访问网络。',
        fixAction: 'enable-sysproxy'
      })
    }

    // 3. Hardening rules audit
    const h = settings.hardening
    const missingHardening: string[] = []
    if (!h.blockQuic) missingHardening.push('QUIC(UDP 443) 阻断')
    if (!h.blockIpv6Leak) missingHardening.push('IPv6 防泄漏')
    if (!h.takeoverDns) missingHardening.push('DNS Fake-IP 接管')
    if (!h.enableSniffer) missingHardening.push('Sniffer 域名嗅探')
    if (!h.enableGoogleAiGroup) missingHardening.push('Google AI 独立策略组')

    if (missingHardening.length === 0) {
      items.push({
        id: 'hardening',
        title: 'Google AI 防泄漏策略',
        status: 'pass',
        summary: '已全部启用',
        detail: 'QUIC 阻断、IPv6 防泄漏、Fake-IP DNS、Sniffer 与 Google AI 置顶策略组均已生效。'
      })
    } else {
      items.push({
        id: 'hardening',
        title: 'Google AI 防泄漏策略',
        status: 'warn',
        summary: `有 ${missingHardening.length} 项防护未开启`,
        detail: `未启用：${missingHardening.join('、')}。这可能导致电脑端与手机端表现不一致。`,
        fixAction: !h.blockQuic && missingHardening.length === 1
          ? 'enable-quic-block'
          : !h.blockIpv6Leak && missingHardening.length === 1
            ? 'enable-ipv6-block'
            : 'enable-hardening'
      })
    }

    // 4. Direct IPv6 leak probe
    let ipv6LeakDetected = false
    try {
      const res = await fetchThroughProxy('https://api6.ipify.org?format=json', null, 3000)
      if (res.status === 200 && res.body.includes(':')) {
        const parsed = JSON.parse(res.body) as { ip?: string }
        if (parsed.ip && !coreStatus.tunActive) {
          ipv6LeakDetected = true
          items.push({
            id: 'ipv6-leak',
            title: 'IPv6 直连泄漏检测',
            status: 'warn',
            summary: `检测到直连 IPv6 出口 (${parsed.ip})`,
            detail: h.blockIpv6Leak
              ? '内核已禁用 IPv6，但本地网络仍存在公网 IPv6。建议开启 TUN 模式或关闭网卡 IPv6 以防止浏览器优先直连 Google。'
              : '未开启 IPv6 防泄漏且检测到公网 IPv6，这是 FlClash 下 Google AI 识别为国内/受限地区的常见原因！',
            fixAction: h.blockIpv6Leak ? undefined : 'enable-ipv6-block'
          })
        } else {
          items.push({
            id: 'ipv6-leak',
            title: 'IPv6 直连泄漏检测',
            status: 'pass',
            summary: 'TUN 已接管或无泄漏',
            detail: '当前网络栈受控。'
          })
        }
      } else {
        items.push({
          id: 'ipv6-leak',
          title: 'IPv6 直连泄漏检测',
          status: 'pass',
          summary: '未检测到直连 IPv6 泄漏',
          detail: '本地未通过公网 IPv6 直连外网。'
        })
      }
    } catch {
      items.push({
        id: 'ipv6-leak',
        title: 'IPv6 直连泄漏检测',
        status: 'pass',
        summary: '未检测到直连 IPv6 泄漏',
        detail: '直连 IPv6 探测不可达，不会绕过代理直连 Google。'
      })
    }

    const proxyUrl = coreStatus.running ? `http://127.0.0.1:${settings.mixedPort}` : null
    let exitIp: string | undefined
    let exitCountry: string | undefined

    if (proxyUrl) {
      // 5. Exit IPv4 & country check via proxy
      try {
        const ipRes = await fetchThroughProxy('https://ipwho.is/', proxyUrl, 7000)
        const json = JSON.parse(ipRes.body) as {
          ip?: string
          country?: string
          country_code?: string
          connection?: { isp?: string }
        }
        exitIp = json.ip
        exitCountry = json.country_code ? `${json.country_code} (${json.country ?? ''})` : json.country
        const restricted = detectRestrictedCountry(json.country_code)
        items.push({
          id: 'exit-ip',
          title: '代理出口 IP 与地区',
          status: restricted ? 'fail' : 'pass',
          summary: `${exitIp ?? '未知'} · ${exitCountry ?? '未知'}`,
          detail: restricted
            ? `当前出口位于 Google AI 受限地区 (${json.country_code})，请前往「节点代理」将「${GOOGLE_AI_GROUP_NAME}」切换至美国/日本/新加坡/台湾等地区节点。`
            : `出口运营商：${json.connection?.isp ?? '未知'}，属于非受限地区。`,
          fixAction: restricted ? 'open-proxies' : undefined
        })
      } catch (err) {
        items.push({
          id: 'exit-ip',
          title: '代理出口 IP 与地区',
          status: 'warn',
          summary: '出口信息获取失败',
          detail: `通过代理请求 ipwho.is 失败: ${err instanceof Error ? err.message : String(err)}`
        })
      }

      // 6. Gemini API check (most reliable region signal)
      try {
        const apiRes = await fetchThroughProxy(
          'https://generativelanguage.googleapis.com/v1beta/models',
          proxyUrl,
          7000
        )
        const verdict = classifyAiApiResponse(apiRes.status, apiRes.body)
        items.push({
          id: 'gemini-api',
          title: 'Gemini API 连通与地区校验',
          status:
            verdict.status === 'unlocked'
              ? 'pass'
              : verdict.status === 'blocked'
                ? 'fail'
                : 'warn',
          summary: verdict.status === 'unlocked' ? '通过' : verdict.status === 'blocked' ? '地区受限' : '异常',
          detail: `${verdict.detail} · 耗时 ${apiRes.latencyMs}ms`,
          fixAction: verdict.status === 'blocked' ? 'open-proxies' : undefined
        })
      } catch (err) {
        items.push({
          id: 'gemini-api',
          title: 'Gemini API 连通与地区校验',
          status: 'fail',
          summary: '连接失败',
          detail: err instanceof Error ? err.message : String(err),
          fixAction: 'open-proxies'
        })
      }

      // 7. Gemini Web check
      try {
        const webRes = await fetchThroughProxy('https://gemini.google.com/', proxyUrl, 7000)
        const verdict = classifyGeminiResponse(webRes.status, webRes.finalUrl, webRes.body)
        items.push({
          id: 'gemini-web',
          title: 'Gemini 网页版 (gemini.google.com)',
          status:
            verdict.status === 'unlocked'
              ? 'pass'
              : verdict.status === 'blocked'
                ? 'fail'
                : 'warn',
          summary: verdict.status === 'unlocked' ? '可用' : verdict.status === 'blocked' ? '受限' : '异常',
          detail: `${verdict.detail} · 耗时 ${webRes.latencyMs}ms`,
          fixAction: verdict.status === 'blocked' ? 'open-proxies' : undefined
        })
      } catch (err) {
        items.push({
          id: 'gemini-web',
          title: 'Gemini 网页版 (gemini.google.com)',
          status: 'fail',
          summary: '连接失败',
          detail: err instanceof Error ? err.message : String(err),
          fixAction: 'open-proxies'
        })
      }

      // 8. AI Studio check
      try {
        const studioRes = await fetchThroughProxy('https://aistudio.google.com/', proxyUrl, 7000)
        const verdict = classifyGeminiResponse(studioRes.status, studioRes.finalUrl, studioRes.body)
        items.push({
          id: 'ai-studio',
          title: 'Google AI Studio (aistudio.google.com)',
          status:
            verdict.status === 'unlocked'
              ? 'pass'
              : verdict.status === 'blocked'
                ? 'fail'
                : 'warn',
          summary: verdict.status === 'unlocked' ? '可用' : verdict.status === 'blocked' ? '受限' : '异常',
          detail: `${verdict.detail} · 耗时 ${studioRes.latencyMs}ms`,
          fixAction: verdict.status === 'blocked' ? 'open-proxies' : undefined
        })
      } catch (err) {
        items.push({
          id: 'ai-studio',
          title: 'Google AI Studio (aistudio.google.com)',
          status: 'fail',
          summary: '连接失败',
          detail: err instanceof Error ? err.message : String(err),
          fixAction: 'open-proxies'
        })
      }
    }

    const overall = items.some((i) => i.status === 'fail')
      ? 'fail'
      : items.some((i) => i.status === 'warn')
        ? 'warn'
        : 'pass'

    return {
      checkedAt: Date.now(),
      overall,
      exitIp,
      exitCountry,
      ipv6LeakDetected,
      items
    }
  }

  async probeNodesForGoogleAi(
    nodeNames: string[],
    onProgress?: (progress: NodeProbeProgress) => void
  ): Promise<AiUnlockResult[]> {
    if (this.probing) {
      throw new Error('已有节点解锁检测任务正在进行中，请等待完成后重试。')
    }
    if (!this.coreManager.getStatus().running) {
      throw new Error('mihomo 内核未运行，无法进行节点检测。')
    }

    const settings = this.store.getSettings()
    const probeUrl = `http://127.0.0.1:${settings.probePort}`
    const results: AiUnlockResult[] = []

    this.probing = true
    try {
      for (let i = 0; i < nodeNames.length; i++) {
        const nodeName = nodeNames[i]
        let result: AiUnlockResult
        try {
          await this.client.selectProxy(PROBE_GROUP_NAME, nodeName)
          // Brief pause so Mihomo applies group switch cleanly
          await new Promise((r) => setTimeout(r, 80))

          const apiRes = await fetchThroughProxy(
            'https://generativelanguage.googleapis.com/v1beta/models',
            probeUrl,
            6000
          )
          const apiVerdict = classifyAiApiResponse(apiRes.status, apiRes.body)

          if (apiVerdict.status === 'blocked') {
            result = {
              nodeName,
              status: 'blocked',
              latencyMs: apiRes.latencyMs,
              detail: apiVerdict.detail,
              checkedAt: Date.now()
            }
          } else if (apiVerdict.status === 'unlocked') {
            // Double-check Gemini web endpoint to avoid false positives
            const webRes = await fetchThroughProxy('https://gemini.google.com/', probeUrl, 6000)
            const webVerdict = classifyGeminiResponse(webRes.status, webRes.finalUrl, webRes.body)
            result = {
              nodeName,
              status: webVerdict.status,
              latencyMs: Math.round((apiRes.latencyMs + webRes.latencyMs) / 2),
              detail:
                webVerdict.status === 'unlocked'
                  ? `API & Gemini 均可用 (${apiRes.latencyMs}ms)`
                  : webVerdict.detail,
              checkedAt: Date.now()
            }
          } else {
            result = {
              nodeName,
              status: apiVerdict.status,
              latencyMs: apiRes.latencyMs,
              detail: apiVerdict.detail,
              checkedAt: Date.now()
            }
          }
        } catch (err) {
          result = {
            nodeName,
            status: 'error',
            detail: err instanceof Error ? err.message : String(err),
            checkedAt: Date.now()
          }
        }

        results.push(result)
        onProgress?.({
          done: i + 1,
          total: nodeNames.length,
          result,
          finished: i === nodeNames.length - 1
        })
      }
      return results
    } finally {
      this.probing = false
    }
  }
}
