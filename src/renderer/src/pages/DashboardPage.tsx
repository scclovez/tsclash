import React, { useMemo } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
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
  ProxiesPayload,
  ProxyMode,
  TrafficTick
} from '@shared/types'
import type { NavTab } from '../components/Sidebar'
import { ToggleSwitch } from '../components/ToggleSwitch'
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
  onSelectProxy: (groupName: string, proxyName: string) => Promise<void>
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
  const { downLine, downArea, upLine, upArea } = useMemo(() => {
    const pts = history.slice(-40)
    if (pts.length < 2) {
      return { downLine: '', downArea: '', upLine: '', upArea: '' }
    }
    const maxVal = Math.max(1024 * 64, ...pts.map((p) => Math.max(p.down, p.up)))
    const width = 460
    const height = 104
    const step = width / (pts.length - 1)
    const build = (values: number[]) => {
      const coords = values.map((v, i) => {
        const x = i * step
        const y = height - (Math.min(v, maxVal) / maxVal) * (height - 14) - 6
        return { x, y }
      })
      const line = coords
        .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
        .join(' ')
      const area = `${line} L${width},${height} L0,${height} Z`
      return { line, area }
    }
    const down = build(pts.map((p) => p.down))
    const up = build(pts.map((p) => p.up))
    return {
      downLine: down.line,
      downArea: down.area,
      upLine: up.line,
      upArea: up.area
    }
  }, [history])

  return (
    <svg viewBox="0 0 460 104" className="h-28 w-full overflow-visible">
      <defs>
        <linearGradient id="downFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0.0" />
        </linearGradient>
        <linearGradient id="upFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {[26, 52, 78].map((y) => (
        <line
          key={y}
          x1="0"
          y1={y}
          x2="460"
          y2={y}
          stroke="rgba(148,163,184,0.08)"
          strokeDasharray="4 4"
        />
      ))}
      {downArea && <path d={downArea} fill="url(#downFill)" />}
      {upArea && <path d={upArea} fill="url(#upFill)" />}
      {downLine && (
        <path
          d={downLine}
          fill="none"
          stroke="#34d399"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {upLine && (
        <path
          d={upLine}
          fill="none"
          stroke="#818cf8"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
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
  onSelectProxy,
  onStartCore,
  onStopCore,
  onReloadCore,
  onNavigate
}) => {
  const latest = trafficHistory[trafficHistory.length - 1] ?? { up: 0, down: 0, timestamp: 0 }
  const aiGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_GROUP_NAME)
  const autoGroup = proxies?.groups.find((g) => g.name === GOOGLE_AI_AUTO_GROUP_NAME)
  const globalGroup = proxies?.groups.find((g) => g.name === 'GLOBAL')
  const h = settings.hardening

  const hardeningItems = [
    { label: 'AI 独立策略组', active: h.enableGoogleAiGroup },
    { label: 'AI 自动优选测速', active: h.enableGoogleAiGroup },
    { label: '阻断 QUIC (UDP 443)', active: h.blockQuic },
    { label: 'IPv6 防泄漏', active: h.blockIpv6Leak },
    { label: 'Fake-IP 防死锁 DNS', active: h.takeoverDns },
    { label: '过滤假/受限节点', active: h.excludeRestrictedAiRegions }
  ]

  const isProtected =
    coreStatus.running && (settings.systemProxyEnabled || coreStatus.tunActive)

  const resolvedAiNode =
    aiGroup?.now === GOOGLE_AI_AUTO_GROUP_NAME && autoGroup?.now
      ? autoGroup.now
      : aiGroup?.now

  return (
    <div className="space-y-5 pb-4">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.025] to-indigo-500/[0.09] p-6 backdrop-blur-xl">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ${
                isProtected
                  ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/35 shadow-[0_0_24px_rgba(52,211,153,0.22)]'
                  : coreStatus.running
                    ? 'bg-indigo-400/15 text-indigo-300 ring-indigo-400/30'
                    : 'bg-white/[0.05] text-slate-400 ring-white/[0.1]'
              }`}
            >
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-white">
                  {isProtected
                    ? '代理保护运行中'
                    : coreStatus.running
                      ? '内核已就绪 · 待开启接管'
                      : '内核已停止'}
                </h1>
                {coreStatus.version && (
                  <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-400">
                    {coreStatus.version}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {settings.mode === 'global'
                  ? `当前为全局模式（GLOBAL 出口：${globalGroup?.now || '未选择'}）· 推荐切回「规则」模式启用 Google AI 智能分流`
                  : `混合端口 127.0.0.1:${settings.mixedPort} · 智能分流与防泄漏策略已托管`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-white/[0.08] bg-black/30 p-1">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetMode(opt.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    settings.mode === opt.id
                      ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {coreStatus.running ? (
              <>
                <button
                  type="button"
                  onClick={onReloadCore}
                  disabled={busy !== null}
                  className="btn-secondary px-3 py-1.5 text-xs"
                  title="重新合成并重载配置"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy === 'reload' ? 'animate-spin' : ''}`} />
                  重载
                </button>
                <button
                  type="button"
                  onClick={onStopCore}
                  disabled={busy !== null}
                  className="btn-secondary border-rose-500/25 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/15"
                >
                  <Square className="h-3 w-3 fill-current" />
                  停止
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartCore}
                disabled={busy !== null}
                className="btn-emerald px-4 py-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                启动内核
              </button>
            )}
          </div>
        </div>
      </section>

      {!coreStatus.coreFound && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div className="flex-1">
            <div className="font-medium">未检测到 mihomo.exe 内核文件</div>
            <p className="mt-0.5 text-xs text-amber-200/80">
              请运行 <code className="rounded bg-black/30 px-1.5 py-0.5">pnpm core:setup</code> 或前往设置指定本地内核路径。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="btn-secondary shrink-0 border-amber-400/30 px-3 py-1.5 text-xs text-amber-100"
          >
            去设置
          </button>
        </div>
      )}

      {coreStatus.error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          内核提示：{coreStatus.error}
        </div>
      )}

      {/* Bento Row: Toggles + Google AI Channel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
          <div className="card-interactive flex flex-col justify-between p-4">
            <div className="flex items-start justify-between">
              <div className="rounded-xl bg-emerald-400/15 p-2.5 text-emerald-300">
                <Wifi className="h-4 w-4" />
              </div>
              <ToggleSwitch
                checked={settings.systemProxyEnabled}
                disabled={busy !== null}
                onChange={onToggleSystemProxy}
                size="sm"
              />
            </div>
            <div className="mt-4">
              <div className="text-sm font-semibold text-white">系统代理</div>
              <p className="mt-0.5 text-xs text-slate-400">
                {settings.systemProxyEnabled ? `已接管 127.0.0.1:${settings.mixedPort}` : '浏览器流量自动走代理'}
              </p>
            </div>
          </div>

          <div className="card-interactive flex flex-col justify-between p-4">
            <div className="flex items-start justify-between">
              <div className="rounded-xl bg-indigo-400/15 p-2.5 text-indigo-300">
                <Network className="h-4 w-4" />
              </div>
              <ToggleSwitch
                checked={settings.tunEnabled}
                disabled={busy !== null}
                onChange={onToggleTun}
                size="sm"
              />
            </div>
            <div className="mt-4">
              <div className="text-sm font-semibold text-white">TUN 虚拟网卡</div>
              <p className="mt-0.5 text-xs text-slate-400">
                {coreStatus.tunActive ? '全流量与 DNS 已劫持' : '终端 / IDE 必备接管'}
              </p>
            </div>
          </div>
        </div>

        {/* Google AI Smart Outlet */}
        <div className="card flex flex-col justify-between p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-400/25">
                <Sparkles className="h-3 w-3" />
                Google AI 专属出口
              </span>
              {aiGroup?.now === GOOGLE_AI_AUTO_GROUP_NAME && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                  <Zap className="h-2.5 w-2.5" />
                  自动优选
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('diagnostics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 transition hover:text-emerald-200"
            >
              一键体检
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-500">当前实际节点</div>
              <div className="mt-0.5 truncate text-base font-semibold text-white">
                {resolvedAiNode || (coreStatus.running ? '未配置节点' : '内核未启动')}
              </div>
            </div>

            {coreStatus.running && aiGroup && aiGroup.all.length > 0 && (
              <select
                value={aiGroup.now}
                onChange={(e) => void onSelectProxy(aiGroup.name, e.target.value)}
                className="max-w-[230px] rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none"
                title="快速切换 Google AI 出口节点"
              >
                {aiGroup.all.map((node) => (
                  <option key={node} value={node} className="bg-slate-900 text-slate-100">
                    {node}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Live Traffic + Hardening Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="card p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">实时速率</h2>
              <p className="text-[11px] text-slate-500">活跃连接 {connectionCount}</p>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-400/10 px-2.5 py-1 text-emerald-300">
                <ArrowDown className="h-3.5 w-3.5" />
                {formatSpeed(latest.down)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-400/10 px-2.5 py-1 text-indigo-300">
                <ArrowUp className="h-3.5 w-3.5" />
                {formatSpeed(latest.up)}
              </span>
            </div>
          </div>
          <div className="mt-4">
            <SpeedAreaChart history={trafficHistory} />
          </div>
        </div>

        <div className="card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">防泄漏保护盾</h2>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
              >
                配置 →
              </button>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              {hardeningItems.map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                    item.active
                      ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200'
                      : 'border-white/[0.06] bg-white/[0.02] text-slate-500'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.active ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('proxies')}
            className="btn-secondary mt-4 w-full text-xs"
          >
            管理全部节点与 AI 解锁检测
          </button>
        </div>
      </div>
    </div>
  )
}
