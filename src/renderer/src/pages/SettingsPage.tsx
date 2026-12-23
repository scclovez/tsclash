import React, { useEffect, useState } from 'react'
import {
  Database,
  FolderOpen,
  Palette,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Wrench
} from 'lucide-react'
import { WINDOWS_PROXY_BYPASS } from '@shared/defaults'
import type {
  AccentColor,
  AppSettings,
  CoreStatus,
  ElevationStatus,
  HardeningConfig,
  LogLevel,
  ThemeMode
} from '@shared/types'
import { ToggleSwitch } from '../components/ToggleSwitch'
import { ACCENT_OPTIONS } from '../theme'

interface SettingsPageProps {
  settings: AppSettings
  coreStatus: CoreStatus
  elevationStatus: ElevationStatus
  lanIps: string[]
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>
  onPickCoreExecutable: () => Promise<void>
  onInstallElevationTask: () => Promise<void>
  onUninstallElevationTask: () => Promise<void>
  onFlushFakeIp: () => Promise<void>
  onUpdateGeo: () => Promise<void>
  onOpenDataDir: () => Promise<void>
}

const HARDENING_FIELDS: Array<{
  key: keyof HardeningConfig
  title: string
  desc: string
}> = [
  {
    key: 'enableGoogleAiGroup',
    title: '置顶 Google AI 专属策略组 + 自动优选',
    desc: '自动注入「🤖 Google AI」与「⚡ AI 自动优选」并接管 Gemini / AI Studio / API 域名'
  },
  {
    key: 'routeAllGoogleToAiGroup',
    title: '全量 Google 核心域名统一走 AI 组',
    desc: '将 google.com / accounts.google.com / googleapis.com 统一归口，保证地区校验一致'
  },
  {
    key: 'excludeRestrictedAiRegions',
    title: '自动过滤受限地区与假节点',
    desc: '排除香港 / 澳门 / 中国内地 / 俄罗斯及机场信息/提示/本地假节点'
  },
  {
    key: 'blockQuic',
    title: '阻断 QUIC (UDP 443)',
    desc: '强制浏览器回退至稳定 TCP HTTP/2 代理隧道，避免 UDP 绕过或握手异常'
  },
  {
    key: 'takeoverDns',
    title: 'DNS + Fake-IP 防死锁接管',
    desc: '本地使用国内 DoH 解析直连域名，代理域名由远端解析，避免循环死锁'
  },
  {
    key: 'enableSniffer',
    title: 'TLS / HTTP / QUIC 域名嗅探 (Sniffer)',
    desc: '对纯 IP 连接还原真实域名匹配分流规则，解决终端与桌面端分流失效'
  },
  {
    key: 'blockIpv6Leak',
    title: '关闭内核 IPv6 防泄漏',
    desc: '防止本地 ISP 公网 IPv6 直连 Google 导致地区被误判'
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
  onUninstallElevationTask,
  onFlushFakeIp,
  onUpdateGeo,
  onOpenDataDir
}) => {
  const [mixedPort, setMixedPort] = useState(String(settings.mixedPort))
  const [controllerPort, setControllerPort] = useState(String(settings.controllerPort))
  const [probePort, setProbePort] = useState(String(settings.probePort))
  const [logLevel, setLogLevel] = useState<LogLevel>(settings.logLevel)
  const [bypassText, setBypassText] = useState(settings.systemProxyBypass)
  const [customRulesText, setCustomRulesText] = useState((settings.customRules ?? []).join('\n'))
  const [savingNetwork, setSavingNetwork] = useState(false)
  const [savingRules, setSavingRules] = useState(false)
  const [toolBusy, setToolBusy] = useState<string | null>(null)

  useEffect(() => {
    setMixedPort(String(settings.mixedPort))
    setControllerPort(String(settings.controllerPort))
    setProbePort(String(settings.probePort))
    setLogLevel(settings.logLevel)
    setBypassText(settings.systemProxyBypass)
    setCustomRulesText((settings.customRules ?? []).join('\n'))
  }, [
    settings.mixedPort,
    settings.controllerPort,
    settings.probePort,
    settings.logLevel,
    settings.systemProxyBypass,
    settings.customRules
  ])

  const handleSaveNetwork = async () => {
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
    setSavingNetwork(true)
    try {
      await onUpdateSettings({
        mixedPort: mp,
        controllerPort: cp,
        probePort: pp,
        logLevel,
        systemProxyBypass: bypassText.trim() || WINDOWS_PROXY_BYPASS
      })
    } finally {
      setSavingNetwork(false)
    }
  }

  const handleSaveCustomRules = async () => {
    setSavingRules(true)
    try {
      const lines = customRulesText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
      await onUpdateSettings({ customRules: lines })
    } finally {
      setSavingRules(false)
    }
  }

  const runTool = async (key: string, fn: () => Promise<void>) => {
    setToolBusy(key)
    try {
      await fn()
    } finally {
      setToolBusy(null)
    }
  }

  return (
    <div className="space-y-4 pb-8">
      <div>
        <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
          工具与设置
        </h1>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
          Material You 主题、Google AI 防泄漏、自定义规则覆写与 FlClash 常用工具
        </p>
      </div>

      {/* Appearance */}
      <section className="m3-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4" style={{ color: 'var(--m3-primary)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
            外观与主题
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium" style={{ color: 'var(--m3-text)' }}>
              主题模式
            </div>
            <div className="text-xs" style={{ color: 'var(--m3-text-3)' }}>
              支持浅色、深色或跟随系统自动切换
            </div>
          </div>
          <div
            className="inline-flex rounded-full p-1"
            style={{ backgroundColor: 'var(--m3-surface-2)' }}
          >
            {(
              [
                { id: 'system', label: '跟随系统' },
                { id: 'light', label: '浅色' },
                { id: 'dark', label: '深色' }
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void onUpdateSettings({ themeMode: opt.id })}
                className="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
                style={{
                  backgroundColor: settings.themeMode === opt.id ? 'var(--m3-primary)' : 'transparent',
                  color: settings.themeMode === opt.id ? 'var(--m3-on-primary)' : 'var(--m3-text-2)'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2" style={{ borderTop: '1px solid var(--m3-border)' }}>
          <div>
            <div className="text-sm font-medium" style={{ color: 'var(--m3-text)' }}>
              主题强调色 (Material You)
            </div>
            <div className="text-xs" style={{ color: 'var(--m3-text-3)' }}>
              实时切换主色调与容器色
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {ACCENT_OPTIONS.map((opt) => {
              const active = settings.accentColor === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void onUpdateSettings({ accentColor: opt.id as AccentColor })}
                  title={opt.label}
                  className={`h-7 w-7 rounded-full transition-transform ${active ? 'scale-110 ring-2 ring-offset-2' : 'hover:scale-105'}`}
                  style={{
                    backgroundColor: opt.swatch
                  }}
                />
              )
            })}
          </div>
        </div>
      </section>

      {/* FlClash Quick Tools */}
      <section className="m3-card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4" style={{ color: 'var(--m3-primary)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
            常用工具
          </h2>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!coreStatus.running || toolBusy !== null}
            onClick={() => void runTool('fakeip', onFlushFakeIp)}
            className="m3-btn-tonal text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${toolBusy === 'fakeip' ? 'animate-spin' : ''}`} />
            清空 Fake-IP 缓存
          </button>
          <button
            type="button"
            disabled={!coreStatus.running || toolBusy !== null}
            onClick={() => void runTool('geo', onUpdateGeo)}
            className="m3-btn-tonal text-xs"
          >
            <Database className={`h-3.5 w-3.5 ${toolBusy === 'geo' ? 'animate-spin' : ''}`} />
            更新 Geo 数据库
          </button>
          <button
            type="button"
            onClick={() => void onOpenDataDir()}
            className="m3-btn-outlined text-xs"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            打开配置数据目录
          </button>
        </div>
      </section>

      {/* Google AI Hardening */}
      <section className="m3-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" style={{ color: 'var(--m3-primary)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
            Google AI 强接管与防泄漏
          </h2>
        </div>
        <div className="divide-y" style={{ borderColor: 'var(--m3-border)' }}>
          {HARDENING_FIELDS.map((field) => (
            <div
              key={field.key}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              style={{ borderColor: 'var(--m3-border)' }}
            >
              <div>
                <div className="text-sm font-medium" style={{ color: 'var(--m3-text)' }}>
                  {field.title}
                </div>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
                  {field.desc}
                </p>
              </div>
              <ToggleSwitch
                checked={settings.hardening[field.key]}
                onChange={(val) =>
                  void onUpdateSettings({
                    hardening: { ...settings.hardening, [field.key]: val }
                  })
                }
                size="sm"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Custom Rules Override */}
      <section className="m3-card space-y-3 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
              自定义前置规则（覆写）
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
              每行一条 Clash 规则，支持 # 注释；会自动置顶注入运行时配置
            </p>
          </div>
          <button
            type="button"
            disabled={savingRules}
            onClick={() => void handleSaveCustomRules()}
            className="m3-btn-filled px-4 py-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {savingRules ? '保存中...' : '保存并重载'}
          </button>
        </div>
        <textarea
          value={customRulesText}
          onChange={(e) => setCustomRulesText(e.target.value)}
          rows={4}
          placeholder={`# 示例：\nDOMAIN-SUFFIX,claude.ai,🤖 Google AI\nDOMAIN-SUFFIX,openai.com,🤖 Google AI`}
          className="m3-input w-full p-3 font-mono text-xs leading-relaxed select-text"
          spellCheck={false}
        />
      </section>

      {/* Network, LAN & Bypass */}
      <section className="m3-card space-y-4 p-5">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
          网络端口、局域网与代理绕过
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs" style={{ color: 'var(--m3-text-2)' }}>
              混合端口
            </span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={mixedPort}
              onChange={(e) => setMixedPort(e.target.value)}
              className="m3-input mt-1 w-full px-3 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs" style={{ color: 'var(--m3-text-2)' }}>
              控制端口
            </span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={controllerPort}
              onChange={(e) => setControllerPort(e.target.value)}
              className="m3-input mt-1 w-full px-3 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs" style={{ color: 'var(--m3-text-2)' }}>
              探测端口
            </span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={probePort}
              onChange={(e) => setProbePort(e.target.value)}
              className="m3-input mt-1 w-full px-3 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs" style={{ color: 'var(--m3-text-2)' }}>
              日志级别
            </span>
            <select
              value={logLevel}
              onChange={(e) => setLogLevel(e.target.value as LogLevel)}
              className="m3-input mt-1 w-full px-3 py-1.5 text-sm"
            >
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="error">error</option>
              <option value="debug">debug</option>
              <option value="silent">silent</option>
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-xs" style={{ color: 'var(--m3-text-2)' }}>
            系统代理绕过列表 (ProxyOverride)
          </span>
          <input
            type="text"
            value={bypassText}
            onChange={(e) => setBypassText(e.target.value)}
            className="m3-input mt-1 w-full px-3 py-1.5 font-mono text-xs select-text"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3" style={{ borderTop: '1px solid var(--m3-border)' }}>
          <div className="flex items-center gap-3">
            <ToggleSwitch
              checked={settings.allowLan}
              onChange={(val) => void onUpdateSettings({ allowLan: val })}
              size="sm"
            />
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--m3-text)' }}>
                允许局域网连接
              </div>
              <div className="text-xs" style={{ color: 'var(--m3-text-3)' }}>
                {settings.allowLan
                  ? lanIps.map((ip) => `${ip}:${settings.mixedPort}`).join(' / ') || `本机IP:${settings.mixedPort}`
                  : '仅监听 127.0.0.1'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={savingNetwork}
            onClick={() => void handleSaveNetwork()}
            className="m3-btn-filled px-4 py-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {savingNetwork ? '保存中...' : '保存网络设置'}
          </button>
        </div>
      </section>

      {/* Core & Elevation & General */}
      <section className="m3-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4" style={{ color: 'var(--m3-primary)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
            内核、TUN 提权与常规
          </h2>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--m3-text-2)' }}>mihomo 内核路径</span>
            <span className={coreStatus.coreFound ? 'text-emerald-500' : 'text-amber-500'}>
              {coreStatus.coreFound ? '已找到' : '未找到'}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <code
              className="m3-input flex-1 truncate px-3 py-2 text-xs select-text"
              style={{ color: 'var(--m3-text)' }}
            >
              {coreStatus.corePath}
            </code>
            <button
              type="button"
              onClick={() => void onPickCoreExecutable()}
              className="m3-btn-outlined shrink-0 text-xs"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              浏览
            </button>
            {settings.customCorePath && (
              <button
                type="button"
                onClick={() => void onUpdateSettings({ customCorePath: '' })}
                className="m3-btn-outlined shrink-0 px-2.5 text-xs text-rose-500"
                title="恢复默认"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3" style={{ borderTop: '1px solid var(--m3-border)' }}>
          <div>
            <div className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--m3-text)' }}>
              <span>Windows TUN 免弹窗计划任务</span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: elevationStatus.taskInstalled ? 'var(--m3-primary-container)' : 'var(--m3-surface-2)',
                  color: elevationStatus.taskInstalled ? 'var(--m3-on-primary-container)' : 'var(--m3-text-3)'
                }}
              >
                {elevationStatus.supported ? (elevationStatus.taskInstalled ? '已安装' : '未安装') : '仅 Windows'}
              </span>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
              一次性授权注册 TsClashMihomoElevated，之后切换 TUN 无需反复弹 UAC
            </p>
          </div>
          {elevationStatus.supported &&
            (elevationStatus.taskInstalled ? (
              <button
                type="button"
                disabled={toolBusy !== null}
                onClick={() => void runTool('task', onUninstallElevationTask)}
                className="m3-btn-outlined text-xs text-rose-500"
              >
                卸载任务
              </button>
            ) : (
              <button
                type="button"
                disabled={toolBusy !== null || !coreStatus.coreFound}
                onClick={() => void runTool('task', onInstallElevationTask)}
                className="m3-btn-tonal text-xs"
              >
                安装免弹窗任务
              </button>
            ))}
        </div>

        <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2" style={{ borderTop: '1px solid var(--m3-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: 'var(--m3-text)' }}>
              开机自动启动
            </span>
            <ToggleSwitch
              checked={settings.autoStart}
              onChange={(val) => void onUpdateSettings({ autoStart: val })}
              size="sm"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: 'var(--m3-text)' }}>
              关闭窗口最小化到托盘
            </span>
            <ToggleSwitch
              checked={settings.closeToTray}
              onChange={(val) => void onUpdateSettings({ closeToTray: val })}
              size="sm"
            />
          </div>
        </div>
      </section>
    </div>
  )
}
