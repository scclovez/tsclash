import React, { useMemo, useState } from 'react'
import { Check, Gauge, Search, Sparkles } from 'lucide-react'
import { GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  AiUnlockResult,
  CoreStatus,
  NodeProbeProgress,
  ProxiesPayload
} from '@shared/types'
import { delayBadgeClass } from '../utils/format'

interface ProxiesPageProps {
  coreStatus: CoreStatus
  proxies: ProxiesPayload | null
  aiResults: Record<string, AiUnlockResult>
  probeProgress: NodeProbeProgress | null
  onSelectProxy: (groupName: string, proxyName: string) => Promise<void>
  onTestGroupDelay: (groupName: string) => Promise<void>
  onProbeNodes: (nodeNames: string[]) => Promise<void>
  onRefreshProxies: () => Promise<void>
}

export const ProxiesPage: React.FC<ProxiesPageProps> = ({
  coreStatus,
  proxies,
  aiResults,
  probeProgress,
  onSelectProxy,
  onTestGroupDelay,
  onProbeNodes,
  onRefreshProxies
}) => {
  const groups = proxies?.groups ?? []
  const [selectedGroupName, setSelectedGroupName] = useState<string>('')
  const [search, setSearch] = useState('')
  const [onlyAiUnlocked, setOnlyAiUnlocked] = useState(false)
  const [testingDelay, setTestingDelay] = useState(false)

  const activeGroup = useMemo(() => {
    if (selectedGroupName) {
      const found = groups.find((g) => g.name === selectedGroupName)
      if (found) return found
    }
    return groups.find((g) => g.name === GOOGLE_AI_GROUP_NAME) ?? groups[0] ?? null
  }, [groups, selectedGroupName])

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
        <p className="text-base font-medium text-slate-200">内核尚未运行</p>
        <p className="mt-1 text-sm text-slate-400">启动 mihomo 内核后即可查看策略组与节点状态</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">节点代理</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            通过隔离探测端口按需检测 Google AI 解锁，不打断当前连接
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onRefreshProxies} className="btn-secondary text-xs">
            刷新
          </button>
          <button
            type="button"
            onClick={handleDelayTest}
            disabled={!activeGroup || testingDelay}
            className="btn-secondary text-xs"
          >
            <Gauge className="h-3.5 w-3.5" />
            {testingDelay ? '测速中...' : '延迟测速'}
          </button>
          <button
            type="button"
            onClick={handleAiProbe}
            disabled={!activeGroup || isProbing}
            className="btn-emerald text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isProbing
              ? `AI 检测中 (${probeProgress?.done}/${probeProgress?.total})`
              : '检测 Google AI 解锁'}
          </button>
        </div>
      </div>

      {/* Group Tabs */}
      <div className="flex flex-wrap gap-2">
        {groups.map((group) => {
          const isAi = group.name === GOOGLE_AI_GROUP_NAME
          const active = activeGroup?.name === group.name
          return (
            <button
              key={group.name}
              type="button"
              onClick={() => setSelectedGroupName(group.name)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? isAi
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                  : 'border-surface-700 bg-surface-850 text-slate-400 hover:bg-surface-800 hover:text-slate-200'
              }`}
            >
              <span>{group.name}</span>
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] text-slate-400">
                {group.all.length}
              </span>
            </button>
          )
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索节点名称..."
            className="w-full rounded-lg border border-surface-700 bg-surface-850 py-1.5 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyAiUnlocked((v) => !v)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            onlyAiUnlocked
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              : 'border-surface-700 bg-surface-850 text-slate-400 hover:text-slate-200'
          }`}
        >
          仅看 AI 可用节点
        </button>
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
              className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? 'border-emerald-400/60 bg-emerald-500/10 ring-1 ring-emerald-400/25'
                  : 'border-surface-700/80 bg-surface-850 hover:border-surface-600 hover:bg-surface-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 text-sm font-medium text-slate-100">{nodeName}</span>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-surface-950 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                    {node?.type || 'Group'}
                  </span>
                  {ai && (
                    <span
                      title={ai.detail}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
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
          没有匹配的节点{onlyAiUnlocked ? '（尝试先运行「检测 Google AI 解锁」或取消筛选）' : ''}
        </div>
      )}
    </div>
  )
}
