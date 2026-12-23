import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import type {
  AiDiagnosticReport,
  AiUnlockResult,
  AppSettings,
  ConnectionsSnapshot,
  CoreStatus,
  ElevationStatus,
  FixAction,
  LogEntry,
  NodeProbeProgress,
  ProfileItem,
  ProxiesPayload,
  ProxyMode,
  TrafficTick
} from '@shared/types'
import { Sidebar, type NavTab } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { ConnectionsPage } from './pages/ConnectionsPage'
import { DashboardPage } from './pages/DashboardPage'
import { DiagnosticsPage } from './pages/DiagnosticsPage'
import { ProfilesPage } from './pages/ProfilesPage'
import { ProxiesPage } from './pages/ProxiesPage'
import { SettingsPage } from './pages/SettingsPage'

interface Toast {
  type: 'success' | 'error'
  message: string
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard')
  const [loading, setLoading] = useState(true)
  const [maximized, setMaximized] = useState(false)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [profiles, setProfiles] = useState<ProfileItem[]>([])
  const [coreStatus, setCoreStatus] = useState<CoreStatus | null>(null)
  const [elevationStatus, setElevationStatus] = useState<ElevationStatus>({
    taskInstalled: false,
    isProcessElevated: false,
    supported: true
  })
  const [lanIps, setLanIps] = useState<string[]>([])
  const [proxies, setProxies] = useState<ProxiesPayload | null>(null)
  const [trafficHistory, setTrafficHistory] = useState<TrafficTick[]>([])
  const [connections, setConnections] = useState<ConnectionsSnapshot>({
    downloadTotal: 0,
    uploadTotal: 0,
    connections: []
  })
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [logsPaused, setLogsPaused] = useState(false)
  const logsPausedRef = useRef(false)

