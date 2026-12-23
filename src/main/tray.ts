import fs from 'node:fs'
import path from 'node:path'
import { app, Menu, nativeImage, Tray } from 'electron'
import type { ProxyMode } from '@shared/types'

export interface TrayCallbacks {
  showWindow: () => void
  toggleSystemProxy: () => Promise<void>
  toggleTun: () => Promise<void>
  setMode: (mode: ProxyMode) => Promise<void>
  quit: () => void
  getSnapshot: () => {
    systemProxyEnabled: boolean
    tunEnabled: boolean
    mode: ProxyMode
    coreRunning: boolean
  }
}

export class AppTray {
  private tray: Tray | null = null

  constructor(private readonly callbacks: TrayCallbacks) {}

  private resolveIconPath(): string {
    const candidates = [
      process.resourcesPath ? path.join(process.resourcesPath, 'icon.png') : '',
      path.join(app.getAppPath(), 'resources', 'icon.png'),
      path.join(process.cwd(), 'resources', 'icon.png')
    ].filter(Boolean)
    return candidates.find((p) => fs.existsSync(p)) ?? candidates[0]
  }

  init(): void {
    const icon = nativeImage.createFromPath(this.resolveIconPath()).resize({ width: 16, height: 16 })
    this.tray = new Tray(icon)
    this.tray.setToolTip('tsclash — Google AI 代理守护客户端')
    this.tray.on('double-click', () => this.callbacks.showWindow())
    this.refreshMenu()
  }

  refreshMenu(): void {
    if (!this.tray) return
    const snap = this.callbacks.getSnapshot()
    const menu = Menu.buildFromTemplate([
      {
        label: `tsclash (${snap.coreRunning ? '运行中' : '已停止'})`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: '打开主界面',
        click: () => this.callbacks.showWindow()
      },
      { type: 'separator' },
      {
        label: '系统代理',
        type: 'checkbox',
        checked: snap.systemProxyEnabled,
        click: () => {
          void this.callbacks.toggleSystemProxy()
        }
      },
      {
        label: 'TUN 虚拟网卡',
        type: 'checkbox',
        checked: snap.tunEnabled,
        click: () => {
          void this.callbacks.toggleTun()
        }
      },
      { type: 'separator' },
      {
        label: '规则模式 (Rule)',
        type: 'radio',
        checked: snap.mode === 'rule',
        click: () => {
          void this.callbacks.setMode('rule')
        }
      },
      {
        label: '全局模式 (Global)',
        type: 'radio',
        checked: snap.mode === 'global',
        click: () => {
          void this.callbacks.setMode('global')
        }
      },
      {
        label: '直连模式 (Direct)',
        type: 'radio',
        checked: snap.mode === 'direct',
        click: () => {
          void this.callbacks.setMode('direct')
        }
      },
      { type: 'separator' },
      {
        label: '退出 tsclash',
        click: () => this.callbacks.quit()
      }
    ])
    this.tray.setContextMenu(menu)
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
