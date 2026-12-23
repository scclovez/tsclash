import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import yaml from 'js-yaml'
import { ProxyAgent, fetch as undiciFetch } from 'undici'
import type { ProfileItem, ProfileSubscriptionInfo } from '@shared/types'
import type { AppStore } from '../store'

export function parseSubscriptionUserInfo(header?: string | null): ProfileSubscriptionInfo | undefined {
  if (!header) return undefined
  const pairs = header.split(';')
  const map: Record<string, number> = {}
  for (const pair of pairs) {
    const [k, v] = pair.split('=').map((s) => s.trim().toLowerCase())
    if (!k || !v) continue
    const num = Number(v)
    if (Number.isFinite(num) && num >= 0) {
      map[k] = num
    }
  }
  if (map.total === undefined && map.upload === undefined && map.download === undefined) {
    return undefined
  }
  return {
    upload: map.upload ?? 0,
    download: map.download ?? 0,
    total: map.total ?? 0,
    expire: map.expire && map.expire > 0 ? map.expire : undefined
  }
}

export function extractFilenameFromDisposition(header?: string | null): string | undefined {
  if (!header) return undefined
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''))
    } catch {
      return utf8Match[1].trim()
    }
  }
  const simpleMatch = /filename\s*=\s*("?)([^";]+)\1/i.exec(header)
  if (simpleMatch?.[2]) {
    return simpleMatch[2].trim()
  }
  return undefined
}

export function validateClashYaml(content: string): {
  valid: boolean
  nodeCount: number
  error?: string
} {
  if (!content || !content.trim()) {
    return { valid: false, nodeCount: 0, error: '配置文件内容为空' }
  }
  let parsed: unknown
  try {
    parsed = yaml.load(content)
  } catch (err) {
    return {
      valid: false,
      nodeCount: 0,
      error: `YAML 解析失败: ${err instanceof Error ? err.message : String(err)}`
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, nodeCount: 0, error: '无效的 Clash 配置格式（根节点须为 YAML 对象）' }
  }
  const obj = parsed as Record<string, unknown>
  const proxies = Array.isArray(obj.proxies) ? obj.proxies : []
  const proxyProviders =
    obj['proxy-providers'] && typeof obj['proxy-providers'] === 'object'
      ? Object.keys(obj['proxy-providers'] as object)
      : []

  if (proxies.length === 0 && proxyProviders.length === 0 && !Array.isArray(obj['proxy-groups'])) {
    return {
      valid: false,
      nodeCount: 0,
      error: '配置中未找到 proxies、proxy-providers 或 proxy-groups'
    }
  }
  return { valid: true, nodeCount: proxies.length }
}

export class ProfileManager {
  constructor(
    private readonly store: AppStore,
    private readonly getActiveProxyUrl?: () => string | null
  ) {}

  list(): ProfileItem[] {
    return this.store.getProfiles()
  }

