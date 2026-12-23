import React from 'react'
import {
  Activity,
  FileText,
  FolderCog,
  Globe,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal
} from 'lucide-react'
import type { CoreStatus } from '@shared/types'

export type NavTab =
  | 'dashboard'
  | 'proxies'
  | 'profiles'
  | 'requests'
  | 'rules'
  | 'diagnostics'
  | 'tools'

interface SidebarProps {
  activeTab: NavTab
  onSelect: (tab: NavTab) => void
  coreStatus: CoreStatus
}

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard },
  { id: 'proxies', label: '代理', icon: Globe },
  { id: 'profiles', label: '配置', icon: FolderCog },
  { id: 'requests', label: '请求', icon: Activity },
  { id: 'rules', label: '规则', icon: FileText },
  { id: 'diagnostics', label: 'AI 体检', icon: ShieldCheck },
  { id: 'tools', label: '工具', icon: SlidersHorizontal }
]

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelect, coreStatus }) => {
  return (
    <aside
      className="flex h-full w-48 shrink-0 flex-col px-2.5 py-3"
      style={{
        backgroundColor: 'var(--m3-rail)',
        borderRight: '1px solid var(--m3-border)'
      }}
    >
      <nav className="flex-1 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[13px] font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--m3-primary-container)' : 'transparent',
                color: active ? 'var(--m3-on-primary-container)' : 'var(--m3-text-2)'
              }}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div
        className="mt-3 rounded-2xl px-3.5 py-2.5 text-[11px]"
        style={{
          backgroundColor: 'var(--m3-surface)',
          border: '1px solid var(--m3-border)'
        }}
      >
        <div className="flex items-center justify-between">
          <span style={{ color: 'var(--m3-text-3)' }}>mihomo</span>
          <span
            className="inline-flex items-center gap-1.5 font-medium"
            style={{ color: coreStatus.running ? '#10b981' : 'var(--m3-text-3)' }}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${coreStatus.running ? 'animate-pulse' : ''}`}
              style={{
                backgroundColor: coreStatus.running ? '#10b981' : 'var(--m3-text-3)'
              }}
            />
            {coreStatus.running ? '运行中' : '已停止'}
          </span>
        </div>
        {coreStatus.version && (
          <div className="mt-0.5 truncate font-mono text-[10px]" style={{ color: 'var(--m3-text-3)' }}>
            {coreStatus.version}
          </div>
        )}
      </div>
    </aside>
  )
}
