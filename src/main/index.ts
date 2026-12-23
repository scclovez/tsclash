import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, shell } from 'electron'
import { GOOGLE_AI_GROUP_NAME } from '@shared/defaults'
import { IPC } from '@shared/ipc'
import { CoreManager } from './core/core-manager'
import { MihomoClient } from './core/mihomo-client'
import { StreamHub } from './core/stream-hub'
import { AiChecker } from './diagnostics/ai-checker'
import { registerIpcHandlers } from './ipc-handlers'
import { createPlatformAdapter } from './platform'
import { ProfileManager } from './profile/profile-manager'
import { AppStore } from './store'
import { AppTray } from './tray'

let mainWindow: BrowserWindow | null = null
let tray: AppTray | null = null
let isQuitting = false

const singleInstance = app.requestSingleInstanceLock()
if (!singleInstance) {
  app.quit()
}

function sendToWindow(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.webContents.send(channel, payload)
  }
}

function resolveAppIconPath(): string {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.png') : '',
    path.join(app.getAppPath(), 'resources', 'icon.png'),
    path.join(process.cwd(), 'resources', 'icon.png')
  ].filter(Boolean)
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0]
}

function createWindow(store: AppStore): BrowserWindow {
  const iconPath = resolveAppIconPath()
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#080c14',
    icon: iconPath,
    title: 'tsclash',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('maximize', () => {
    if (!win.isDestroyed()) win.webContents.send(IPC.WINDOW_MAXIMIZED_CHANGED, true)
  })
  win.on('unmaximize', () => {
    if (!win.isDestroyed()) win.webContents.send(IPC.WINDOW_MAXIMIZED_CHANGED, false)
  })

  win.on('ready-to-show', () => {
    win.show()
  })

  win.on('close', (event) => {
    if (!isQuitting && store.getSettings().closeToTray) {
      event.preventDefault()
      win.hide()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.whenReady().then(async () => {
  const store = new AppStore(app.getPath('userData'))
  const platform = createPlatformAdapter()
  const client = new MihomoClient(() => {
    const s = store.getSettings()
    return { port: s.controllerPort, secret: s.controllerSecret }
  })

  const streamHub = new StreamHub(
    () => {
      const s = store.getSettings()
      return { port: s.controllerPort, secret: s.controllerSecret, logLevel: s.logLevel }
    },
    {
      onTraffic: (tick) => sendToWindow(IPC.TRAFFIC_UPDATE, tick),
      onMemory: (tick) => sendToWindow(IPC.CORE_MEMORY_UPDATE, tick),
      onConnections: (snap) => sendToWindow(IPC.CONNECTIONS_UPDATE, snap),
      onLog: (entry) => sendToWindow(IPC.LOGS_ENTRY, entry)
    }
  )

  const coreManager = new CoreManager(store, client, streamHub, platform)
  const profileManager = new ProfileManager(store, () => {
    if (coreManager.getStatus().running) {
      return `http://127.0.0.1:${store.getSettings().mixedPort}`
    }
    return null
  })
  const aiChecker = new AiChecker(store, coreManager, client, platform)

  coreManager.setStatusListener((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.CORE_STATUS_CHANGED, status)
    }
    tray?.refreshMenu()
  })

  registerIpcHandlers({
    store,
    coreManager,
    client,
    streamHub,
    profileManager,
    aiChecker,
    platform,
    getWindow: () => mainWindow,
    getTray: () => tray
  })

  mainWindow = createWindow(store)

  tray = new AppTray({
    showWindow: () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createWindow(store)
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
    },
    toggleSystemProxy: async () => {
      const next = !store.getSettings().systemProxyEnabled
      await coreManager.applySystemProxy(next)
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.SETTINGS_CHANGED, store.getSettings())
      }
      tray?.refreshMenu()
    },
    toggleTun: async () => {
      const next = !store.getSettings().tunEnabled
      const updated = store.updateSettings({ tunEnabled: next })
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.SETTINGS_CHANGED, updated)
      }
      await coreManager.restart()
      tray?.refreshMenu()
    },
    setMode: async (mode) => {
      const updated = store.updateSettings({ mode })
      if (coreManager.getStatus().running) {
        await client.patchConfigs({ mode }).catch(() => {})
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
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.SETTINGS_CHANGED, updated)
      }
      tray?.refreshMenu()
    },
    quit: () => {
      isQuitting = true
      app.quit()
    },
    getSnapshot: () => {
      const s = store.getSettings()
      return {
        systemProxyEnabled: s.systemProxyEnabled,
        tunEnabled: s.tunEnabled,
        mode: s.mode,
        coreRunning: coreManager.getStatus().running
      }
    }
  })
  tray.init()

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.on('before-quit', (event) => {
    if (!isQuitting) {
      isQuitting = true
      event.preventDefault()
      void coreManager.cleanupOnQuit().finally(() => {
        tray?.destroy()
        app.exit(0)
      })
    } else {
      event.preventDefault()
      void coreManager.cleanupOnQuit().finally(() => {
        tray?.destroy()
        app.exit(0)
      })
    }
  })

  // Auto-start core if binary is available
  if (coreManager.getStatus().coreFound) {
    void coreManager.start()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit()
  }
})
