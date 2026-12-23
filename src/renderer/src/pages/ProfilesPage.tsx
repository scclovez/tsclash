import React, { useState } from 'react'
import {
  CheckCircle2,
  Code2,
  FolderOpen,
  Link2,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react'
import type { ProfileItem, RuntimeConfigPreview } from '@shared/types'
import { formatBytes, formatRelativeTime } from '../utils/format'

interface ProfilesPageProps {
  profiles: ProfileItem[]
  activeProfileId: string | null
  onImportUrl: (url: string, name?: string) => Promise<void>
  onImportFile: () => Promise<void>
  onRefresh: (id: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onActivate: (id: string) => Promise<void>
  onPreviewRuntime: (profileId?: string) => Promise<RuntimeConfigPreview>
}

export const ProfilesPage: React.FC<ProfilesPageProps> = ({
  profiles,
  activeProfileId,
  onImportUrl,
  onImportFile,
  onRefresh,
  onDelete,
  onActivate,
  onPreviewRuntime
}) => {
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [importing, setImporting] = useState(false)
  const [refreshingId, setRefreshingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<RuntimeConfigPreview | null>(null)

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    setImporting(true)
    setError(null)
    try {
      await onImportUrl(url.trim(), name.trim() || undefined)
      setUrl('')
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setImporting(false)
    }
  }

  const handleImportFile = async () => {
    setError(null)
    try {
      await onImportFile()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleRefresh = async (id: string) => {
    setRefreshingId(id)
    setError(null)
    try {
      await onRefresh(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRefreshingId(null)
    }
  }

  const handleOpenPreview = async (id: string) => {
    try {
      const data = await onPreviewRuntime(id)
      setPreview(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">订阅管理</h1>
        <p className="mt-0.5 text-sm text-slate-400">
          原订阅文件不会被修改，Google AI 防泄漏策略会在运行时自动合成
        </p>
      </div>

      {/* Import Form */}
      <div className="card p-4">
        <form onSubmit={handleImportUrl} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="粘贴 Clash / FlClash 订阅 URL (https://...)"
              className="w-full rounded-lg border border-surface-700 bg-surface-950 py-2 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="备注名称 (可选)"
            className="w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none sm:w-40"
          />
          <button type="submit" disabled={importing} className="btn-primary shrink-0">
            {importing ? '导入中...' : '导入订阅'}
          </button>
          <button type="button" onClick={handleImportFile} className="btn-secondary shrink-0">
            <FolderOpen className="h-4 w-4" />
            本地 YAML
          </button>
        </form>
        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Profile List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {profiles.map((item) => {
          const active = item.id === activeProfileId
          const sub = item.subscriptionInfo
          const used = sub ? sub.upload + sub.download : 0
          const percent = sub && sub.total > 0 ? Math.min(100, (used / sub.total) * 100) : 0

          return (
            <div
              key={item.id}
              className={`card flex flex-col justify-between p-4 transition ${
                active ? 'border-emerald-400/50 ring-1 ring-emerald-400/20' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {item.name}
                      </span>
                      {active && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          使用中
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {item.sourceType === 'url' ? 'URL 订阅' : '本地文件'} · {item.nodeCount} 个节点 ·
                      更新于 {formatRelativeTime(item.updatedAt)}
                    </div>
                  </div>
                </div>

                {sub && sub.total > 0 && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        已用 {formatBytes(used)} / {formatBytes(sub.total)}
                      </span>
                      {sub.expire && (
                        <span>到期 {new Date(sub.expire * 1000).toLocaleDateString('zh-CN')}</span>
                      )}
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-950">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-indigo-400"
                        style={{ width: `${percent.toFixed(1)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!active && (
                  <button
                    type="button"
                    onClick={() => void onActivate(item.id)}
                    className="btn-emerald px-3 py-1.5 text-xs"
                  >
                    启用
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleRefresh(item.id)}
                  disabled={refreshingId === item.id}
                  className="btn-secondary px-2.5 py-1.5 text-xs"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshingId === item.id ? 'animate-spin' : ''}`}
                  />
                  更新
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenPreview(item.id)}
                  className="btn-secondary px-2.5 py-1.5 text-xs"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  查看合成配置
                </button>
                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  className="ml-auto rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                  title="删除订阅"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {profiles.length === 0 && (
        <div className="card p-10 text-center text-sm text-slate-500">
          尚未导入任何订阅，在上方粘贴订阅链接或选择本地 YAML 文件即可开始。
        </div>
      )}

      {/* Runtime Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-surface-700 bg-surface-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-surface-700 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">运行时合成配置预览</h3>
                <p className="text-xs text-slate-400">
                  Google AI 策略组候选节点：{preview.googleAiNodeCount} 个
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-surface-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-surface-700 bg-surface-950/60 px-5 py-2.5">
              <div className="flex flex-wrap gap-1.5">
                {preview.appliedHardening.map((label) => (
                  <span
                    key={label}
                    className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300"
                  >
                    {label}
                  </span>
                ))}
              </div>
              {preview.warnings.length > 0 && (
                <div className="mt-2 space-y-1">
                  {preview.warnings.map((w) => (
                    <div key={w} className="text-[11px] text-amber-300">
                      提示：{w}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <pre className="flex-1 overflow-auto bg-surface-950 p-4 font-mono text-xs leading-relaxed text-slate-300 select-text">
              {preview.yaml}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
