import React from 'react'
import { ArrowDown, ArrowUp, Copy, Minus, Sparkles, Square, X } from 'lucide-react'
import type { CoreStatus, ProxyMode, TrafficTick } from '@shared/types'
import { formatSpeed } from '../utils/format'

interface TitleBarProps {
  coreStatus: CoreStatus
  mode: ProxyMode
  latestTraffic: TrafficTick
  maximized: boolean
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
  latestTraffic,
  maximized,
  onMinimize,
  onToggleMaximize,
  onClose
}) => {
  return (
    <header className="app-drag flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-black/25 pl-3.5 backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <div className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-emerald-400/25 to-indigo-500/30 ring-1 ring-emerald-400/30">
          <Sparkles className="h-3 w-3 text-emerald-300" />
        </div>
        <span className="text-xs font-semibold tracking-wide text-slate-100">tsclash</span>
        <span
          className={`h-1.5 w-1.5 rounded-full transition-colors ${
            coreStatus.running
              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
              : 'bg-slate-600'
          }`}
          title={coreStatus.running ? '内核运行中' : '内核已停止'}
        />
        <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
          {MODE_LABELS[mode]}
        </span>
      </div>

      <div className="flex h-full items-center">
        {coreStatus.running && (
          <div className="mr-3 hidden items-center gap-3 rounded-full border border-white/[0.06] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] sm:flex">
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <ArrowDown className="h-2.5 w-2.5" />
              {formatSpeed(latestTraffic.down)}
            </span>
            <span className="inline-flex items-center gap-1 text-indigo-300">
              <ArrowUp className="h-2.5 w-2.5" />
              {formatSpeed(latestTraffic.up)}
            </span>
          </div>
        )}

        <div className="app-no-drag flex h-full items-center">
          <button
            type="button"
            onClick={onMinimize}
            className="flex h-full w-11 items-center justify-center text-slate-400 transition hover:bg-white/[0.08] hover:text-slate-100"
            title="最小化"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMaximize}
            className="flex h-full w-11 items-center justify-center text-slate-400 transition hover:bg-white/[0.08] hover:text-slate-100"
            title={maximized ? '还原' : '最大化'}
          >
            {maximized ? (
              <Copy className="h-3 w-3 rotate-90" />
            ) : (
              <Square className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-full w-11 items-center justify-center text-slate-400 transition hover:bg-rose-500/90 hover:text-white"
            title="关闭"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  )
}
