import React, { useState } from 'react'
import {
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Edit3,
  FileEdit,
  FolderOpen,
  Link2,
  RefreshCw,
  Save,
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
  onImportText: (content: string, name?: string) => Promise<void>
  onUpdateMeta: (id: string, meta: { name: string; url?: string }) => Promise<void>
  onReadRaw: (id: string) => Promise<string>
  onSaveRaw: (id: string, content: string) => Promise<void>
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
  onImportText,
  onUpdateMeta,
  onReadRaw,
  onSaveRaw,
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
  const [editingMeta, setEditingMeta] = useState<{ id: string; name: string; url: string } | null>(null)
  const [editingRaw, setEditingRaw] = useState<{ id: string; name: string; content: string } | null>(null)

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

  const handleClipboardImport = async () => {
    setError(null)
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        setError('剪贴板为空')
        return
      }
      if (/^https?:\/\//i.test(text)) {
        await onImportUrl(text)
      } else {
        await onImportText(text)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleOpenRawEditor = async (item: ProfileItem) => {
    setError(null)
    try {
      const content = await onReadRaw(item.id)
      setEditingRaw({ id: item.id, name: item.name, content })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMeta) return
    try {
      await onUpdateMeta(editingMeta.id, { name: editingMeta.name, url: editingMeta.url })
      setEditingMeta(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSaveRaw = async () => {
    if (!editingRaw) return
    try {
      await onSaveRaw(editingRaw.id, editingRaw.content)
      setEditingRaw(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
          配置
        </h1>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
          原配置不会被修改，Google AI 防泄漏策略会在运行时自动合成
        </p>
      </div>

      {/* Add Profile Card */}
      <div className="m3-card p-4">
        <form onSubmit={handleImportUrl} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Link2
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--m3-text-3)' }}
            />
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="粘贴 Clash / FlClash 订阅 URL..."
              className="m3-input w-full py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="备注名 (可选)"
            className="m3-input w-full px-3 py-2 text-xs sm:w-36"
          />
          <button type="submit" disabled={importing} className="m3-btn-filled shrink-0 text-xs">
            {importing ? '导入中...' : '添加'}
          </button>
          <button type="button" onClick={() => void onImportFile()} className="m3-btn-outlined shrink-0 text-xs">
            <FolderOpen className="h-3.5 w-3.5" />
            文件
          </button>
          <button
            type="button"
            onClick={() => void handleClipboardImport()}
            className="m3-btn-tonal shrink-0 text-xs"
            title="自动识别剪贴板中的订阅 URL 或 YAML 内容"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            剪贴板
          </button>
        </form>
        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </div>
        )}
      </div>

      {/* Profile Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {profiles.map((item) => {
          const active = item.id === activeProfileId
          const sub = item.subscriptionInfo
          const used = sub ? sub.upload + sub.download : 0
          const percent = sub && sub.total > 0 ? Math.min(100, (used / sub.total) * 100) : 0

          return (
            <div
              key={item.id}
              className="m3-card flex flex-col justify-between p-4"
              style={{
                borderColor: active ? 'var(--m3-primary)' : 'var(--m3-border)'
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                        {item.name}
                      </span>
                      {active && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--m3-primary-container)',
                            color: 'var(--m3-on-primary-container)'
                          }}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          使用中
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs" style={{ color: 'var(--m3-text-3)' }}>
                      {item.sourceType === 'url' ? 'URL 订阅' : '本地配置'} · {item.nodeCount} 节点 ·{' '}
                      {formatRelativeTime(item.updatedAt)}
                    </div>
                  </div>
                </div>

                {sub && sub.total > 0 && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--m3-text-2)' }}>
                      <span>
                        {formatBytes(used)} / {formatBytes(sub.total)}
                      </span>
                      {sub.expire && <span>到期 {new Date(sub.expire * 1000).toLocaleDateString('zh-CN')}</span>}
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--m3-surface-2)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${percent.toFixed(1)}%`, backgroundColor: 'var(--m3-primary)' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {!active && (
                  <button
                    type="button"
                    onClick={() => void onActivate(item.id)}
                    className="m3-btn-filled px-3 py-1 text-xs"
                  >
                    启用
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRefreshingId(item.id)
                    void onRefresh(item.id).finally(() => setRefreshingId(null))
                  }}
                  disabled={refreshingId === item.id}
                  className="m3-btn-outlined px-2.5 py-1 text-xs"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingId === item.id ? 'animate-spin' : ''}`} />
                  更新
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMeta({ id: item.id, name: item.name, url: item.url || '' })}
                  className="m3-btn-outlined px-2.5 py-1 text-xs"
                >
                  <Edit3 className="h-3 w-3" />
                  信息
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenRawEditor(item)}
                  className="m3-btn-outlined px-2.5 py-1 text-xs"
                >
                  <FileEdit className="h-3 w-3" />
                  YAML
                </button>
                <button
                  type="button"
                  onClick={() => void onPreviewRuntime(item.id).then(setPreview)}
                  className="m3-btn-tonal px-2.5 py-1 text-xs"
                >
                  <Code2 className="h-3 w-3" />
                  合成
                </button>
                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  className="ml-auto rounded-full p-1.5 transition hover:bg-rose-500/15 hover:text-rose-500"
                  style={{ color: 'var(--m3-text-3)' }}
                  title="删除"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {profiles.length === 0 && (
        <div className="m3-card p-10 text-center text-sm" style={{ color: 'var(--m3-text-3)' }}>
          尚未添加任何配置，支持 URL、本地文件与剪贴板导入。
        </div>
      )}

      {/* Edit Meta Modal */}
      {editingMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSaveMeta} className="m3-card w-full max-w-md space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                编辑配置信息
              </h3>
              <button type="button" onClick={() => setEditingMeta(null)} style={{ color: 'var(--m3-text-3)' }}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1 text-xs" style={{ color: 'var(--m3-text-2)' }}>
              <span>配置名称</span>
              <input
                type="text"
                required
                value={editingMeta.name}
                onChange={(e) => setEditingMeta({ ...editingMeta, name: e.target.value })}
                className="m3-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs" style={{ color: 'var(--m3-text-2)' }}>
              <span>订阅地址 / 路径</span>
              <input
                type="text"
                value={editingMeta.url}
                onChange={(e) => setEditingMeta({ ...editingMeta, url: e.target.value })}
                className="m3-input w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingMeta(null)} className="m3-btn-outlined text-xs">
                取消
              </button>
              <button type="submit" className="m3-btn-filled text-xs">
                <Save className="h-3.5 w-3.5" />
                保存
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Raw YAML Editor Modal */}
      {editingRaw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
          <div className="m3-card flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5" style={{ borderBottom: '1px solid var(--m3-border)' }}>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                编辑原始 YAML：{editingRaw.name}
              </h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => void handleSaveRaw()} className="m3-btn-filled px-3 py-1 text-xs">
                  <Save className="h-3.5 w-3.5" />
                  保存并重载
                </button>
                <button type="button" onClick={() => setEditingRaw(null)} style={{ color: 'var(--m3-text-3)' }}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <textarea
              value={editingRaw.content}
              onChange={(e) => setEditingRaw({ ...editingRaw, content: e.target.value })}
              className="flex-1 resize-none p-4 font-mono text-xs leading-relaxed focus:outline-none select-text"
              style={{ backgroundColor: 'var(--m3-surface-2)', color: 'var(--m3-text)' }}
              spellCheck={false}
            />
          </div>
        </div>
      )}

      {/* Runtime Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
          <div className="m3-card flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5" style={{ borderBottom: '1px solid var(--m3-border)' }}>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                  运行时合成配置预览
                </h3>
                <p className="text-xs" style={{ color: 'var(--m3-text-3)' }}>
                  Google AI 策略组候选节点：{preview.googleAiNodeCount} 个
                </p>
              </div>
              <button type="button" onClick={() => setPreview(null)} style={{ color: 'var(--m3-text-3)' }}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-2.5" style={{ borderBottom: '1px solid var(--m3-border)', backgroundColor: 'var(--m3-surface-2)' }}>
              <div className="flex flex-wrap gap-1.5">
                {preview.appliedHardening.map((label) => (
                  <span
                    key={label}
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)'
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <pre
              className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed select-text"
              style={{ backgroundColor: 'var(--m3-bg)', color: 'var(--m3-text)' }}
            >
              {preview.yaml}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
