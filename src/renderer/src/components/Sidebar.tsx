import React from 'react'
import {
  Activity,
  FileCode2,
  Globe,
  LayoutDashboard,
  Settings,
  ShieldCheck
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

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard },
  { id: 'proxies', label: '节点代理', icon: Globe },
  { id: 'profiles', label: '订阅管理', icon: FileCode2 },
  { id: 'diagnostics', label: 'AI 体检', icon: ShieldCheck },
  { id: 'connections', label: '连接日志', icon: Activity },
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
    <aside className="flex h-full w-52 shrink-0 flex-col border-r border-white/[0.06] bg-black/20 px-3 py-4 backdrop-blur-md">
      <div className="mb-3 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        导航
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
              className={`group relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition duration-150 ${
                active
                  ? 'bg-gradient-to-r from-emerald-500/15 via-indigo-500/15 to-transparent text-white ring-1 ring-white/[0.1]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-emerald-400 to-indigo-400" />
              )}
              <Icon
                className={`h-4 w-4 transition ${
                  active ? 'text-emerald-300' : 'text-slate-500 group-hover:text-slate-300'
                }`}
              />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-4 space-y-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">内核状态</span>
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              coreStatus.running ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                coreStatus.running ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
              }`}
            />
            {coreStatus.running ? '运行中' : '已停止'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <span
            className={`rounded-lg py-1 text-center text-[10px] font-medium transition ${
              systemProxyEnabled
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25'
                : 'bg-white/[0.04] text-slate-500'
            }`}
          >
            系统代理
          </span>
          <span
            className={`rounded-lg py-1 text-center text-[10px] font-medium transition ${
              tunEnabled && coreStatus.tunActive
                ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/30'
                : 'bg-white/[0.04] text-slate-500'
            }`}
          >
            TUN
          </span>
        </div>
      </div>
    </aside>
  )
}
