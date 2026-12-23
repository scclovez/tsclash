import React, { useMemo, useState } from 'react'
import { Check, Gauge, Globe, Search, Sparkles, Zap } from 'lucide-react'
import { GOOGLE_AI_AUTO_GROUP_NAME, GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  AiUnlockResult,
  CoreStatus,
  NodeProbeProgress,
  ProxiesPayload,
  ProxyMode
} from '@shared/types'
import { delayBadgeClass } from '../utils/format'

interface ProxiesPageProps {
  mode: ProxyMode
  coreStatus: CoreStatus
  proxies: ProxiesPayload | null
  aiResults: Record<string, AiUnlockResult>
  probeProgress: NodeProbeProgress | null
  onSelectProxy: (groupName: string, proxyName: string) => Promise<void>
  onTestGroupDelay: (groupName: string) => Promise<void>
  onProbeNodes: (nodeNames: string[]) => Promise<void>
  onRefreshProxies: () => Promise<void>
}

function protocolBadgeClass(type?: string): string {
  const t = (type || '').toLowerCase()
  if (t.includes('hysteria') || t.includes('hy2')) return 'bg-violet-500/20 text-violet-300'
  if (t.includes('vless')) return 'bg-sky-500/20 text-sky-300'
  if (t.includes('vmess')) return 'bg-indigo-500/20 text-indigo-300'
  if (t.includes('trojan')) return 'bg-amber-500/20 text-amber-300'
  if (t.includes('ss')) return 'bg-teal-500/20 text-teal-300'
  return 'bg-white/[0.06] text-slate-400'
}