  private async fetchSubscription(url: string): Promise<{
    text: string
    subscriptionInfo?: ProfileSubscriptionInfo
    suggestedName?: string
  }> {
    const headers = {
      'User-Agent': 'clash-verge/v2.0.0'
    }

    const tryFetch = async (proxyUrl: string | null) => {
      const dispatcher = proxyUrl ? new ProxyAgent(proxyUrl) : undefined
      try {
        const res = await undiciFetch(url, {
          headers,
          dispatcher,
          signal: AbortSignal.timeout(20000)
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ${res.statusText}`)
        }
        const text = await res.text()
        const subscriptionInfo = parseSubscriptionUserInfo(res.headers.get('subscription-userinfo'))
        const suggestedName = extractFilenameFromDisposition(res.headers.get('content-disposition'))
        return { text, subscriptionInfo, suggestedName }
      } finally {
        if (dispatcher) {
          await dispatcher.close().catch(() => {})
        }
      }
    }

    const proxyUrl = this.getActiveProxyUrl?.() ?? null
    if (proxyUrl) {
      try {
        return await tryFetch(proxyUrl)
      } catch {
        // Fallback to direct connection if proxy fetch fails
      }
    }
    return await tryFetch(null)
  }

  async importFromUrl(url: string, name?: string): Promise<ProfileItem> {
    const cleanUrl = url.trim()
    if (!/^https?:\/\//i.test(cleanUrl)) {
      throw new Error('订阅链接必须以 http:// 或 https:// 开头')
    }

    const { text, subscriptionInfo, suggestedName } = await this.fetchSubscription(cleanUrl)
    const validation = validateClashYaml(text)
    if (!validation.valid) {
      throw new Error(validation.error ?? '订阅内容验证失败')
    }

    let hostname = '订阅配置'
    try {
      hostname = new URL(cleanUrl).hostname
    } catch {
      // ignore
    }

    const id = crypto.randomUUID()
    const item: ProfileItem = {
      id,
      name: (name?.trim() || suggestedName?.replace(/\.(ya?ml)$/i, '') || hostname).slice(0, 64),
      sourceType: 'url',
      url: cleanUrl,
      updatedAt: Date.now(),
      nodeCount: validation.nodeCount,
      subscriptionInfo
    }

    this.store.writeProfileYaml(id, text)
    const profiles = this.store.getProfiles()
    profiles.unshift(item)
    this.store.saveProfiles(profiles)

    if (!this.store.getSettings().activeProfileId) {
      this.store.updateSettings({ activeProfileId: id })
    }

    return item
  }

  async importFromFile(filePath: string, name?: string): Promise<ProfileItem> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`找不到文件: ${filePath}`)
    }
    const text = fs.readFileSync(filePath, 'utf-8')
    const validation = validateClashYaml(text)
    if (!validation.valid) {
      throw new Error(validation.error ?? '本地 YAML 验证失败')
    }

    const baseName = path.basename(filePath, path.extname(filePath))
    const id = crypto.randomUUID()
    const item: ProfileItem = {
      id,
      name: (name?.trim() || baseName || '本地配置').slice(0, 64),
      sourceType: 'local',
      url: filePath,
      updatedAt: Date.now(),
      nodeCount: validation.nodeCount
    }

    this.store.writeProfileYaml(id, text)
    const profiles = this.store.getProfiles()
    profiles.unshift(item)
    this.store.saveProfiles(profiles)

    if (!this.store.getSettings().activeProfileId) {
      this.store.updateSettings({ activeProfileId: id })
    }

    return item
  }

  async refreshProfile(id: string): Promise<ProfileItem> {
    const profiles = this.store.getProfiles()
    const idx = profiles.findIndex((p) => p.id === id)
    if (idx === -1) {
      throw new Error('找不到指定订阅')
    }
    const current = profiles[idx]

    let text = ''
    let subscriptionInfo = current.subscriptionInfo
    if (current.sourceType === 'url') {
      if (!current.url) throw new Error('订阅缺少 URL')
      const fetched = await this.fetchSubscription(current.url)
      text = fetched.text
      subscriptionInfo = fetched.subscriptionInfo ?? current.subscriptionInfo
    } else {
      if (!current.url || !fs.existsSync(current.url)) {
        throw new Error('原本地文件已不存在，请重新导入')
      }
      text = fs.readFileSync(current.url, 'utf-8')
    }

    const validation = validateClashYaml(text)
    if (!validation.valid) {
      throw new Error(validation.error ?? '刷新后的配置无效')
    }

    this.store.writeProfileYaml(id, text)
    const updated: ProfileItem = {
      ...current,
      updatedAt: Date.now(),
      nodeCount: validation.nodeCount,
      subscriptionInfo
    }
    profiles[idx] = updated
    this.store.saveProfiles(profiles)
    return updated
  }

  async importFromText(content: string, name?: string): Promise<ProfileItem> {
    const validation = validateClashYaml(content)
    if (!validation.valid) {
      throw new Error(validation.error ?? '剪贴板 YAML 配置验证失败')
    }

    const id = crypto.randomUUID()
    const item: ProfileItem = {
      id,
      name: (name?.trim() || `导入配置-${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`).slice(0, 64),
      sourceType: 'local',
      updatedAt: Date.now(),
      nodeCount: validation.nodeCount
    }

    this.store.writeProfileYaml(id, content)
    const profiles = this.store.getProfiles()
    profiles.unshift(item)
    this.store.saveProfiles(profiles)

    if (!this.store.getSettings().activeProfileId) {
      this.store.updateSettings({ activeProfileId: id })
    }
    return item
  }

  updateMeta(id: string, meta: { name: string; url?: string }): ProfileItem {
    const profiles = this.store.getProfiles()
    const idx = profiles.findIndex((p) => p.id === id)
    if (idx === -1) throw new Error('找不到指定订阅')
    const current = profiles[idx]
    const updated: ProfileItem = {
      ...current,
      name: meta.name.trim() || current.name,
      url: meta.url !== undefined ? meta.url.trim() || undefined : current.url,
      sourceType:
        meta.url && /^https?:\/\//i.test(meta.url.trim()) ? 'url' : current.sourceType
    }
    profiles[idx] = updated
    this.store.saveProfiles(profiles)
    return updated
  }

  readRaw(id: string): string {
    return this.store.readProfileYaml(id)
  }

  saveRaw(id: string, content: string): ProfileItem {
    const validation = validateClashYaml(content)
    if (!validation.valid) {
      throw new Error(validation.error ?? 'YAML 内容验证失败')
    }
    const profiles = this.store.getProfiles()
    const idx = profiles.findIndex((p) => p.id === id)
    if (idx === -1) throw new Error('找不到指定订阅')
    this.store.writeProfileYaml(id, content)
    const updated: ProfileItem = {
      ...profiles[idx],
      updatedAt: Date.now(),
      nodeCount: validation.nodeCount
    }
    profiles[idx] = updated
    this.store.saveProfiles(profiles)
    return updated
  }

  deleteProfile(id: string): void {
    const profiles = this.store.getProfiles().filter((p) => p.id !== id)
    this.store.saveProfiles(profiles)
    this.store.deleteProfileYaml(id)

    const settings = this.store.getSettings()
    if (settings.activeProfileId === id) {
      this.store.updateSettings({ activeProfileId: profiles[0]?.id ?? null })
    }
  }
}
