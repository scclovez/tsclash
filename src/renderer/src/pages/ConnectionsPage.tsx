import React, { useMemo, useState } from 'react'
import { Pause, Play, Search, Trash2, X } from 'lucide-react'
import type { ConnectionItem, ConnectionsSnapshot, LogEntry } from '@shared/types'
import { formatBytes } from '../utils/format'

interface ConnectionsPageProps {
  connections: ConnectionsSnapshot
  requestHistory: ConnectionItem[]
  logs: LogEntry[]
  logsPaused: boolean
  onToggleLogsPaused: () => void
  onCloseConnection: (id: string) => Promise<void>
  onCloseAllConnections: () => Promise<void>
  onClearRequests: () => void
  onClearLogs: () => Promise<void>
}

export const ConnectionsPage: React.FC<ConnectionsPageProps> = ({
  connections,
  requestHistory,
  logs,
  logsPaused,
  onToggleLogsPaused,
  onCloseConnection,
  onCloseAllConnections,
  onClearRequests,
  onClearLogs
}) => {
  const [subTab, setSubTab] = useState<'requests' | 'connections' | 'logs'>('requests')
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<string>('all')

  const filterConnections = (list: ConnectionItem[]) => {
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((c) => {
      const target = (c.metadata.host || c.metadata.destinationIP || '').toLowerCase()
      const proc = (c.metadata.process || '').toLowerCase()
      const rule = `${c.rule} ${c.rulePayload}`.toLowerCase()
      const chain = (c.chains || []).join(' ').toLowerCase()
      return target.includes(q) || proc.includes(q) || rule.includes(q) || chain.includes(q)
    })
  }

  const filteredRequests = useMemo(
    () => filterConnections(requestHistory),
    [requestHistory, search]
  )
  const filteredConnections = useMemo(
    () => filterConnections(connections.connections ?? []),
    [connections, search]
  )

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs
      .filter((l) => {
        if (levelFilter !== 'all' && l.type !== levelFilter) return false
        if (q && !l.payload.toLowerCase().includes(q)) return false
        return true
      })
      .slice()
      .reverse()
  }, [logs, levelFilter, search])

  const logBadge = (type: string) => {
    switch (type) {
      case 'error':
        return 'text-rose-500 bg-rose-500/15'
      case 'warning':
        return 'text-amber-500 bg-amber-500/15'
      case 'debug':
        return 'text-sky-500 bg-sky-500/15'
      default:
        return 'text-emerald-500 bg-emerald-500/15'
    }
  }

  return (
    <div className="flex h-full flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
            请求
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            追踪历史请求、实时活跃连接与内核日志，快速排查 Google AI 规则命中
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-full p-1"
          style={{ backgroundColor: 'var(--m3-surface-2)' }}
        >
          {(
            [
              { id: 'requests', label: `请求记录 (${requestHistory.length})` },
              { id: 'connections', label: `活跃连接 (${connections.connections.length})` },
              { id: 'logs', label: `日志 (${logs.length})` }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
              style={{
                backgroundColor: subTab === tab.id ? 'var(--m3-primary)' : 'transparent',
                color: subTab === tab.id ? 'var(--m3-on-primary)' : 'var(--m3-text-2)'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--m3-text-3)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={subTab === 'logs' ? '搜索日志内容...' : '搜索域名 / 进程 / 规则 / 出口...'}
            className="m3-input w-full py-1.5 pl-9 pr-3 text-xs"
          />
        </div>

        {subTab === 'requests' && (
          <button type="button" onClick={onClearRequests} className="m3-btn-outlined px-3 py-1.5 text-xs">
            <Trash2 className="h-3.5 w-3.5" />
            清空记录
          </button>
        )}

        {subTab === 'connections' && (
          <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--m3-text-2)' }}>
            <span>上传 {formatBytes(connections.uploadTotal)}</span>
            <span>下载 {formatBytes(connections.downloadTotal)}</span>
            <button
              type="button"
              onClick={() => void onCloseAllConnections()}
              className="m3-btn-outlined px-3 py-1.5 text-xs text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              断开全部
            </button>
          </div>
        )}

        {subTab === 'logs' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {['all', 'info', 'warning', 'error', 'debug'].map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={levelFilter === lv ? 'm3-btn-tonal px-2.5 py-1 text-[11px] uppercase' : 'm3-btn-outlined px-2.5 py-1 text-[11px] uppercase'}
              >
                {lv}
              </button>
            ))}
            <button type="button" onClick={onToggleLogsPaused} className="m3-btn-outlined px-3 py-1 text-xs">
              {logsPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              {logsPaused ? '继续' : '暂停'}
            </button>
            <button type="button" onClick={() => void onClearLogs()} className="m3-btn-outlined px-3 py-1 text-xs">
              清空
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {subTab === 'requests' && (
        <div className="m3-card flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead
              className="sticky top-0"
              style={{
                backgroundColor: 'var(--m3-surface-2)',
                borderBottom: '1px solid var(--m3-border)',
                color: 'var(--m3-text-2)'
              }}
            >
              <tr>
                <th className="px-4 py-2.5 font-medium">时间</th>
                <th className="px-3 py-2.5 font-medium">目标主机</th>
                <th className="px-3 py-2.5 font-medium">进程</th>
                <th className="px-3 py-2.5 font-medium">命中规则</th>
                <th className="px-3 py-2.5 font-medium">策略链路</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((conn) => {
                const host = conn.metadata.host || conn.metadata.destinationIP
                const target = `${host}:${conn.metadata.destinationPort}`
                const chain = [...(conn.chains || [])].reverse().join(' → ')
                return (
                  <tr
                    key={`${conn.id}-${conn.start}`}
                    style={{ borderBottom: '1px solid var(--m3-border)' }}
                  >
                    <td className="whitespace-nowrap px-4 py-2 font-mono" style={{ color: 'var(--m3-text-3)' }}>
                      {conn.start ? new Date(conn.start).toLocaleTimeString('zh-CN', { hour12: false }) : '--'}
                    </td>
                    <td className="max-w-[260px] truncate px-3 py-2 font-mono" style={{ color: 'var(--m3-text)' }} title={target}>
                      <span
                        className="mr-1.5 rounded px-1 py-0.5 text-[10px] uppercase"
                        style={{ backgroundColor: 'var(--m3-surface-2)', color: 'var(--m3-text-3)' }}
                      >
                        {conn.metadata.network}
                      </span>
                      {target}
                    </td>
                    <td className="max-w-[140px] truncate px-3 py-2" style={{ color: 'var(--m3-text-2)' }}>
                      {conn.metadata.process || '-'}
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2" style={{ color: 'var(--m3-text-2)' }} title={`${conn.rule} ${conn.rulePayload}`}>
                      {conn.rule}
                      {conn.rulePayload ? ` (${conn.rulePayload})` : ''}
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2 font-medium" style={{ color: 'var(--m3-primary)' }} title={chain}>
                      {chain}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filteredRequests.length === 0 && (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--m3-text-3)' }}>
              暂无请求记录
            </div>
          )}
        </div>
      )}

      {subTab === 'connections' && (
        <div className="m3-card flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead
              className="sticky top-0"
              style={{
                backgroundColor: 'var(--m3-surface-2)',
                borderBottom: '1px solid var(--m3-border)',
                color: 'var(--m3-text-2)'
              }}
            >
              <tr>
                <th className="px-4 py-2.5 font-medium">目标域名 / IP</th>
                <th className="px-3 py-2.5 font-medium">命中规则</th>
                <th className="px-3 py-2.5 font-medium">代理链路</th>
                <th className="px-3 py-2.5 text-right font-medium">上传</th>
                <th className="px-3 py-2.5 text-right font-medium">下载</th>
                <th className="px-3 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredConnections.map((conn) => {
                const host = conn.metadata.host || conn.metadata.destinationIP
                const target = `${host}:${conn.metadata.destinationPort}`
                const chain = [...(conn.chains || [])].reverse().join(' → ')
                return (
                  <tr key={conn.id} style={{ borderBottom: '1px solid var(--m3-border)' }}>
                    <td className="max-w-[260px] truncate px-4 py-2 font-mono" style={{ color: 'var(--m3-text)' }} title={target}>
                      <span
                        className="mr-1.5 rounded px-1 py-0.5 text-[10px] uppercase"
                        style={{ backgroundColor: 'var(--m3-surface-2)', color: 'var(--m3-text-3)' }}
                      >
                        {conn.metadata.network}
                      </span>
                      {target}
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2" style={{ color: 'var(--m3-text-2)' }} title={`${conn.rule} ${conn.rulePayload}`}>
                      {conn.rule}
                      {conn.rulePayload ? ` (${conn.rulePayload})` : ''}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2 font-medium" style={{ color: 'var(--m3-primary)' }} title={chain}>
                      {chain}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-emerald-500">
                      {formatBytes(conn.upload)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono" style={{ color: 'var(--m3-primary)' }}>
                      {formatBytes(conn.download)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void onCloseConnection(conn.id)}
                        className="rounded-full p-1 transition hover:bg-rose-500/15 hover:text-rose-500"
                        style={{ color: 'var(--m3-text-3)' }}
                        title="断开"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filteredConnections.length === 0 && (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--m3-text-3)' }}>
              暂无活跃连接
            </div>
          )}
        </div>
      )}

      {subTab === 'logs' && (
        <div className="m3-card flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed select-text">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center" style={{ color: 'var(--m3-text-3)' }}>
              暂无日志记录
            </div>
          ) : (
            <div className="space-y-1">
              {filteredLogs.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  className="flex items-start gap-2 rounded-lg px-2 py-1"
                  style={{ backgroundColor: idx % 2 === 0 ? 'transparent' : 'var(--m3-surface-2)' }}
                >
                  <span className="shrink-0" style={{ color: 'var(--m3-text-3)' }}>
                    {new Date(entry.timestamp).toLocaleTimeString('zh-CN', { hour12: false })}
                  </span>
                  <span className={`shrink-0 rounded px-1.5 text-[10px] font-semibold uppercase ${logBadge(entry.type)}`}>
                    {entry.type}
                  </span>
                  <span className="break-all" style={{ color: 'var(--m3-text)' }}>
                    {entry.payload}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
