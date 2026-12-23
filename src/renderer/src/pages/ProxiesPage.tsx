import React, { useMemo, useState } from 'react'
import { ArrowUpDown, Check, Gauge, Globe, LayoutGrid, Search, Sparkles, Zap } from 'lucide-react'
import { GOOGLE_AI_AUTO_GROUP_NAME, GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  AiUnlockResult,
  CoreStatus,
  NodeProbeProgress,
  ProxiesPayload,
  ProxyColumns,
  ProxyMode,
  ProxySortMode
} from '@shared/types'
import { delayBadgeClass } from '../utils/format'

interface ProxiesPageProps {
  mode: ProxyMode
  sortMode: ProxySortMode
  columns: ProxyColumns
  coreStatus: CoreStatus
  proxies: ProxiesPayload | null
  aiResults: Record<string, AiUnlockResult>
  probeProgress: NodeProbeProgress | null
  onChangeSort: (sort: ProxySortMode) => void
  onChangeColumns: (cols: ProxyColumns) => void
  onSelectProxy: (groupName: string, proxyName: string) => Promise<void>
  onTestNodeDelay: (proxyName: string) => Promise<void>
  onTestGroupDelay: (groupName: string) => Promise<void>
  onProbeNodes: (nodeNames: string[]) => Promise<void>
  onRefreshProxies: () => Promise<void>
}

