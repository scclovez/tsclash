import React, { useEffect, useState } from 'react'
import { FolderOpen, Save, Shield, ShieldCheck, Trash2 } from 'lucide-react'
import type {
  AppSettings,
  CoreStatus,
  ElevationStatus,
  HardeningConfig,
  LogLevel
} from '@shared/types'
import { ToggleSwitch } from '../components/ToggleSwitch'

interface SettingsPageProps {
  settings: AppSettings
  coreStatus: CoreStatus
  elevationStatus: ElevationStatus
  lanIps: string[]
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>
  onPickCoreExecutable: () => Promise<void>
  onInstallElevationTask: () => Promise<void>
  onUninstallElevationTask: () => Promise<void>
}

const HARDENING_FIELDS: Array<{
  key: keyof HardeningConfig
  title: string
  desc: string
}> = [
  {
    key: 'enableGoogleAiGroup',
    title: '置顶 Google AI 专属策略组',
    desc: '自动注入「🤖 Google AI」策略组并接管 Gemini / AI Studio / NotebookLM / API 域名'
  },
  {
    key: 'routeAllGoogleToAiGroup',
    title: '全量 Google 核心域名统一走 AI 组',
    desc: '将 google.com / accounts.google.com / googleapis.com 统一归口，避免账号与地区校验分裂'
  },
  {
    key: 'excludeRestrictedAiRegions',
    title: '自动过滤受限地区节点',
    desc: '在 Google AI 策略组中默认隐藏香港 / 澳门 / 中国内地 / 俄罗斯及信息提示节点'
  },
  {
    key: 'blockQuic',
    title: '阻断 QUIC (UDP 443)',
    desc: '强制 Chrome / Edge 回退到稳定的 TCP HTTP/2 代理隧道，避免 UDP 绕过或握手异常'
  },
  {
    key: 'takeoverDns',
    title: 'DNS + Fake-IP + respect-rules 接管',
    desc: '防污染分流解析；未检测到 geosite.dat 时会自动降级为内置中国域名列表防止内核崩溃'
  },
  {
    key: 'enableSniffer',
    title: 'TLS / HTTP / QUIC 域名嗅探 (Sniffer)',
    desc: '对纯 IP 请求还原真实域名并匹配分流规则，解决终端与桌面端分流失效'
  },
  {
    key: 'blockIpv6Leak',
    title: '关闭内核 IPv6 防泄漏',
    desc: '防止本地 ISP 公网 IPv6 直连 Google 导致地区被误判（关闭后需自行确保 IPv6 代理可用）'
  }
]

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  coreStatus,
  elevationStatus,
  lanIps,
  onUpdateSettings,
  onPickCoreExecutable,
  onInstallElevationTask,
  onUninstallElevationTask
}) => {
  const [mixedPort, setMixedPort] = useState(String(settings.mixedPort))
  const [controllerPort, setControllerPort] = useState(String(settings.controllerPort))
  const [probePort, setProbePort] = useState(String(settings.probePort))
  const [logLevel, setLogLevel] = useState<LogLevel>(settings.logLevel)
  const [savingPorts, setSavingPorts] = useState(false)
  const [taskBusy, setTaskBusy] = useState(false)

  useEffect(() => {
    setMixedPort(String(settings.mixedPort))
    setControllerPort(String(settings.controllerPort))
    setProbePort(String(settings.probePort))
    setLogLevel(settings.logLevel)
  }, [settings.mixedPort, settings.controllerPort, settings.probePort, settings.logLevel])

  const toggleHardening = (key: keyof HardeningConfig, value: boolean) => {
    void onUpdateSettings({
      hardening: {
        ...settings.hardening,
        [key]: value
      }
    })
  }

  const handleSavePorts = async () => {
    const mp = Number(mixedPort)
    const cp = Number(controllerPort)
    const pp = Number(probePort)
    if (
      !Number.isInteger(mp) ||
      !Number.isInteger(cp) ||
      !Number.isInteger(pp) ||
      mp < 1024 ||
      cp < 1024 ||
      pp < 1024 ||
      mp > 65535 ||
      cp > 65535 ||
      pp > 65535
    ) {
      return
    }
    setSavingPorts(true)
    try {
      await onUpdateSettings({
        mixedPort: mp,
        controllerPort: cp,
        probePort: pp,
        logLevel
      })
    } finally {
      setSavingPorts(false)
    }
  }

  const handleInstallTask = async () => {
    setTaskBusy(true)
    try {
      await onInstallElevationTask()
    } finally {
      setTaskBusy(false)
    }
  }

  const handleUninstallTask = async () => {
    setTaskBusy(true)
    try {
      await onUninstallElevationTask()
    } finally {
      setTaskBusy(false)
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">设置</h1>
        <p className="mt-0.5 text-sm text-slate-400">
          配置 Google AI 防泄漏策略、端口与局域网共享、内核路径及 TUN 免弹窗提权
        </p>
      </div>

      {/* Hardening toggles */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">Google AI 强接管与防泄漏配置</h2>
        </div>
        <div className="divide-y divide-surface-800">
          {HARDENING_FIELDS.map((field) => (
            <div key={field.key} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <div className="text-sm font-medium text-slate-200">{field.title}</div>
                <p className="mt-0.5 text-xs text-slate-400">{field.desc}</p>
              </div>
              <ToggleSwitch
                checked={settings.hardening[field.key]}
                onChange={(val) => toggleHardening(field.key, val)}
                size="sm"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Network & LAN */}
      <section className="card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-100">网络端口与局域网共享</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs text-slate-400">混合代理端口 (HTTP/SOCKS5)</span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={mixedPort}
              onChange={(e) => setMixedPort(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 font-mono text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-400">控制接口端口</span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={controllerPort}
              onChange={(e) => setControllerPort(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 font-mono text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-400">AI 隔离探测端口</span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={probePort}
              onChange={(e) => setProbePort(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 font-mono text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-400">内核日志级别</span>
            <select
              value={logLevel}
              onChange={(e) => setLogLevel(e.target.value as LogLevel)}
              className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="error">error</option>
              <option value="debug">debug</option>
              <option value="silent">silent</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-surface-800 pt-4">
          <div className="flex items-center gap-3">
            <ToggleSwitch
              checked={settings.allowLan}
              onChange={(val) => void onUpdateSettings({ allowLan: val })}
              size="sm"
            />
            <div>
              <div className="text-sm font-medium text-slate-200">允许局域网连接</div>
              <div className="text-xs text-slate-400">
                {settings.allowLan
                  ? `手机或其他设备可连接：${lanIps.length > 0 ? lanIps.map((ip) => `${ip}:${settings.mixedPort}`).join(' / ') : `本机IP:${settings.mixedPort}`}`
                  : '仅监听 127.0.0.1 本机访问'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSavePorts()}
            disabled={savingPorts}
            className="btn-primary px-4 py-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {savingPorts ? '保存中...' : '保存端口设置'}
          </button>
        </div>
      </section>

      {/* General Behavior */}
      <section className="card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-100">常规行为</h2>
        <div className="divide-y divide-surface-800">
          <div className="flex items-center justify-between gap-4 pb-3">
            <div>
              <div className="text-sm font-medium text-slate-200">开机自动启动</div>
              <p className="text-xs text-slate-400">登录 Windows 后自动启动 tsclash</p>
            </div>
            <ToggleSwitch
              checked={settings.autoStart}
              onChange={(val) => void onUpdateSettings({ autoStart: val })}
              size="sm"
            />
          </div>
          <div className="flex items-center justify-between gap-4 pt-3">
            <div>
              <div className="text-sm font-medium text-slate-200">关闭窗口时最小化到托盘</div>
              <p className="text-xs text-slate-400">在后台持续守护系统代理与 TUN 连接</p>
            </div>
            <ToggleSwitch
              checked={settings.closeToTray}
              onChange={(val) => void onUpdateSettings({ closeToTray: val })}
              size="sm"
            />
          </div>
        </div>
      </section>

      {/* Core & Elevation */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-slate-100">mihomo 内核与 Windows TUN 提权</h2>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">当前内核路径</span>
              <span className={coreStatus.coreFound ? 'text-emerald-400' : 'text-amber-400'}>
                {coreStatus.coreFound ? '已找到' : '未找到'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-xs text-slate-300 select-text">
                {coreStatus.corePath}
              </code>
              <button
                type="button"
                onClick={() => void onPickCoreExecutable()}
                className="btn-secondary shrink-0 px-3 py-2 text-xs"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                指定本地内核
              </button>
              {settings.customCorePath && (
                <button
                  type="button"
                  onClick={() => void onUpdateSettings({ customCorePath: '' })}
                  className="btn-secondary shrink-0 px-2.5 py-2 text-xs text-rose-300"
                  title="恢复默认路径"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-surface-800 pt-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                <span>Windows TUN 免弹窗计划任务</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    elevationStatus.taskInstalled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-surface-800 text-slate-400'
                  }`}
                >
                  {elevationStatus.supported
                    ? elevationStatus.taskInstalled
                      ? '已安装'
                      : '未安装'
                    : '仅 Windows 支持'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                一次性授权 UAC 注册 <code className="text-slate-300">TsClashMihomoElevated</code>，之后切换 TUN 模式无需重复弹窗确认。
              </p>
            </div>

            {elevationStatus.supported && (
              <div className="flex items-center gap-2">
                {elevationStatus.taskInstalled ? (
                  <button
                    type="button"
                    disabled={taskBusy}
                    onClick={() => void handleUninstallTask()}
                    className="btn-secondary px-3 py-1.5 text-xs text-rose-300"
                  >
                    卸载提权任务
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={taskBusy || !coreStatus.coreFound}
                    onClick={() => void handleInstallTask()}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    {taskBusy ? '处理中...' : '安装免弹窗提权任务'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
