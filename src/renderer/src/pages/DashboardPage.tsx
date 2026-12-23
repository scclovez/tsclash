import React, { useMemo } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Network,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Wifi
} from 'lucide-react'
import { GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  AppSettings,
  CoreStatus,
  ProxiesPayload,
  ProxyMode,
  TrafficTick
} from '@shared/types'
import { ToggleSwitch } from '../components/ToggleSwitch'
import type { NavTab } from '../components/Sidebar'
import { formatSpeed } from '../utils/format'

interface DashboardPageProps {
  settings: AppSettings
  coreStatus: CoreStatus
  proxies: ProxiesPayload | null
  trafficHistory: TrafficTick[]
  connectionCount: number
  busy: string | null
  onToggleSystemProxy: (enabled: boolean) => void
  onToggleTun: (enabled: boolean) => void
  onSetMode: (mode: ProxyMode) => void
  onStartCore: () => void
  onStopCore: () => void
  onReloadCore: () => void
  onNavigate: (tab: NavTab) => void
}

const MODE_OPTIONS: Array<{ id: ProxyMode; label: string; desc: string }> = [
  { id: 'rule', label: '规则', desc: '按分流规则代理' },
  { id: 'global', label: '全局', desc: '全部流量走代理' },
  { id: 'direct', label: '直连', desc: '不经过代理节点' }
]

