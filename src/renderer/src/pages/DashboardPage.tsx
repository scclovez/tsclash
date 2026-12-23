import React, { useMemo } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Globe,
  Network,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Wifi,
  Zap
} from 'lucide-react'
import { GOOGLE_AI_AUTO_GROUP_NAME, GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import type {
  AppSettings,
  CoreStatus,
  MemoryTick,
  NetworkIpInfo,
  ProfileItem,
  ProxiesPayload,
  ProxyMode,
  TrafficTick
} from '@shared/types'
import type { NavTab } from '../components/Sidebar'
import { ToggleSwitch } from '../components/ToggleSwitch'
import { formatBytes, formatSpeed } from '../utils/format'

interface DashboardPageProps {
  settings: AppSettings
  coreStatus: CoreStatus
  activeProfile: ProfileItem | null
  proxies: ProxiesPayload | null
  trafficHistory: TrafficTick[]
  uploadTotal: number
  downloadTotal: number
  memory: MemoryTick
  networkIp: NetworkIpInfo | null
  checkingIp: boolean
  busy: string | null
  onToggleSystemProxy: (enabled: boolean) => void
  onToggleTun: (enabled: boolean) => void
  onSetMode: (mode: ProxyMode) => void
  onSelectProxy: (groupName: string, proxyName: string) => Promise<void>
  onCheckNetworkIp: () => Promise<void>
  onStartCore: () => void
  onStopCore: () => void
  onReloadCore: () => void
  onNavigate: (tab: NavTab) => void
}

const MODE_OPTIONS: Array<{ id: ProxyMode; label: string }> = [
  { id: 'rule', label: '规则' },
  { id: 'global', label: '全局' },
  { id: 'direct', label: '直连' }
]

const SpeedAreaChart: React.FC<{ history: TrafficTick[] }> = ({ history }) => {
  const { downLine, downArea, upLine } = useMemo(() => {
    const pts = history.slice(-36)
    if (pts.length < 2) return { downLine: '', downArea: '', upLine: '' }
    const maxVal = Math.max(1024 * 64, ...pts.map((p) => Math.max(p.down, p.up)))
    const width = 420
    const height = 84
    const step = width / (pts.length - 1)
    const toCoords = (vals: number[]) =>
      vals.map((v, i) => ({
        x: i * step,
        y: height - (Math.min(v, maxVal) / maxVal) * (height - 12) - 4
      }))
    const dCoords = toCoords(pts.map((p) => p.down))
    const uCoords = toCoords(pts.map((p) => p.up))
    const dLine = dCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
    const uLine = uCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
    return {
      downLine: dLine,
      downArea: `${dLine} L${width},${height} L0,${height} Z`,
      upLine: uLine
    }
  }, [history])

  return (
    <svg viewBox="0 0 420 84" className="h-24 w-full overflow-visible">
      <defs>
        <linearGradient id="m3AreaDown" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--m3-primary)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="var(--m3-primary)" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {downArea && <path d={downArea} fill="url(#m3AreaDown)" />}
      {downLine && (
        <path
          d={downLine}
          fill="none"
          stroke="var(--m3-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {upLine && (
        <path
          d={upLine}
          fill="none"
          stroke="#10b981"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
      )}
    </svg>
  )
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  settings,
  coreStatus,
  activeProfile,
  proxies,
  trafficHistory,
  uploadTotal,
  downloadTotal,
  memory,
  networkIp,
  checkingIp,
  busy,
  onToggleSystemProxy,
  onToggleTun,
  onSetMode,
  onSelectProxy,
  onCheckNetworkIp,
  onStartCore,
  onStopCore,
  onReloadCore,
  onNavigate
}) => {
  const latest = trafficHistory[trafficHistory.length - 1] ?? { up: 0, down: 0, timestamp: 0 }
  const aiGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_GROUP_NAME)
  const autoGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_AUTO_GROUP_NAME)
  const resolvedAiNode =
    aiGroup?.now === GOOGLE_AI_AUTO_GROUP_NAME && autoGroup?.now
      ? autoGroup.now
      : aiGroup?.now

  return (
    <div className="space-y-4 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
            仪表盘
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            {activeProfile ? `当前配置：${activeProfile.name} (${activeProfile.nodeCount} 节点)` : '尚未选择订阅配置'}
          </p>
        </div>
        <button
          type="button"
          onClick={onReloadCore}
          disabled={busy !== null}
          className="m3-btn-outlined"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy === 'reload' ? 'animate-spin' : ''}`} />
          重载配置
        </button>
      </div>

      {!coreStatus.coreFound && (
        <div
          className="flex items-start gap-3 rounded-2xl border p-4 text-sm"
          style={{
            borderColor: 'rgba(245, 158, 11, 0.35)',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            color: 'var(--m3-text)'
          }}
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="flex-1">
            <div className="font-medium">未检测到 mihomo.exe 内核文件</div>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-2)' }}>
              运行 <code className="font-mono">pnpm core:setup</code> 或前往「工具」指定本地内核路径。
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('tools')} className="m3-btn-tonal text-xs">
            去设置
          </button>
        </div>
      )}

      {coreStatus.error && (
        <div
          className="rounded-2xl border px-4 py-3 text-xs"
          style={{
            borderColor: 'rgba(244, 63, 94, 0.35)',
            backgroundColor: 'rgba(244, 63, 94, 0.1)',
            color: 'var(--m3-text)'
          }}
        >
          内核提示：{coreStatus.error}
        </div>
      )}

      {/* Row 1: Speed Chart + Outbound Mode & Memory */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="m3-card p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
              网络速度
            </span>
            <div className="flex items-center gap-4 font-mono text-xs">
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--m3-primary)' }}>
                <ArrowDown className="h-3.5 w-3.5" />
                {formatSpeed(latest.down)}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-500">
                <ArrowUp className="h-3.5 w-3.5" />
                {formatSpeed(latest.up)}
              </span>
            </div>
          </div>
          <div className="mt-3">
            <SpeedAreaChart history={trafficHistory} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:col-span-5">
          {/* Outbound Mode */}
          <div className="m3-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                出站模式
              </span>
              <span className="text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
                端口 {settings.mixedPort}
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1 rounded-full p-1"
              style={{ backgroundColor: 'var(--m3-surface-2)' }}
            >
              {MODE_OPTIONS.map((opt) => {
                const active = settings.mode === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetMode(opt.id)}
                    className="rounded-full py-2 text-xs font-semibold transition"
                    style={{
                      backgroundColor: active ? 'var(--m3-primary)' : 'transparent',
                      color: active ? 'var(--m3-on-primary)' : 'var(--m3-text-2)'
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Traffic Totals + Memory */}
          <div className="m3-card grid grid-cols-3 gap-2 p-4">
            <div>
              <div className="text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
                总下载
              </div>
              <div className="mt-1 font-mono text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                {formatBytes(downloadTotal)}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
                总上传
              </div>
              <div className="mt-1 font-mono text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                {formatBytes(uploadTotal)}
              </div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
                <Cpu className="h-3 w-3" />
                内存
              </div>
              <div className="mt-1 font-mono text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                {formatBytes(memory.inuse)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Network Detection + System Proxy + TUN */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="m3-card flex flex-col justify-between p-4 md:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)'
                }}
              >
                <Globe className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                网络检测
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onCheckNetworkIp()}
              disabled={checkingIp}
              className="m3-btn-tonal px-3 py-1 text-xs"
            >
              <RefreshCw className={`h-3 w-3 ${checkingIp ? 'animate-spin' : ''}`} />
              检测
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="font-mono text-base font-semibold" style={{ color: 'var(--m3-text)' }}>
                {networkIp ? networkIp.ip : '点击检测出口 IP'}
              </div>
              <div className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
                {networkIp
                  ? `${networkIp.countryCode} · ${networkIp.country} · ${networkIp.isp}`
                  : '支持直连或通过当前代理端口探测'}
              </div>
            </div>
            {networkIp && (
              <span className="rounded-full px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-500" style={{ backgroundColor: 'var(--m3-surface-2)' }}>
                {networkIp.latencyMs} ms
              </span>
            )}
          </div>
        </div>

        <div className="m3-card-interactive flex flex-col justify-between p-4 md:col-span-3">
          <div className="flex items-center justify-between">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: settings.systemProxyEnabled ? 'var(--m3-primary-container)' : 'var(--m3-surface-2)',
                color: settings.systemProxyEnabled ? 'var(--m3-on-primary-container)' : 'var(--m3-text-2)'
              }}
            >
              <Wifi className="h-4 w-4" />
            </div>
            <ToggleSwitch
              checked={settings.systemProxyEnabled}
              disabled={busy !== null}
              onChange={onToggleSystemProxy}
              size="sm"
            />
          </div>
          <div className="mt-3">
            <div className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
              系统代理
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
              {settings.systemProxyEnabled ? `127.0.0.1:${settings.mixedPort}` : '已关闭'}
            </div>
          </div>
        </div>

        <div className="m3-card-interactive flex flex-col justify-between p-4 md:col-span-3">
          <div className="flex items-center justify-between">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: coreStatus.tunActive ? 'var(--m3-primary-container)' : 'var(--m3-surface-2)',
                color: coreStatus.tunActive ? 'var(--m3-on-primary-container)' : 'var(--m3-text-2)'
              }}
            >
              <Network className="h-4 w-4" />
            </div>
            <ToggleSwitch
              checked={settings.tunEnabled}
              disabled={busy !== null}
              onChange={onToggleTun}
              size="sm"
            />
          </div>
          <div className="mt-3">
            <div className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
              虚拟网卡 (TUN)
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: 'var(--m3-text-3)' }}>
              {coreStatus.tunActive ? '全流量接管中' : '已关闭'}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Google AI Dedicated Outlet */}
      <div className="m3-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--m3-primary-container)',
                color: 'var(--m3-on-primary-container)'
              }}
            >
              <Sparkles className="h-3 w-3" />
              Google AI 专属通道
            </span>
            {aiGroup?.now === GOOGLE_AI_AUTO_GROUP_NAME && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-amber-500"
                style={{ backgroundColor: 'var(--m3-surface-2)' }}
              >
                <Zap className="h-2.5 w-2.5" />
                自动优选
              </span>
            )}
          </div>
          <div className="mt-2 truncate text-base font-semibold" style={{ color: 'var(--m3-text)' }}>
            {resolvedAiNode || (coreStatus.running ? '未配置节点' : '启动内核后自动优选')}
          </div>
          <div className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            自动过滤 HK/MO/CN/RU 及假节点 · 阻断 QUIC UDP 443 · 防 IPv6 泄漏
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {coreStatus.running && aiGroup && aiGroup.all.length > 0 && (
            <select
              value={aiGroup.now}
              onChange={(e) => void onSelectProxy(aiGroup.name, e.target.value)}
              className="m3-input max-w-[220px] px-3 py-2 text-xs"
            >
              {aiGroup.all.map((node) => (
                <option key={node} value={node}>
                  {node}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => onNavigate('diagnostics')}
            className="m3-btn-filled"
          >
            <ShieldCheck className="h-4 w-4" />
            AI 一键体检
          </button>
        </div>
      </div>

      {/* FlClash Iconic Floating Action Button */}
      <button
        type="button"
        disabled={busy !== null}
        onClick={coreStatus.running ? onStopCore : onStartCore}
        className={`m3-fab ${coreStatus.running ? 'm3-fab-active' : ''}`}
        title={coreStatus.running ? '停止代理内核' : '启动代理内核'}
      >
        {coreStatus.running ? (
          <Square className="h-5 w-5 fill-current" />
        ) : (
          <Play className="h-5 w-5 fill-current translate-x-0.5" />
        )}
      </button>
    </div>
  )
}
