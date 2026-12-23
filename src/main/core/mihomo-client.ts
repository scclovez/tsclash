import { DEFAULT_DELAY_TEST_URL, DEFAULT_DELAY_TIMEOUT_MS, GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  ConnectionsSnapshot,
  ProxiesPayload,
  ProxyGroup,
  ProxyNode
} from '@shared/types'

interface RawMihomoProxy {
  name: string
  type: string
  alive?: boolean
  udp?: boolean
  now?: string
  all?: string[]
  hidden?: boolean
  history?: Array<{ time: string; delay: number }>
}

const GROUP_TYPES = new Set([
  'Selector',
  'URLTest',
  'Fallback',
  'LoadBalance',
  'Relay'
])

export class MihomoClient {
  constructor(
    private getEndpoint: () => { port: number; secret: string }
  ) {}

  private get baseUrl(): string {
    const { port } = this.getEndpoint()
    return `http://127.0.0.1:${port}`
  }

  private get headers(): Record<string, string> {
    const { secret } = this.getEndpoint()
    const h: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (secret) {
      h['Authorization'] = `Bearer ${secret}`
    }
    return h
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    timeoutMs = 8000
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...this.headers,
        ...(init.headers as Record<string, string> | undefined)
      },
      signal: AbortSignal.timeout(timeoutMs)
    })

    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Mihomo API ${init.method ?? 'GET'} ${path} 失败 (${res.status}): ${body}`)
    }

    if (res.status === 204) {
      return undefined as T
    }
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  }

  async getVersion(): Promise<{ version: string }> {
    return this.request<{ version: string }>('/version', {}, 3000)
  }

  async getConfigs(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('/configs')
  }

  async patchConfigs(partial: Record<string, unknown>): Promise<void> {
    await this.request<void>('/configs', {
      method: 'PATCH',
      body: JSON.stringify(partial)
    })
  }

  async reloadConfig(configPath: string): Promise<void> {
    await this.request<void>(
      '/configs?force=true',
      {
        method: 'PUT',
        body: JSON.stringify({ path: configPath })
      },
      12000
    )
  }

  async getProxies(): Promise<ProxiesPayload> {
    const data = await this.request<{ proxies: Record<string, RawMihomoProxy> }>('/proxies')
    const rawMap = data.proxies ?? {}

    const nodes: Record<string, ProxyNode> = {}
    const groups: ProxyGroup[] = []

    for (const [name, item] of Object.entries(rawMap)) {
      if (item.hidden) continue
      if (GROUP_TYPES.has(item.type) && Array.isArray(item.all)) {
        if (name === 'GLOBAL') continue
        groups.push({
          name,
          type: item.type,
          now: item.now ?? '',
          all: item.all,
          hidden: item.hidden
        })
      } else {
        const lastDelay = item.history?.[item.history.length - 1]?.delay
        nodes[name] = {
          name,
          type: item.type,
          alive: Boolean(item.alive ?? true),
          delay: lastDelay && lastDelay > 0 ? lastDelay : undefined,
          history: item.history,
          udp: item.udp
        }
      }
    }

    // Pin Google AI group at the top
    groups.sort((a, b) => {
      if (a.name === GOOGLE_AI_GROUP_NAME) return -1
      if (b.name === GOOGLE_AI_GROUP_NAME) return 1
      return 0
    })

    return { groups, nodes }
  }

  async selectProxy(groupName: string, proxyName: string): Promise<void> {
    await this.request<void>(`/proxies/${encodeURIComponent(groupName)}`, {
      method: 'PUT',
      body: JSON.stringify({ name: proxyName })
    })
  }

  async testProxyDelay(
    proxyName: string,
    testUrl = DEFAULT_DELAY_TEST_URL,
    timeoutMs = DEFAULT_DELAY_TIMEOUT_MS
  ): Promise<number> {
    const params = new URLSearchParams({
      url: testUrl,
      timeout: String(timeoutMs)
    })
    const res = await this.request<{ delay?: number }>(
      `/proxies/${encodeURIComponent(proxyName)}/delay?${params.toString()}`,
      {},
      timeoutMs + 2000
    )
    return res.delay ?? 0
  }

  async testGroupDelay(
    groupName: string,
    testUrl = DEFAULT_DELAY_TEST_URL,
    timeoutMs = DEFAULT_DELAY_TIMEOUT_MS
  ): Promise<Record<string, number>> {
    const params = new URLSearchParams({
      url: testUrl,
      timeout: String(timeoutMs)
    })
    return this.request<Record<string, number>>(
      `/group/${encodeURIComponent(groupName)}/delay?${params.toString()}`,
      {},
      timeoutMs + 8000
    )
  }

  async getConnections(): Promise<ConnectionsSnapshot> {
    const data = await this.request<Partial<ConnectionsSnapshot>>('/connections')
    return {
      downloadTotal: data.downloadTotal ?? 0,
      uploadTotal: data.uploadTotal ?? 0,
      connections: Array.isArray(data.connections) ? data.connections : []
    }
  }

  async closeConnection(id: string): Promise<void> {
    await this.request<void>(`/connections/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    })
  }

  async closeAllConnections(): Promise<void> {
    await this.request<void>('/connections', {
      method: 'DELETE'
    })
  }
}
