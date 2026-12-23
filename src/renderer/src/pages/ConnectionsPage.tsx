import React, { useMemo, useState } from 'react'
import { Pause, Play, Search, Trash2, X } from 'lucide-react'
import type { ConnectionsSnapshot, LogEntry } from '@shared/types'
import { formatBytes } from '../utils/format'

interface ConnectionsPageProps {
  connections: ConnectionsSnapshot
  logs: LogEntry[]
  logsPaused: boolean
  onToggleLogsPaused: () => void
  onCloseConnection: (id: string) => Promise<void>
  onCloseAllConnections: () => Promise<void>
  onClearLogs: () => Promise<void>
}

export const ConnectionsPage: React.FC<ConnectionsPageProps> = ({
  connections,
  logs,
  logsPaused,
  onToggleLogsPaused,
  onCloseConnection,
  onCloseAllConnections,
  onClearLogs
}) => {
  const [subTab, setSubTab] = useState<'connections' | 'logs'>('connections')
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<string>('all')

  const filteredConnections = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = connections.connections ?? []
    if (!q) return list
    return list.filter((c) => {
      const target = (c.metadata.host || c.metadata.destinationIP || '').toLowerCase()
      const rule = `${c.rule} ${c.rulePayload}`.toLowerCase()
      const chain = (c.chains || []).join(' ').toLowerCase()
      return target.includes(q) || rule.includes(q) || chain.includes(q)
    })
  }, [connections, search])

  const filteredLogs = useMemo(() => {
    const list = levelFilter === 'all' ? logs : logs.filter((l) => l.type === levelFilter)
    return list.slice().reverse()
  }, [logs, levelFilter])

  const logBadge = (type: string) => {
    switch (type) {
      case 'error':
        return 'text-rose-400 bg-rose-500/15'
      case 'warning':
        return 'text-amber-400 bg-amber-500/15'
      case 'debug':
        return 'text-sky-400 bg-sky-500/15'
      default:
        return 'text-emerald-400 bg-emerald-500/15'
    }
  }

  return (
    <div className="flex h-full flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">连接与日志</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            实时查看每一条流量的域名、命中规则与出口节点，精准确认 Google AI 走向
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-surface-950 p-1">
          <button
            type="button"
            onClick={() => setSubTab('connections')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              subTab === 'connections'
                ? 'bg-indigo-500 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            实时连接 ({connections.connections.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              subTab === 'logs'
                ? 'bg-indigo-500 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            内核日志 ({logs.length})
          </button>
        </div>
      </div>

      {subTab === 'connections' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="筛选域名 / IP / 规则 / 策略链..."
                className="w-full rounded-lg border border-surface-700 bg-surface-850 py-1.5 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span>上传总计 {formatBytes(connections.uploadTotal)}</span>
              <span>下载总计 {formatBytes(connections.downloadTotal)}</span>
              <button
                type="button"
                onClick={() => void onCloseAllConnections()}
                className="btn-secondary px-3 py-1.5 text-xs text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                断开全部
              </button>
            </div>
          </div>

          <div className="card flex-1 overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-surface-700 bg-surface-900 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">目标域名 / IP</th>
                  <th className="px-3 py-2.5 font-medium">命中规则</th>
                  <th className="px-3 py-2.5 font-medium">代理链路</th>
                  <th className="px-3 py-2.5 text-right font-medium">上传</th>
                  <th className="px-3 py-2.5 text-right font-medium">下载</th>
                  <th className="px-3 py-2.5 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-800/80">
                {filteredConnections.map((conn) => {
                  const host = conn.metadata.host || conn.metadata.destinationIP
                  const target = `${host}:${conn.metadata.destinationPort}`
                  const chain = [...(conn.chains || [])].reverse().join(' → ')
                  return (
                    <tr key={conn.id} className="hover:bg-surface-800/40">
                      <td className="max-w-[260px] truncate px-4 py-2 font-mono text-slate-200" title={target}>
                        <span className="mr-1.5 rounded bg-surface-950 px-1 py-0.5 text-[10px] uppercase text-slate-500">
                          {conn.metadata.network}
                        </span>
                        {target}
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-2 text-slate-400" title={`${conn.rule} ${conn.rulePayload}`}>
                        {conn.rule}
                        {conn.rulePayload ? ` (${conn.rulePayload})` : ''}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2 text-emerald-300/90" title={chain}>
                        {chain}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-indigo-300">
                        {formatBytes(conn.upload)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-emerald-300">
                        {formatBytes(conn.download)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void onCloseConnection(conn.id)}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                          title="断开连接"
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
              <div className="p-10 text-center text-sm text-slate-500">暂无活跃连接</div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {['all', 'info', 'warning', 'error', 'debug'].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevelFilter(lv)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium uppercase transition ${
                    levelFilter === lv
                      ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                      : 'border-surface-700 bg-surface-850 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleLogsPaused}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                {logsPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {logsPaused ? '恢复滚动' : '暂停'}
              </button>
              <button
                type="button"
                onClick={() => void onClearLogs()}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </button>
            </div>
          </div>

          <div className="card flex-1 overflow-auto bg-surface-950 p-3 font-mono text-xs leading-relaxed select-text">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-slate-500">暂无日志记录</div>
            ) : (
              <div className="space-y-1">
                {filteredLogs.map((entry, idx) => (
                  <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2 rounded px-1.5 py-0.5 hover:bg-surface-900">
                    <span className="shrink-0 text-slate-600">
                      {new Date(entry.timestamp).toLocaleTimeString('zh-CN')}
                    </span>
                    <span className={`shrink-0 rounded px-1.5 text-[10px] uppercase ${logBadge(entry.type)}`}>
                      {entry.type}
                    </span>
                    <span className="break-all text-slate-300">{entry.payload}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