export const ProxiesPage: React.FC<ProxiesPageProps> = ({
  mode,
  coreStatus,
  proxies,
  aiResults,
  probeProgress,
  onSelectProxy,
  onTestGroupDelay,
  onProbeNodes,
  onRefreshProxies
}) => {
  const groups = useMemo(() => {
    const raw = proxies?.groups ?? []
    if (mode === 'global') {
      return [...raw].sort((a, b) => (a.name === 'GLOBAL' ? -1 : b.name === 'GLOBAL' ? 1 : 0))
    }
    return raw
  }, [proxies, mode])

  const [selectedGroupName, setSelectedGroupName] = useState<string>('')
  const [search, setSearch] = useState('')
  const [onlyAiUnlocked, setOnlyAiUnlocked] = useState(false)
  const [testingDelay, setTestingDelay] = useState(false)

  const activeGroup = useMemo(() => {
    if (selectedGroupName) {
      const found = groups.find((g) => g.name === selectedGroupName)
      if (found) return found
    }
    if (mode === 'global') {
      return groups.find((g) => g.name === 'GLOBAL') ?? groups[0] ?? null
    }
    return groups.find((g) => g.name === GOOGLE_AI_GROUP_NAME) ?? groups[0] ?? null
  }, [groups, selectedGroupName, mode])

  const autoGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_AUTO_GROUP_NAME)

  const filteredNodes = useMemo(() => {
    if (!activeGroup) return []
    const q = search.trim().toLowerCase()
    return activeGroup.all.filter((name) => {
      if (q && !name.toLowerCase().includes(q)) return false
      if (onlyAiUnlocked && aiResults[name]?.status !== 'unlocked') return false
      return true
    })
  }, [activeGroup, search, onlyAiUnlocked, aiResults])

  const isProbing = Boolean(probeProgress && !probeProgress.finished)
  const probePercent =
    probeProgress && probeProgress.total > 0
      ? Math.round((probeProgress.done / probeProgress.total) * 100)
      : 0

  const handleDelayTest = async () => {
    if (!activeGroup || testingDelay) return
    setTestingDelay(true)
    try {
      await onTestGroupDelay(activeGroup.name)
    } finally {
      setTestingDelay(false)
    }
  }

  const handleAiProbe = async () => {
    if (!activeGroup || isProbing) return
    const candidates = activeGroup.all.filter(
      (n) => n !== 'DIRECT' && n !== 'REJECT' && !groups.some((g) => g.name === n)
    )
    if (candidates.length === 0) return
    await onProbeNodes(candidates)
  }

  if (!coreStatus.running) {
    return (
      <div className="card flex h-72 flex-col items-center justify-center p-8 text-center">
        <Globe className="mb-3 h-8 w-8 text-slate-600" />
        <p className="text-base font-medium text-slate-200">内核尚未运行</p>
        <p className="mt-1 text-sm text-slate-400">启动 mihomo 内核后即可查看策略组与节点状态</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">节点代理</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {mode === 'global'
              ? '当前为全局模式：所有流量直接走 GLOBAL 策略组选中的出口'
              : '通过隔离探测端口按需检测 Google AI 解锁，不打断当前连接'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onRefreshProxies} className="btn-secondary px-3 py-1.5 text-xs">
            刷新
          </button>
          <button
            type="button"
            onClick={handleDelayTest}
            disabled={!activeGroup || testingDelay}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            <Gauge className="h-3.5 w-3.5" />
            {testingDelay ? '测速中...' : '延迟测速'}
          </button>
          <button
            type="button"
            onClick={handleAiProbe}
            disabled={!activeGroup || isProbing}
            className="btn-emerald px-3 py-1.5 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isProbing
              ? `检测中 (${probeProgress?.done}/${probeProgress?.total})`
              : '检测 AI 解锁'}
          </button>
        </div>
      </div>

      {isProbing && probeProgress && (
        <div className="card p-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>正在隔离探测：{probeProgress.result.nodeName}</span>
            <span className="font-mono text-emerald-300">{probePercent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-indigo-400 transition-all duration-300"
              style={{ width: `${probePercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Group Tabs */}
      <div className="flex flex-wrap gap-2">
        {groups.map((group) => {
          const isAi = group.name === GOOGLE_AI_GROUP_NAME
          const isAuto = group.name === GOOGLE_AI_AUTO_GROUP_NAME
          const isGlobal = group.name === 'GLOBAL'
          const active = activeGroup?.name === group.name
          return (
            <button
              key={group.name}
              type="button"
              onClick={() => setSelectedGroupName(group.name)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? isAi || isAuto
                    ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-200'
                    : isGlobal
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-indigo-400/45 bg-indigo-400/15 text-indigo-200'
                  : 'border-white/[0.07] bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
              }`}
            >
              <span>{group.name}</span>
              <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[10px] text-slate-400">
                {group.all.length}
              </span>
            </button>
          )
        })}
      </div>

      {/* Filters + active resolved hint */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索节点名称..."
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-1.5 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400/50 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {activeGroup?.name === GOOGLE_AI_GROUP_NAME &&
            activeGroup.now === GOOGLE_AI_AUTO_GROUP_NAME &&
            autoGroup?.now && (
              <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200 ring-1 ring-amber-400/20">
                <Zap className="h-3 w-3" />
                自动选中：{autoGroup.now}
              </span>
            )}
          <button
            type="button"
            onClick={() => setOnlyAiUnlocked((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              onlyAiUnlocked
                ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-slate-200'
            }`}
          >
            仅看 AI 可用
          </button>
        </div>
      </div>

      {/* Node Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredNodes.map((nodeName) => {
          const node = proxies?.nodes[nodeName]
          const isSelected = activeGroup?.now === nodeName
          const ai = aiResults[nodeName]
          return (
            <button
              key={nodeName}
              type="button"
              onClick={() => activeGroup && void onSelectProxy(activeGroup.name, nodeName)}
              className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition duration-150 ${
                isSelected
                  ? 'border-emerald-400/55 bg-gradient-to-br from-emerald-500/15 to-teal-500/5 ring-1 ring-emerald-400/25'
                  : 'border-white/[0.07] bg-white/[0.03] hover:border-white/[0.15] hover:bg-white/[0.055]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 text-sm font-medium text-slate-100">{nodeName}</span>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase ${protocolBadgeClass(
                      node?.type
                    )}`}
                  >
                    {node?.type || 'Group'}
                  </span>
                  {ai && (
                    <span
                      title={ai.detail}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                        ai.status === 'unlocked'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : ai.status === 'blocked'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {ai.status === 'unlocked'
                        ? 'AI 可用'
                        : ai.status === 'blocked'
                          ? '地区受限'
                          : '异常'}
                    </span>
                  )}
                </div>
                <span className={`font-mono text-xs ${delayBadgeClass(node?.delay)}`}>
                  {node?.delay && node.delay > 0 ? `${node.delay} ms` : '--'}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {filteredNodes.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          没有匹配的节点{onlyAiUnlocked ? '（尝试先运行「检测 AI 解锁」或取消筛选）' : ''}
        </div>
      )}
    </div>
  )
}
