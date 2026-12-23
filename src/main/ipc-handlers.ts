import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { DEFAULT_HARDENING, GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import { IPC } from '@shared/ipc'
import type { AppBootstrapState, AppSettings, ProxyMode } from '@shared/types'
import type { CoreManager } from './core/core-manager'
import type { MihomoClient } from './core/mihomo-client'
import type { StreamHub } from './core/stream-hub'
import type { AiChecker } from './diagnostics/ai-checker'
import type { PlatformAdapter } from './platform/types'
import type { ProfileManager } from './profile/profile-manager'
import type { AppStore } from './store'
import type { AppTray } from './tray'

export interface IpcDeps {
  store: AppStore
  coreManager: CoreManager
  client: MihomoClient
  streamHub: StreamHub
  profileManager: ProfileManager
  aiChecker: AiChecker
  platform: PlatformAdapter
  getWindow: () => BrowserWindow | null
  getTray: () => AppTray | null
}

function broadcast(win: BrowserWindow | null, channel: string, payload: unknown): void {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload)
  }
}

export function registerIpcHandlers(deps: IpcDeps): void {
  const { store, coreManager, client, streamHub, profileManager, aiChecker, platform } = deps

  const notifySettings = (settings: AppSettings) => {
    broadcast(deps.getWindow(), IPC.SETTINGS_CHANGED, settings)
    deps.getTray()?.refreshMenu()
  }

  ipcMain.handle(IPC.APP_GET_STATE, async (): Promise<AppBootstrapState> => {
    const [elevationStatus, systemProxyStatus] = await Promise.all([
      platform.getElevationStatus(),
      platform.getSystemProxyStatus()
    ])
    return {
      settings: store.getSettings(),
      profiles: profileManager.list(),
      coreStatus: coreManager.getStatus(),
      elevationStatus,
      systemProxyStatus,
      lanIps: platform.getLanIps()
    }
  })

  ipcMain.handle(IPC.APP_OPEN_DATA_DIR, async () => {
    await shell.openPath(store.baseDir)
  })

  // Core lifecycle
  ipcMain.handle(IPC.CORE_GET_STATUS, () => coreManager.getStatus())
  ipcMain.handle(IPC.CORE_GET_RULES, () => client.getRules())
  ipcMain.handle(IPC.CORE_FLUSH_FAKEIP, () => client.flushFakeIpCache())
  ipcMain.handle(IPC.CORE_UPDATE_GEO, () => client.updateGeoDatabases())
  ipcMain.handle(IPC.CORE_START, async () => {
    const status = await coreManager.start()
    deps.getTray()?.refreshMenu()
    return status
  })
  ipcMain.handle(IPC.CORE_STOP, async () => {
    const status = await coreManager.stop()
    deps.getTray()?.refreshMenu()
    return status
  })
  ipcMain.handle(IPC.CORE_RESTART, async () => {
    const status = await coreManager.restart()
    deps.getTray()?.refreshMenu()
    return status
  })
  ipcMain.handle(IPC.CORE_RELOAD, async () => {
    const status = await coreManager.reload()
    deps.getTray()?.refreshMenu()
    return status
  })

  // Settings
  ipcMain.handle(IPC.SETTINGS_UPDATE, async (_event, partial: Partial<AppSettings>) => {
    const prev = store.getSettings()
    const next = store.updateSettings(partial)

    if (partial.autoStart !== undefined && partial.autoStart !== prev.autoStart) {
      await platform.setAutoStart(next.autoStart)
    }

    const portsOrSecretChanged =
      prev.mixedPort !== next.mixedPort ||
      prev.controllerPort !== next.controllerPort ||
      prev.probePort !== next.probePort ||
      prev.controllerSecret !== next.controllerSecret ||
      prev.allowLan !== next.allowLan ||
      prev.customCorePath !== next.customCorePath

    const hardeningChanged =
      JSON.stringify(prev.hardening) !== JSON.stringify(next.hardening) ||
      JSON.stringify(prev.customRules) !== JSON.stringify(next.customRules) ||
      prev.logLevel !== next.logLevel

    if (prev.systemProxyBypass !== next.systemProxyBypass && next.systemProxyEnabled) {
      await coreManager.applySystemProxy(true).catch(() => {})
    }

    if (coreManager.getStatus().running) {
      if (portsOrSecretChanged) {
        await coreManager.restart()
        if (next.systemProxyEnabled) {
          await coreManager.applySystemProxy(true)
        }
      } else if (hardeningChanged) {
        await coreManager.reload()
        if (prev.logLevel !== next.logLevel) {
          streamHub.restart()
        }
      }
    }

    notifySettings(next)
    return next
  })

  ipcMain.handle(IPC.SETTINGS_SET_MODE, async (_event, mode: ProxyMode) => {
    const next = store.updateSettings({ mode })
    if (coreManager.getStatus().running) {
      await client.patchConfigs({ mode }).catch(async () => {
        await coreManager.reload()
      })
      if (mode === 'global') {
        try {
          const proxies = await client.getProxies()
          const globalGroup = proxies.groups.find((g) => g.name === 'GLOBAL')
          if (globalGroup && (!globalGroup.now || globalGroup.now === 'DIRECT' || globalGroup.now === 'REJECT')) {
            const preferred = globalGroup.all.includes(GOOGLE_AI_GROUP_NAME)
              ? GOOGLE_AI_GROUP_NAME
              : globalGroup.all.find((n) => n !== 'DIRECT' && n !== 'REJECT')
            if (preferred) {
              await client.selectProxy('GLOBAL', preferred)
            }
          }
        } catch {
          // Non-fatal
        }
      }
    }
    notifySettings(next)
    return next
  })

  ipcMain.handle(IPC.SETTINGS_SET_SYSPROXY, async (_event, enabled: boolean) => {
    await coreManager.applySystemProxy(enabled)
    const status = await platform.getSystemProxyStatus()
    notifySettings(store.getSettings())
    return status
  })

  ipcMain.handle(IPC.SETTINGS_SET_TUN, async (_event, enabled: boolean) => {
    const next = store.updateSettings({ tunEnabled: enabled })
    notifySettings(next)
    const status = await coreManager.restart()
    deps.getTray()?.refreshMenu()
    return status
  })

  // Profiles
  ipcMain.handle(IPC.PROFILES_LIST, () => profileManager.list())
  ipcMain.handle(IPC.PROFILES_IMPORT_URL, async (_event, url: string, name?: string) => {
    const item = await profileManager.importFromUrl(url, name)
    if (store.getSettings().activeProfileId === item.id) {
      notifySettings(store.getSettings())
      if (coreManager.getStatus().running) {
        await coreManager.reload()
      }
    }
    return item
  })
  ipcMain.handle(IPC.PROFILES_IMPORT_FILE, async (_event, filePath: string, name?: string) => {
    const item = await profileManager.importFromFile(filePath, name)
    if (store.getSettings().activeProfileId === item.id) {
      notifySettings(store.getSettings())
      if (coreManager.getStatus().running) {
        await coreManager.reload()
      }
    }
    return item
  })
  ipcMain.handle(IPC.PROFILES_IMPORT_TEXT, async (_event, content: string, name?: string) => {
    const item = await profileManager.importFromText(content, name)
    if (store.getSettings().activeProfileId === item.id) {
      notifySettings(store.getSettings())
      if (coreManager.getStatus().running) {
        await coreManager.reload()
      }
    }
    return item
  })
  ipcMain.handle(
    IPC.PROFILES_UPDATE_META,
    (_event, id: string, meta: { name: string; url?: string }) => {
      return profileManager.updateMeta(id, meta)
    }
  )
  ipcMain.handle(IPC.PROFILES_READ_RAW, (_event, id: string) => profileManager.readRaw(id))
  ipcMain.handle(IPC.PROFILES_SAVE_RAW, async (_event, id: string, content: string) => {
    const item = profileManager.saveRaw(id, content)
    if (store.getSettings().activeProfileId === id && coreManager.getStatus().running) {
      await coreManager.reload()
    }
    return item
  })
  ipcMain.handle(IPC.PROFILES_REFRESH, async (_event, id: string) => {
    const item = await profileManager.refreshProfile(id)
    if (store.getSettings().activeProfileId === id && coreManager.getStatus().running) {
      await coreManager.reload()
    }
    return item
  })
  ipcMain.handle(IPC.PROFILES_DELETE, async (_event, id: string) => {
    profileManager.deleteProfile(id)
    notifySettings(store.getSettings())
    if (coreManager.getStatus().running) {
      await coreManager.reload()
    }
  })
  ipcMain.handle(IPC.PROFILES_ACTIVATE, async (_event, id: string) => {
    const next = store.updateSettings({ activeProfileId: id })
    notifySettings(next)
    return coreManager.reload()
  })
  ipcMain.handle(IPC.PROFILES_PREVIEW_RUNTIME, (_event, profileId?: string) => {
    return coreManager.buildRuntimePreview(profileId)
  })

  // Proxies
  ipcMain.handle(IPC.PROXIES_GET, () => client.getProxies())
  ipcMain.handle(IPC.PROXIES_SELECT, (_event, groupName: string, proxyName: string) =>
    client.selectProxy(groupName, proxyName)
  )
  ipcMain.handle(IPC.PROXIES_TEST_DELAY, (_event, proxyName: string) =>
    client.testProxyDelay(proxyName)
  )
  ipcMain.handle(IPC.PROXIES_TEST_GROUP_DELAY, (_event, groupName: string) =>
    client.testGroupDelay(groupName)
  )

  // Diagnostics & AI Unlock Probe
  ipcMain.handle(IPC.DIAG_RUN_FULL, () => aiChecker.runFullDiagnostics())
  ipcMain.handle(IPC.DIAG_CHECK_NETWORK_IP, () => aiChecker.checkNetworkIp())
  ipcMain.handle(IPC.DIAG_PROBE_NODES, (_event, nodeNames: string[]) =>
    aiChecker.probeNodesForGoogleAi(nodeNames, (progress) => {
      broadcast(deps.getWindow(), IPC.DIAG_NODE_PROBE_PROGRESS, progress)
    })
  )
  ipcMain.handle(IPC.DIAG_APPLY_FIX, async (_event, action: string) => {
    switch (action) {
      case 'start-core':
        await coreManager.start()
        break
      case 'enable-sysproxy':
        await coreManager.applySystemProxy(true)
        break
      case 'enable-quic-block': {
        const next = store.updateSettings({
          hardening: { ...store.getSettings().hardening, blockQuic: true }
        })
        if (coreManager.getStatus().running) await coreManager.reload()
        notifySettings(next)
        break
      }
      case 'enable-ipv6-block': {
        const next = store.updateSettings({
          hardening: { ...store.getSettings().hardening, blockIpv6Leak: true }
        })
        if (coreManager.getStatus().running) await coreManager.reload()
        notifySettings(next)
        break
      }
      case 'enable-hardening': {
        const next = store.updateSettings({
          hardening: { ...DEFAULT_HARDENING }
        })
        if (coreManager.getStatus().running) await coreManager.reload()
        notifySettings(next)
        break
      }
      default:
        break
    }
    notifySettings(store.getSettings())
  })

  // Connections & logs
  ipcMain.handle(IPC.CONNECTIONS_GET, () => client.getConnections())
  ipcMain.handle(IPC.CONNECTIONS_CLOSE, (_event, id: string) => client.closeConnection(id))
  ipcMain.handle(IPC.CONNECTIONS_CLOSE_ALL, () => client.closeAllConnections())
  ipcMain.handle(IPC.LOGS_GET_HISTORY, () => streamHub.getLogHistory())
  ipcMain.handle(IPC.LOGS_CLEAR, () => {
    streamHub.clearLogs()
  })

  // Platform & Elevation
  ipcMain.handle(IPC.PLATFORM_GET_ELEVATION, () => platform.getElevationStatus())
  ipcMain.handle(IPC.PLATFORM_INSTALL_TASK, () => {
    const corePath = coreManager.resolveCorePath()
    coreManager.generateAndSaveRuntimeConfig()
    return platform.installElevationTask({
      corePath,
      coreDataDir: store.coreDataDir,
      configPath: store.runtimeConfigPath
    })
  })
  ipcMain.handle(IPC.PLATFORM_UNINSTALL_TASK, () => platform.uninstallElevationTask())
  ipcMain.handle(IPC.PLATFORM_GET_SYSPROXY, () => platform.getSystemProxyStatus())

  // Native file pickers
  ipcMain.handle(IPC.DIALOG_PICK_YAML, async () => {
    const win = deps.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: '选择 Clash / Mihomo YAML 订阅文件',
      properties: ['openFile'],
      filters: [{ name: 'YAML 配置', extensions: ['yaml', 'yml'] }]
    }
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC.DIALOG_PICK_CORE, async () => {
    const win = deps.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: '选择本地 mihomo.exe 内核文件',
      properties: ['openFile'],
      filters:
        process.platform === 'win32'
          ? [{ name: '可执行文件', extensions: ['exe'] }]
          : [{ name: '所有文件', extensions: ['*'] }]
    }
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  // Frameless window controls
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => {
    deps.getWindow()?.minimize()
  })
  ipcMain.handle(IPC.WINDOW_MAXIMIZE_TOGGLE, () => {
    const win = deps.getWindow()
    if (!win) return false
    if (win.isMaximized()) {
      win.unmaximize()
      return false
    }
    win.maximize()
    return true
  })
  ipcMain.handle(IPC.WINDOW_CLOSE, () => {
    deps.getWindow()?.close()
  })
  ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, () => {
    return deps.getWindow()?.isMaximized() ?? false
  })
}
