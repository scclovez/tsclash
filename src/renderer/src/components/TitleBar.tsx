import React from 'react'
import { Copy, Minus, Moon, Sparkles, Square, Sun, X } from 'lucide-react'
import type { CoreStatus, ProxyMode } from '@shared/types'

interface TitleBarProps {
  coreStatus: CoreStatus
  mode: ProxyMode
  effectiveTheme: 'light' | 'dark'
  maximized: boolean
  onToggleTheme: () => void
  onMinimize: () => void
  onToggleMaximize: () => void
  onClose: () => void
}

const MODE_LABELS: Record<ProxyMode, string> = {
  rule: '规则',
  global: '全局',
  direct: '直连'
}

export const TitleBar: React.FC<TitleBarProps> = ({
  coreStatus,
  mode,
  effectiveTheme,
  maximized,
  onToggleTheme,
  onMinimize,
  onToggleMaximize,
  onClose
}) => {
  return (
    <header
      className="app-drag flex h-9 shrink-0 items-center justify-between pl-3.5"
      style={{
        backgroundColor: 'var(--m3-rail)',
        borderBottom: '1px solid var(--m3-border)'
      }}
    >
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-5 w-5 items-center justify-center rounded-md"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)'
          }}
        >
          <Sparkles className="h-3 w-3" />
        </div>
        <span className="text-xs font-semibold tracking-wide" style={{ color: 'var(--m3-text)' }}>
          tsclash
        </span>
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor: coreStatus.running ? '#10b981' : 'var(--m3-text-3)'
          }}
          title={coreStatus.running ? '内核运行中' : '内核已停止'}
        />
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor: 'var(--m3-surface-2)',
            color: 'var(--m3-text-2)'
          }}
        >
          {MODE_LABELS[mode]}
        </span>
      </div>

      <div className="app-no-drag flex h-full items-center">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-full w-10 items-center justify-center transition hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: 'var(--m3-text-2)' }}
          title={effectiveTheme === 'dark' ? '切换浅色模式' : '切换深色模式'}
        >
          {effectiveTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onMinimize}
          className="flex h-full w-11 items-center justify-center transition hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: 'var(--m3-text-2)' }}
          title="最小化"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleMaximize}
          className="flex h-full w-11 items-center justify-center transition hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: 'var(--m3-text-2)' }}
          title={maximized ? '还原' : '最大化'}
        >
          {maximized ? <Copy className="h-3 w-3 rotate-90" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-full w-11 items-center justify-center transition hover:bg-rose-500 hover:text-white"
          style={{ color: 'var(--m3-text-2)' }}
          title="关闭"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