  const [aiResults, setAiResults] = useState<Record<string, AiUnlockResult>>({})
  const [probeProgress, setProbeProgress] = useState<NodeProbeProgress | null>(null)
  const [diagReport, setDiagReport] = useState<AiDiagnosticReport | null>(null)
  const [diagRunning, setDiagRunning] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)

  const showToast = useCallback((type: Toast['type'], message: string) => {
    setToast({ type, message })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    logsPausedRef.current = logsPaused
  }, [logsPaused])

  const refreshProxies = useCallback(async () => {
    try {
      const data = await window.tsclash.getProxies()
      setProxies(data)
    } catch {
      // Core may not be ready yet
    }
  }, [])

  const refreshProfiles = useCallback(async () => {
    const list = await window.tsclash.listProfiles()
    setProfiles(list)
  }, [])

  useEffect(() => {
    let mounted = true
    const init = async () => {
      try {
        const [state, isMax, history] = await Promise.all([
          window.tsclash.getState(),
          window.tsclash.isWindowMaximized(),
          window.tsclash.getLogHistory()
        ])
        if (!mounted) return
        setSettings(state.settings)
        setProfiles(state.profiles)
        setCoreStatus(state.coreStatus)
        setElevationStatus(state.elevationStatus)
        setLanIps(state.lanIps)
        setMaximized(isMax)
        setLogs(history)
        if (state.coreStatus.running) {
          void refreshProxies()
        }
      } catch (err) {
        showToast('error', `初始化失败：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        if (mounted) setLoading(false)
      }
    }
    void init()

    const unsubs = [
      window.tsclash.onCoreStatusChanged((status) => {
        setCoreStatus(status)
        if (status.running) {
          void refreshProxies()
        } else {
          setProxies(null)
        }
      }),
      window.tsclash.onSettingsChanged((next) => {
        setSettings(next)
      }),
      window.tsclash.onTrafficUpdate((tick) => {
        setTrafficHistory((prev) => [...prev.slice(-59), tick])
      }),
      window.tsclash.onConnectionsUpdate((snap) => {
        setConnections(snap)
      }),
      window.tsclash.onLogEntry((entry) => {
        if (logsPausedRef.current) return
        setLogs((prev) => {
          const next = [...prev, entry]
          return next.length > 500 ? next.slice(next.length - 500) : next
        })
      }),
      window.tsclash.onNodeProbeProgress((progress) => {
        setProbeProgress(progress)
        setAiResults((prev) => ({
          ...prev,
          [progress.result.nodeName]: progress.result
        }))
        if (progress.finished) {
          showToast('success', `已完成 ${progress.total} 个节点的 Google AI 解锁检测`)
        }
      }),
      window.tsclash.onWindowMaximizedChanged((nextMax) => {
        setMaximized(nextMax)
      })
    ]

    return () => {
      mounted = false
      unsubs.forEach((fn) => fn())
    }
  }, [refreshProxies, showToast])

  const withBusy = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try {
      await fn()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const handleToggleSystemProxy = (enabled: boolean) =>
    void withBusy('sysproxy', async () => {
      await window.tsclash.setSystemProxy(enabled)
      showToast('success', enabled ? '已开启系统代理' : '已关闭系统代理')
    })

  const handleToggleTun = (enabled: boolean) =>
    void withBusy('tun', async () => {
      const status = await window.tsclash.setTun(enabled)
      setCoreStatus(status)
      if (status.error) {
        showToast('error', status.error)
      } else {
        showToast('success', enabled ? 'TUN 虚拟网卡已启用' : '已关闭 TUN 模式')
      }
    })

  const handleSetMode = async (mode: ProxyMode) => {
    try {
      const next = await window.tsclash.setMode(mode)
      setSettings(next)
      await refreshProxies()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleStartCore = () =>
    void withBusy('start', async () => {
      const status = await window.tsclash.startCore()
      setCoreStatus(status)
      if (status.running) {
        await refreshProxies()
        showToast('success', 'mihomo 内核已启动')
      } else if (status.error) {
        showToast('error', status.error)
      }
    })

  const handleStopCore = () =>
    void withBusy('stop', async () => {
      const status = await window.tsclash.stopCore()
      setCoreStatus(status)
      setProxies(null)
      showToast('success', 'mihomo 内核已停止')
    })

  const handleReloadCore = () =>
    void withBusy('reload', async () => {
      const status = await window.tsclash.reloadCore()
      setCoreStatus(status)
      await refreshProxies()
      showToast('success', '配置已重新合成并重载')
    })

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    try {
      const next = await window.tsclash.updateSettings(partial)
      setSettings(next)
      await refreshProxies()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleSelectProxy = async (groupName: string, proxyName: string) => {
    try {
      await window.tsclash.selectProxy(groupName, proxyName)
      await refreshProxies()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleTestGroupDelay = async (groupName: string) => {
    try {
      await window.tsclash.testGroupDelay(groupName)
      await refreshProxies()
      showToast('success', `${groupName} 延迟测速完成`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleProbeNodes = async (nodeNames: string[]) => {
    try {
      await window.tsclash.probeNodesForGoogleAi(nodeNames)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleRunDiagnostics = async () => {
    setDiagRunning(true)
    try {
      const report = await window.tsclash.runFullDiagnostics()
      setDiagReport(report)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setDiagRunning(false)
    }
  }

  const handleApplyFix = async (action: FixAction) => {
    if (action === 'open-proxies') {
      setActiveTab('proxies')
      return
    }
    try {
      await window.tsclash.applyDiagnosticFix(action)
      showToast('success', '已应用修复，正在重新体检...')
      await handleRunDiagnostics()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  if (loading || !settings || !coreStatus) {
    return (
      <div className="app-shell flex h-full items-center justify-center text-sm text-slate-400">
        正在初始化 tsclash...
      </div>
    )
  }

  const latestTraffic = trafficHistory[trafficHistory.length - 1] ?? {
    up: 0,
    down: 0,
    timestamp: 0
  }

  return (
    <div className="app-shell flex h-full flex-col overflow-hidden text-slate-100">
      <TitleBar
        coreStatus={coreStatus}
        mode={settings.mode}
        latestTraffic={latestTraffic}
        maximized={maximized}
        onMinimize={() => void window.tsclash.minimizeWindow()}
        onToggleMaximize={() => void window.tsclash.toggleMaximizeWindow()}
        onClose={() => void window.tsclash.closeWindow()}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelect={setActiveTab}
          coreStatus={coreStatus}
          systemProxyEnabled={settings.systemProxyEnabled}
          tunEnabled={settings.tunEnabled}
        />

        <main className="relative flex-1 overflow-y-auto px-6 py-5">
          {toast && (
            <div
              className={`fixed right-5 top-12 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs shadow-2xl backdrop-blur-xl ${
                toast.type === 'success'
                  ? 'border-emerald-400/35 bg-[#0c141d]/95 text-emerald-200'
                  : 'border-rose-400/35 bg-[#1a0f14]/95 text-rose-200'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span className="flex-1">{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mx-auto h-full max-w-6xl">
            {activeTab === 'dashboard' && (
              <DashboardPage
                settings={settings}
                coreStatus={coreStatus}
                proxies={proxies}
                trafficHistory={trafficHistory}
                connectionCount={connections.connections.length}
                busy={busy}
                onToggleSystemProxy={handleToggleSystemProxy}
                onToggleTun={handleToggleTun}
                onSetMode={handleSetMode}
                onSelectProxy={handleSelectProxy}
                onStartCore={handleStartCore}
                onStopCore={handleStopCore}
                onReloadCore={handleReloadCore}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'proxies' && (
              <ProxiesPage
                mode={settings.mode}
                coreStatus={coreStatus}
                proxies={proxies}
                aiResults={aiResults}
                probeProgress={probeProgress}
                onSelectProxy={handleSelectProxy}
                onTestGroupDelay={handleTestGroupDelay}
                onProbeNodes={handleProbeNodes}
                onRefreshProxies={refreshProxies}
              />
            )}

            {activeTab === 'profiles' && (
              <ProfilesPage
                profiles={profiles}
                activeProfileId={settings.activeProfileId}
                onImportUrl={async (url, name) => {
                  await window.tsclash.importProfileUrl(url, name)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', '订阅导入成功')
                }}
                onImportFile={async () => {
                  const filePath = await window.tsclash.pickYamlFile()
                  if (!filePath) return
                  await window.tsclash.importProfileFile(filePath)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', '本地订阅导入成功')
                }}
                onRefresh={async (id) => {
                  await window.tsclash.refreshProfile(id)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', '订阅已更新')
                }}
                onDelete={async (id) => {
                  await window.tsclash.deleteProfile(id)
                  await refreshProfiles()
                  showToast('success', '订阅已删除')
                }}
                onActivate={async (id) => {
                  const status = await window.tsclash.activateProfile(id)
                  setCoreStatus(status)
                  await refreshProxies()
                  showToast('success', '已切换订阅并重载配置')
                }}
                onPreviewRuntime={(profileId) => window.tsclash.previewRuntimeConfig(profileId)}
              />
            )}

            {activeTab === 'diagnostics' && (
              <DiagnosticsPage
                report={diagReport}
                running={diagRunning}
                onRunDiagnostics={handleRunDiagnostics}
                onApplyFix={handleApplyFix}
              />
            )}

            {activeTab === 'connections' && (
              <ConnectionsPage
                connections={connections}
                logs={logs}
                logsPaused={logsPaused}
                onToggleLogsPaused={() => setLogsPaused((v) => !v)}
                onCloseConnection={async (id) => {
                  await window.tsclash.closeConnection(id)
                }}
                onCloseAllConnections={async () => {
                  await window.tsclash.closeAllConnections()
                  showToast('success', '已断开全部连接')
                }}
                onClearLogs={async () => {
                  await window.tsclash.clearLogs()
                  setLogs([])
                }}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                settings={settings}
                coreStatus={coreStatus}
                elevationStatus={elevationStatus}
                lanIps={lanIps}
                onUpdateSettings={handleUpdateSettings}
                onPickCoreExecutable={async () => {
                  const picked = await window.tsclash.pickCoreExecutable()
                  if (!picked) return
                  await handleUpdateSettings({ customCorePath: picked })
                  showToast('success', '已更新自定义内核路径')
                }}
                onInstallElevationTask={async () => {
                  try {
                    const status = await window.tsclash.installElevationTask()
                    setElevationStatus(status)
                    showToast(
                      status.taskInstalled ? 'success' : 'error',
                      status.taskInstalled
                        ? '免弹窗提权任务已安装'
                        : '提权任务未完成安装（可能已取消 UAC 授权）'
                    )
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
                onUninstallElevationTask={async () => {
                  try {
                    const status = await window.tsclash.uninstallElevationTask()
                    setElevationStatus(status)
                    showToast('success', '已卸载免弹窗提权任务')
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