const SpeedSparkline: React.FC<{ history: TrafficTick[] }> = ({ history }) => {
  const { downPath, upPath } = useMemo(() => {
    const pts = history.slice(-40)
    if (pts.length < 2) {
      return { downPath: '', upPath: '' }
    }
    const maxVal = Math.max(
      1024 * 64,
      ...pts.map((p) => Math.max(p.down, p.up))
    )
    const width = 400
    const height = 84
    const step = width / (pts.length - 1)
    const toPath = (values: number[]) =>
      values
        .map((v, i) => {
          const x = i * step
          const y = height - (Math.min(v, maxVal) / maxVal) * (height - 8) - 4
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
        })
        .join(' ')
    return {
      downPath: toPath(pts.map((p) => p.down)),
      upPath: toPath(pts.map((p) => p.up))
    }
  }, [history])

  return (
    <svg viewBox="0 0 400 84" className="h-24 w-full overflow-visible">
      <line x1="0" y1="21" x2="400" y2="21" stroke="#1e293b" strokeDasharray="4 4" />
      <line x1="0" y1="42" x2="400" y2="42" stroke="#1e293b" strokeDasharray="4 4" />
      <line x1="0" y1="63" x2="400" y2="63" stroke="#1e293b" strokeDasharray="4 4" />
      {downPath && (
        <path d={downPath} fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
      )}
      {upPath && (
        <path d={upPath} fill="none" stroke="#818cf8" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  )
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  settings,
  coreStatus,
  proxies,
  trafficHistory,
  connectionCount,
  busy,
  onToggleSystemProxy,
  onToggleTun,
  onSetMode,
  onStartCore,
  onStopCore,
  onReloadCore,
  onNavigate
}) => {
  const latest = trafficHistory[trafficHistory.length - 1] ?? { up: 0, down: 0, timestamp: 0 }
  const aiGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_GROUP_NAME)
  const h = settings.hardening

  const hardeningItems = [
    { label: 'Google AI 独立策略组', active: h.enableGoogleAiGroup },
    { label: '阻断 QUIC (UDP 443)', active: h.blockQuic },
    { label: 'IPv6 防直连泄漏', active: h.blockIpv6Leak },
    { label: 'DNS Fake-IP 接管', active: h.takeoverDns },
    { label: 'Sniffer 域名嗅探', active: h.enableSniffer },
    { label: '过滤受限地区节点', active: h.excludeRestrictedAiRegions }
  ]

  const allHardeningOn = hardeningItems.every((i) => i.active)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">仪表盘</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            统一接管系统代理、TUN 网卡与 Google AI 防泄漏策略
          </p>
        </div>
        <div className="flex items-center gap-2">
          {coreStatus.running ? (
            <>
              <button
                type="button"
                onClick={onReloadCore}
                disabled={busy !== null}
                className="btn-secondary"
              >
                <RefreshCw className={`h-4 w-4 ${busy === 'reload' ? 'animate-spin' : ''}`} />
                重载配置
              </button>
              <button
                type="button"
                onClick={onStopCore}
                disabled={busy !== null}
                className="btn-secondary text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/10"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                停止内核
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStartCore}
              disabled={busy !== null}
              className="btn-emerald"
            >
              <Play className="h-4 w-4 fill-current" />
              启动内核
            </button>
          )}
        </div>
      </div>

      {!coreStatus.coreFound && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="flex-1">
            <div className="font-medium">未检测到 mihomo.exe 内核文件</div>
            <p className="mt-1 text-xs text-amber-200/80">
              请在终端运行 <code className="rounded bg-black/30 px-1.5 py-0.5">pnpm core:setup</code>{' '}
              自动下载内核，或前往「设置」手动指定本机已有的 <code className="rounded bg-black/30 px-1.5 py-0.5">mihomo.exe</code>。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="btn-secondary shrink-0 border-amber-400/30 text-xs text-amber-100"
          >
            去设置
          </button>
        </div>
      )}

      {coreStatus.error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          内核提示：{coreStatus.error}
        </div>
      )}

      {/* Main controls */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
                <Wifi className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-100">系统代理</div>
                <div className="text-xs text-slate-500">127.0.0.1:{settings.mixedPort}</div>
              </div>
            </div>
            <ToggleSwitch
              checked={settings.systemProxyEnabled}
              disabled={busy !== null}
              onChange={onToggleSystemProxy}
            />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            自动写入 Windows 代理并立即刷新 WinINet，退出软件时自动还原。
          </p>
        </div>

        <div className="card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-indigo-500/15 p-2 text-indigo-400">
                <Network className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-100">TUN 虚拟网卡</div>
                <div className="text-xs text-slate-500">
                  {coreStatus.tunActive ? '已接管全部流量' : '终端 / IDE 全流量必备'}
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={settings.tunEnabled}
              disabled={busy !== null}
              onChange={onToggleTun}
            />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            启用 <code className="text-slate-300">mixed + strict-route</code> 彻底堵住 UDP/IPv6/桌面端绕过。
          </p>
        </div>

        <div className="card flex flex-col justify-between p-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-sky-500/15 p-2 text-sky-400">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-slate-100">代理模式</div>
              <div className="text-xs text-slate-500">
                {coreStatus.version || 'mihomo 内核未启动'}
              </div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-lg bg-surface-950 p-1">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetMode(opt.id)}
                className={`rounded-md py-1.5 text-xs font-medium transition ${
                  settings.mode === opt.id
                    ? 'bg-indigo-500 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title={opt.desc}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Google AI Highlight + Traffic Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="card flex flex-col justify-between p-5 lg:col-span-2">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/25">
                <Sparkles className="h-3.5 w-3.5" />
                Google AI 专属通道
              </span>
              {allHardeningOn ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <Shield className="h-5 w-5 text-amber-400" />
              )}
            </div>
            <div className="mt-4 text-xs text-slate-500">当前 AI 出口节点</div>
            <div className="mt-1 truncate text-lg font-semibold text-slate-100">
              {aiGroup?.now || (coreStatus.running ? '未配置节点' : '内核未启动')}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              策略组：<code className="text-slate-300">{GOOGLE_AI_GROUP_NAME}</code>
              {aiGroup ? ` · ${aiGroup.all.length} 个候选节点` : ''}
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate('diagnostics')}
              className="btn-emerald flex-1 text-xs"
            >
              <ShieldCheck className="h-4 w-4" />
              一键体检
            </button>
            <button
              type="button"
              onClick={() => onNavigate('proxies')}
              className="btn-secondary flex-1 text-xs"
            >
              切换节点
            </button>
          </div>
        </div>

        <div className="card p-5 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium text-slate-200">实时流量速率</div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ArrowDown className="h-3.5 w-3.5" />
                {formatSpeed(latest.down)}
              </span>
              <span className="inline-flex items-center gap-1 text-indigo-400">
                <ArrowUp className="h-3.5 w-3.5" />
                {formatSpeed(latest.up)}
              </span>
              <span className="text-slate-500">活跃连接 {connectionCount}</span>
            </div>
          </div>
          <div className="mt-3">
            <SpeedSparkline history={trafficHistory} />
          </div>
        </div>
      </div>

      {/* Hardening Overview */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-slate-100">Google AI 防泄漏保护总览</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              针对电脑端「IP 检测成功但 Google AI 失效」的 6 项核心治理策略
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            调整策略 →
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {hardeningItems.map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                item.active
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                  : 'border-surface-700 bg-surface-900 text-slate-500'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${item.active ? 'bg-emerald-400' : 'bg-slate-600'}`}
              />
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
