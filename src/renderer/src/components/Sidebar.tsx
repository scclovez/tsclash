import React from 'react'
import {
  Activity,
  FileCode2,
  Globe,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import type { CoreStatus } from '@shared/types'

export type NavTab =
  | 'dashboard'
  | 'proxies'
  | 'profiles'
  | 'diagnostics'
  | 'connections'
  | 'settings'

interface SidebarProps {
  activeTab: NavTab
  onSelect: (tab: NavTab) => void
  coreStatus: CoreStatus
  systemProxyEnabled: boolean
  tunEnabled: boolean
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard },
  { id: 'proxies', label: '节点代理', icon: Globe },
  { id: 'profiles', label: '订阅管理', icon: FileCode2 },
  { id: 'diagnostics', label: 'Google AI 体检', icon: ShieldCheck },
  { id: 'connections', label: '连接与日志', icon: Activity },
  { id: 'settings', label: '设置', icon: Settings }
]

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  coreStatus,
  systemProxyEnabled,
  tunEnabled
}) => {
  return (
    <aside className="flex h-full w-56 shrink-0 flex-col border-r border-surface-700/80 bg-surface-950 px-3 py-4">
      <div className="mb-6 flex items-center gap-2.5 px-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-indigo-500/30 ring-1 ring-emerald-400/30">
          <Sparkles className="h-5 w-5 text-emerald-400" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold tracking-tight text-slate-100">tsclash</span>
            <span
              className={`h-2 w-2 rounded-full ${
                coreStatus.running ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-slate-600'
              }`}
              title={coreStatus.running ? '内核运行中' : '内核未运行'}
            />
          </div>
          <p className="text-[11px] text-slate-500">Google AI 代理守护</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/25'
                  : 'text-slate-400 hover:bg-surface-800 hover:text-slate-200'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-4 space-y-2 rounded-xl border border-surface-700/70 bg-surface-900/90 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">内核状态</span>
          <span className={coreStatus.running ? 'font-medium text-emerald-400' : 'text-rose-400'}>
            {coreStatus.running ? '运行中' : '已停止'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`flex-1 rounded-md py-1 text-center text-[11px] font-medium ${
              systemProxyEnabled
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                : 'bg-surface-800 text-slate-500'
            }`}
          >
            系统代理
          </span>
          <span
            className={`flex-1 rounded-md py-1 text-center text-[11px] font-medium ${
              tunEnabled && coreStatus.tunActive
                ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30'
                : 'bg-surface-800 text-slate-500'
            }`}
          >
            TUN
          </span>
        </div>
      </div>
    </aside>
  )
}