export const ProxiesPage: React.FC<ProxiesPageProps> = ({
  mode,
  sortMode,
  columns,
  coreStatus,
  proxies,
  aiResults,
  probeProgress,
  onChangeSort,
  onChangeColumns,
  onSelectProxy,
  onTestNodeDelay,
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
  const [testingSingle, setTestingSingle] = useState<string | null>(null)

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
    const list = activeGroup.all.filter((name) => {
      if (q && !name.toLowerCase().includes(q)) return false
      if (onlyAiUnlocked && aiResults[name]?.status !== 'unlocked') return false
      return true
    })

    if (sortMode === 'name') {
      return [...list].sort((a, b) => a.localeCompare(b, 'zh-CN'))
    }
    if (sortMode === 'delay') {
      return [...list].sort((a, b) => {
        const da = proxies?.nodes[a]?.delay
        const db = proxies?.nodes[b]?.delay
        const va = da && da > 0 ? da : Number.MAX_SAFE_INTEGER
        const vb = db && db > 0 ? db : Number.MAX_SAFE_INTEGER
        return va - vb
      })
    }
    return list
  }, [activeGroup, search, onlyAiUnlocked, aiResults, sortMode, proxies])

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

  const handleSingleDelay = async (e: React.MouseEvent, nodeName: string) => {
    e.stopPropagation()
    if (testingSingle) return
    setTestingSingle(nodeName)
    try {
      await onTestNodeDelay(nodeName)
    } finally {
      setTestingSingle(null)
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
      <div className="m3-card flex h-72 flex-col items-center justify-center p-8 text-center">
        <Globe className="mb-3 h-8 w-8" style={{ color: 'var(--m3-text-3)' }} />
        <p className="text-base font-medium" style={{ color: 'var(--m3-text)' }}>
          内核尚未运行
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--m3-text-3)' }}>
          点击仪表盘右下角启动按钮即可管理策略组与节点
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
            代理
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            {mode === 'global'
              ? '全局模式：流量直接走 GLOBAL 选中的出口'
              : '点击卡片切换节点 · 点击延迟数字单独测速'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onRefreshProxies} className="m3-btn-outlined text-xs">
            刷新
          </button>
          <button
            type="button"
            onClick={handleDelayTest}
            disabled={!activeGroup || testingDelay}
            className="m3-btn-tonal text-xs"
          >
            <Gauge className="h-3.5 w-3.5" />
            {testingDelay ? '测速中...' : '测速'}
          </button>
          <button
            type="button"
            onClick={handleAiProbe}
            disabled={!activeGroup || isProbing}
            className="m3-btn-filled text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isProbing
              ? `检测中 (${probeProgress?.done}/${probeProgress?.total})`
              : 'AI 解锁检测'}
          </button>
        </div>
      </div>

      {isProbing && probeProgress && (
        <div className="m3-card p-3">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--m3-text-2)' }}>
            <span>正在隔离探测：{probeProgress.result.nodeName}</span>
            <span className="font-mono font-semibold" style={{ color: 'var(--m3-primary)' }}>
              {probePercent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--m3-surface-2)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${probePercent}%`, backgroundColor: 'var(--m3-primary)' }}
            />
          </div>
        </div>
      )}

      {/* Group Pills */}
      <div className="flex flex-wrap gap-2">
        {groups.map((group) => {
          const active = activeGroup?.name === group.name
          return (
            <button
              key={group.name}
              type="button"
              onClick={() => setSelectedGroupName(group.name)}
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition"
              style={{
                backgroundColor: active ? 'var(--m3-primary-container)' : 'var(--m3-surface)',
                borderColor: active ? 'var(--m3-primary)' : 'var(--m3-border)',
                color: active ? 'var(--m3-on-primary-container)' : 'var(--m3-text-2)'
              }}
            >
              <span>{group.name}</span>
              <span className="rounded-full px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--m3-surface-2)' }}>
                {group.all.length}
              </span>
            </button>
          )
        })}
      </div>

      {/* FlClash Toolbar: Search + Sort + Columns + AI filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[200px] max-w-xs flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--m3-text-3)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索节点..."
            className="m3-input w-full py-1.5 pl-9 pr-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeGroup?.name === GOOGLE_AI_GROUP_NAME &&
            activeGroup.now === GOOGLE_AI_AUTO_GROUP_NAME &&
            autoGroup?.now && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-amber-500"
                style={{ backgroundColor: 'var(--m3-surface)', border: '1px solid var(--m3-border)' }}
              >
                <Zap className="h-3 w-3" />
                {autoGroup.now}
              </span>
            )}

          <div
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs"
            style={{ backgroundColor: 'var(--m3-surface)', border: '1px solid var(--m3-border)', color: 'var(--m3-text-2)' }}
          >
            <ArrowUpDown className="h-3 w-3" />
            <select
              value={sortMode}
              onChange={(e) => onChangeSort(e.target.value as ProxySortMode)}
              className="bg-transparent text-xs focus:outline-none"
            >
              <option value="default">默认排序</option>
              <option value="delay">按延迟</option>
              <option value="name">按名称</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => onChangeColumns(columns === 3 ? 2 : 3)}
            className="m3-btn-outlined px-3 py-1 text-xs"
            title="切换列数"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {columns} 列
          </button>

          <button
            type="button"
            onClick={() => setOnlyAiUnlocked((v) => !v)}
            className={onlyAiUnlocked ? 'm3-btn-tonal px-3 py-1 text-xs' : 'm3-btn-outlined px-3 py-1 text-xs'}
          >
            仅看 AI 可用
          </button>
        </div>
      </div>

      {/* Node Grid */}
      <div
        className={`grid grid-cols-1 gap-2.5 ${
          columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {filteredNodes.map((nodeName) => {
          const node = proxies?.nodes[nodeName]
          const isSelected = activeGroup?.now === nodeName
          const ai = aiResults[nodeName]
          return (
            <button
              key={nodeName}
              type="button"
              onClick={() => activeGroup && void onSelectProxy(activeGroup.name, nodeName)}
              className="flex flex-col justify-between rounded-2xl border p-3.5 text-left transition"
              style={{
                backgroundColor: isSelected ? 'var(--m3-primary-container)' : 'var(--m3-surface)',
                borderColor: isSelected ? 'var(--m3-primary)' : 'var(--m3-border)',
                color: isSelected ? 'var(--m3-on-primary-container)' : 'var(--m3-text)',
                boxShadow: 'var(--m3-shadow)'
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 text-[13px] font-medium">{nodeName}</span>
                {isSelected && <Check className="h-4 w-4 shrink-0" />}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase"
                    style={{ backgroundColor: 'var(--m3-surface-2)', color: 'var(--m3-text-2)' }}
                  >
                    {node?.type || 'Group'}
                  </span>
                  {ai && (
                    <span
                      title={ai.detail}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                        ai.status === 'unlocked'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : ai.status === 'blocked'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {ai.status === 'unlocked' ? 'AI 可用' : ai.status === 'blocked' ? '受限' : '异常'}
                    </span>
                  )}
                </div>

                {node ? (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => void handleSingleDelay(e, nodeName)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSingleDelay(e as unknown as React.MouseEvent, nodeName)
                    }}
                    className={`rounded-md px-1.5 py-0.5 font-mono text-xs transition hover:bg-black/10 dark:hover:bg-white/10 ${delayBadgeClass(
                      node.delay
                    )}`}
                    title="点击单独测速"
                  >
                    {testingSingle === nodeName
                      ? '...'
                      : node.delay && node.delay > 0
                        ? `${node.delay} ms`
                        : '--'}
                  </span>
                ) : (
                  <span className="font-mono text-xs" style={{ color: 'var(--m3-text-3)' }}>
                    组
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {filteredNodes.length === 0 && (
        <div className="m3-card p-8 text-center text-sm" style={{ color: 'var(--m3-text-3)' }}>
          没有匹配的节点
        </div>
      )}
    </div>
  )
}
