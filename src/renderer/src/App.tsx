import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import type {
  AiDiagnosticReport,
  AiUnlockResult,
  AppSettings,
  ConnectionItem,
  ConnectionsSnapshot,
  CoreStatus,
  ElevationStatus,
  FixAction,
  LogEntry,
  MemoryTick,
  NetworkIpInfo,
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
import { RulesPage } from './pages/RulesPage'
import { SettingsPage } from './pages/SettingsPage'
import { applyTheme } from './theme'

interface Toast {
  type: 'success' | 'error'
  message: string
}

const MAX_REQUEST_HISTORY = 300

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard')
  const [loading, setLoading] = useState(true)
  const [maximized, setMaximized] = useState(false)
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>('dark')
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
  const [memory, setMemory] = useState<MemoryTick>({ inuse: 0, oslimit: 0 })
  const [connections, setConnections] = useState<ConnectionsSnapshot>({
    downloadTotal: 0,
    uploadTotal: 0,
    connections: []
  })
  const [requestHistory, setRequestHistory] = useState<ConnectionItem[]>([])
  const seenReqIdsRef = useRef<Set<string>>(new Set())

  const [logs, setLogs] = useState<LogEntry[]>([])
  const [logsPaused, setLogsPaused] = useState(false)
  const logsPausedRef = useRef(false)

  const [networkIp, setNetworkIp] = useState<NetworkIpInfo | null>(null)
  const [checkingIp, setCheckingIp] = useState(false)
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

  // Apply Material Design 3 theme mode + accent color reactively
  useEffect(() => {
    if (!settings) return
    setEffectiveTheme(applyTheme(settings.themeMode, settings.accentColor))
    if (settings.themeMode === 'system' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)')
      const handler = () => setEffectiveTheme(applyTheme('system', settings.accentColor))
      mql.addEventListener('change', handler)
      return () => mql.removeEventListener('change', handler)
    }
    return undefined
  }, [settings?.themeMode, settings?.accentColor])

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

  const handleCheckNetworkIp = useCallback(async () => {
    setCheckingIp(true)
    try {
      const info = await window.tsclash.checkNetworkIp()
      setNetworkIp(info)
    } catch (err) {
      showToast('error', `出口 IP 检测失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setCheckingIp(false)
    }
  }, [showToast])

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
          setMemory({ inuse: 0, oslimit: 0 })
        }
      }),
      window.tsclash.onSettingsChanged((next) => setSettings(next)),
      window.tsclash.onTrafficUpdate((tick) => {
        setTrafficHistory((prev) => [...prev.slice(-59), tick])
      }),
      window.tsclash.onMemoryUpdate((mem) => setMemory(mem)),
      window.tsclash.onConnectionsUpdate((snap) => {
        setConnections(snap)
        const fresh: ConnectionItem[] = []
        for (const conn of snap.connections) {
          if (!seenReqIdsRef.current.has(conn.id)) {
            seenReqIdsRef.current.add(conn.id)
            fresh.push(conn)
          }
        }
        if (fresh.length > 0) {
          setRequestHistory((prev) => {
            const next = [...fresh.reverse(), ...prev]
            if (next.length > MAX_REQUEST_HISTORY) {
              const dropped = next.splice(MAX_REQUEST_HISTORY)
              for (const d of dropped) seenReqIdsRef.current.delete(d.id)
            }
            return next
          })
        }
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
      window.tsclash.onWindowMaximizedChanged((nextMax) => setMaximized(nextMax))
    ]

    return () => {
      mounted = false
      unsubs.forEach((fn) => fn())
    }
  }, [refreshProxies, showToast])

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === settings?.activeProfileId) ?? null,
    [profiles, settings?.activeProfileId]
  )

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

  const handleToggleTheme = () => {
    if (!settings) return
    const nextMode = effectiveTheme === 'dark' ? 'light' : 'dark'
    void window.tsclash.updateSettings({ themeMode: nextMode }).then(setSettings)
  }

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    try {
      const next = await window.tsclash.updateSettings(partial)
      setSettings(next)
      if (partial.hardening || partial.customRules) {
        await refreshProxies()
      }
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
      <div
        className="flex h-full items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--m3-bg)', color: 'var(--m3-text-2)' }}
      >
        正在初始化 tsclash...
      </div>
    )
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--m3-bg)', color: 'var(--m3-text)' }}
    >
      <TitleBar
        coreStatus={coreStatus}
        mode={settings.mode}
        effectiveTheme={effectiveTheme}
        maximized={maximized}
        onToggleTheme={handleToggleTheme}
        onMinimize={() => void window.tsclash.minimizeWindow()}
        onToggleMaximize={() => void window.tsclash.toggleMaximizeWindow()}
        onClose={() => void window.tsclash.closeWindow()}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar activeTab={activeTab} onSelect={setActiveTab} coreStatus={coreStatus} />

        <main className="relative flex-1 overflow-y-auto px-6 py-5">
          {toast && (
            <div
              className="fixed right-5 top-12 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs shadow-xl"
              style={{
                backgroundColor: 'var(--m3-surface)',
                borderColor: toast.type === 'success' ? 'rgba(16,185,129,0.4)' : 'rgba(244,63,94,0.4)',
                color: 'var(--m3-text)'
              }}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
              )}
              <span className="flex-1">{toast.message}</span>
              <button type="button" onClick={() => setToast(null)} style={{ color: 'var(--m3-text-3)' }}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mx-auto h-full max-w-6xl">
            {activeTab === 'dashboard' && (
              <DashboardPage
                settings={settings}
                coreStatus={coreStatus}
                activeProfile={activeProfile}
                proxies={proxies}
                trafficHistory={trafficHistory}
                uploadTotal={connections.uploadTotal}
                downloadTotal={connections.downloadTotal}
                memory={memory}
                networkIp={networkIp}
                checkingIp={checkingIp}
                busy={busy}
                onToggleSystemProxy={(enabled) =>
                  void withBusy('sysproxy', async () => {
                    await window.tsclash.setSystemProxy(enabled)
                    showToast('success', enabled ? '已开启系统代理' : '已关闭系统代理')
                  })
                }
                onToggleTun={(enabled) =>
                  void withBusy('tun', async () => {
                    const status = await window.tsclash.setTun(enabled)
                    setCoreStatus(status)
                    if (status.error) showToast('error', status.error)
                    else showToast('success', enabled ? 'TUN 虚拟网卡已启用' : '已关闭 TUN')
                  })
                }
                onSetMode={(mode: ProxyMode) =>
                  void window.tsclash.setMode(mode).then((next) => {
                    setSettings(next)
                    void refreshProxies()
                  })
                }
                onSelectProxy={async (groupName, proxyName) => {
                  await window.tsclash.selectProxy(groupName, proxyName)
                  await refreshProxies()
                }}
                onCheckNetworkIp={handleCheckNetworkIp}
                onStartCore={() =>
                  void withBusy('start', async () => {
                    const status = await window.tsclash.startCore()
                    setCoreStatus(status)
                    if (status.running) {
                      await refreshProxies()
                      showToast('success', '内核已启动')
                    } else if (status.error) {
                      showToast('error', status.error)
                    }
                  })
                }
                onStopCore={() =>
                  void withBusy('stop', async () => {
                    const status = await window.tsclash.stopCore()
                    setCoreStatus(status)
                    setProxies(null)
                    showToast('success', '内核已停止')
                  })
                }
                onReloadCore={() =>
                  void withBusy('reload', async () => {
                    const status = await window.tsclash.reloadCore()
                    setCoreStatus(status)
                    await refreshProxies()
                    showToast('success', '配置已重载')
                  })
                }
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'proxies' && (
              <ProxiesPage
                mode={settings.mode}
                sortMode={settings.proxySortMode}
                columns={settings.proxyColumns}
                coreStatus={coreStatus}
                proxies={proxies}
                aiResults={aiResults}
                probeProgress={probeProgress}
                onChangeSort={(proxySortMode) => void handleUpdateSettings({ proxySortMode })}
                onChangeColumns={(proxyColumns) => void handleUpdateSettings({ proxyColumns })}
                onSelectProxy={async (groupName, proxyName) => {
                  await window.tsclash.selectProxy(groupName, proxyName)
                  await refreshProxies()
                }}
                onTestNodeDelay={async (proxyName) => {
                  try {
                    await window.tsclash.testProxyDelay(proxyName)
                  } catch {
                    showToast('error', `${proxyName} 测速超时`)
                  } finally {
                    await refreshProxies()
                  }
                }}
                onTestGroupDelay={async (groupName) => {
                  try {
                    await window.tsclash.testGroupDelay(groupName)
                    await refreshProxies()
                    showToast('success', `${groupName} 延迟测速完成`)
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
                onProbeNodes={async (nodeNames) => {
                  try {
                    await window.tsclash.probeNodesForGoogleAi(nodeNames)
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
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
                  showToast('success', '本地配置导入成功')
                }}
                onImportText={async (content, name) => {
                  await window.tsclash.importProfileText(content, name)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', '已从剪贴板导入 YAML')
                }}
                onUpdateMeta={async (id, meta) => {
                  await window.tsclash.updateProfileMeta(id, meta)
                  await refreshProfiles()
                  showToast('success', '配置信息已更新')
                }}
                onReadRaw={(id) => window.tsclash.readProfileRaw(id)}
                onSaveRaw={async (id, content) => {
                  await window.tsclash.saveProfileRaw(id, content)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', 'YAML 已保存并重载')
                }}
                onRefresh={async (id) => {
                  await window.tsclash.refreshProfile(id)
                  await refreshProfiles()
                  await refreshProxies()
                  showToast('success', '配置已更新')
                }}
                onDelete={async (id) => {
                  await window.tsclash.deleteProfile(id)
                  await refreshProfiles()
                  showToast('success', '配置已删除')
                }}
                onActivate={async (id) => {
                  const status = await window.tsclash.activateProfile(id)
                  setCoreStatus(status)
                  await refreshProxies()
                  showToast('success', '已切换配置并重载')
                }}
                onPreviewRuntime={(profileId) => window.tsclash.previewRuntimeConfig(profileId)}
              />
            )}

            {activeTab === 'requests' && (
              <ConnectionsPage
                connections={connections}
                requestHistory={requestHistory}
                logs={logs}
                logsPaused={logsPaused}
                onToggleLogsPaused={() => setLogsPaused((v) => !v)}
                onCloseConnection={(id) => window.tsclash.closeConnection(id)}
                onCloseAllConnections={async () => {
                  await window.tsclash.closeAllConnections()
                  showToast('success', '已断开全部连接')
                }}
                onClearRequests={() => {
                  seenReqIdsRef.current.clear()
                  setRequestHistory([])
                }}
                onClearLogs={async () => {
                  await window.tsclash.clearLogs()
                  setLogs([])
                }}
              />
            )}

            {activeTab === 'rules' && <RulesPage coreStatus={coreStatus} />}

            {activeTab === 'diagnostics' && (
              <DiagnosticsPage
                report={diagReport}
                running={diagRunning}
                onRunDiagnostics={handleRunDiagnostics}
                onApplyFix={handleApplyFix}
              />
            )}

            {activeTab === 'tools' && (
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
                      status.taskInstalled ? '免弹窗提权任务已安装' : '未完成安装（可能已取消 UAC）'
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
                onFlushFakeIp={async () => {
                  try {
                    await window.tsclash.flushFakeIpCache()
                    showToast('success', 'Fake-IP 缓存已清空')
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
                onUpdateGeo={async () => {
                  try {
                    await window.tsclash.updateGeoDatabases()
                    showToast('success', 'Geo 数据库更新完成')
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : String(err))
                  }
                }}
                onOpenDataDir={() => window.tsclash.openDataDir()}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
