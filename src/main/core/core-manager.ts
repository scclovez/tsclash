import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { AppSettings, CoreStatus, RuntimeConfigPreview } from '@shared/types'
import { mergeRuntimeConfig } from './config-merger'
import { MihomoClient } from './mihomo-client'
import type { StreamHub } from './stream-hub'
import type { AppStore } from '../store'
import type { PlatformAdapter } from '../platform/types'

export class CoreManager {
  private child: ChildProcess | null = null
  private elevatedRunning = false
  private tunActive = false
  private version = ''
  private lastError: string | undefined
  private onStatusChange?: (status: CoreStatus) => void
  private managedSystemProxy = false

  constructor(
    private readonly store: AppStore,
    private readonly client: MihomoClient,
    private readonly streamHub: StreamHub,
    private readonly platform: PlatformAdapter
  ) {}

  setStatusListener(listener: (status: CoreStatus) => void): void {
    this.onStatusChange = listener
  }

  resolveCorePath(settings: AppSettings = this.store.getSettings()): string {
    const candidates: string[] = []
    if (settings.customCorePath?.trim()) {
      candidates.push(settings.customCorePath.trim())
    }

    const exeName = process.platform === 'win32' ? 'mihomo.exe' : 'mihomo'
    if (process.resourcesPath) {
      candidates.push(path.join(process.resourcesPath, 'core', exeName))
    }
    candidates.push(path.join(app.getAppPath(), 'resources', 'core', exeName))
    candidates.push(path.join(process.cwd(), 'resources', 'core', exeName))

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate
      }
    }
    return candidates[0] ?? path.join(process.cwd(), 'resources', 'core', exeName)
  }

  hasGeositeDat(corePath?: string): boolean {
    const resolved = corePath ?? this.resolveCorePath()
    const coreDir = path.dirname(resolved)
    return (
      fs.existsSync(path.join(coreDir, 'geosite.dat')) ||
      fs.existsSync(path.join(this.store.coreDataDir, 'geosite.dat'))
    )
  }

  private ensureGeoFilesInDataDir(corePath: string): void {
    const coreDir = path.dirname(corePath)
    for (const fileName of ['geoip.metadb', 'geosite.dat', 'geoip.dat', 'Country.mmdb']) {
      const src = path.join(coreDir, fileName)
      const dst = path.join(this.store.coreDataDir, fileName)
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        try {
          fs.copyFileSync(src, dst)
        } catch {
          // Non-fatal
        }
      }
    }
  }

  buildRuntimePreview(profileId?: string): RuntimeConfigPreview {
    const settings = this.store.getSettings()
    const targetId = profileId ?? settings.activeProfileId
    const rawYaml = targetId ? this.store.readProfileYaml(targetId) : ''
    const hasGeositeDat = this.hasGeositeDat()
    return mergeRuntimeConfig(rawYaml, settings, { hasGeositeDat })
  }

  generateAndSaveRuntimeConfig(): RuntimeConfigPreview {
    const preview = this.buildRuntimePreview()
    this.store.writeRuntimeConfig(preview.yaml)
    return preview
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getStatus())
  }

  getStatus(): CoreStatus {
    const corePath = this.resolveCorePath()
    const coreFound = fs.existsSync(corePath)
    const running = Boolean(this.child && !this.child.killed) || this.elevatedRunning
    return {
      running,
      elevated: this.elevatedRunning,
      tunActive: running && this.tunActive,
      version: this.version,
      corePath,
      coreFound,
      error: this.lastError,
      pid: this.child?.pid
    }
  }

  private async waitForHealthy(timeoutMs = 10000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      try {
        const res = await this.client.getVersion()
        if (res?.version) {
          this.version = res.version
          return true
        }
      } catch {
        // Keep waiting
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    return false
  }

  async start(): Promise<CoreStatus> {
    if (this.getStatus().running) {
      return this.getStatus()
    }

    const settings = this.store.getSettings()
    const corePath = this.resolveCorePath(settings)
    if (!fs.existsSync(corePath)) {
      this.lastError = `未找到 mihomo 内核文件：${corePath}。请运行 pnpm core:setup 或在设置中指定本地 mihomo.exe 路径。`
      this.emitStatus()
      return this.getStatus()
    }

    this.lastError = undefined
    this.ensureGeoFilesInDataDir(corePath)
    this.generateAndSaveRuntimeConfig()

    if (settings.tunEnabled) {
      try {
        await this.platform.launchElevatedMihomo({
          corePath,
          coreDataDir: this.store.coreDataDir,
          configPath: this.store.runtimeConfigPath
        })
        this.elevatedRunning = true
        this.tunActive = true
      } catch (err) {
        this.elevatedRunning = false
        this.tunActive = false
        this.lastError = `提权启动 TUN 内核失败: ${err instanceof Error ? err.message : String(err)}`
        this.emitStatus()
        return this.getStatus()
      }
    } else {
      const proc = spawn(
        corePath,
        ['-d', this.store.coreDataDir, '-f', this.store.runtimeConfigPath],
        {
          cwd: this.store.coreDataDir,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe']
        }
      )
      this.child = proc
      this.elevatedRunning = false
      this.tunActive = false

      proc.stderr?.on('data', (chunk) => {
        const line = chunk.toString().trim()
        if (line && /fatal|error/i.test(line)) {
          this.lastError = line.slice(0, 240)
        }
      })

      proc.on('exit', (code) => {
        if (this.child === proc) {
          this.child = null
          this.tunActive = false
          this.streamHub.stop()
          if (code && code !== 0 && !this.lastError) {
            this.lastError = `mihomo 内核异常退出 (代码 ${code})`
          }
          this.emitStatus()
        }
      })

      proc.on('error', (err) => {
        this.lastError = `启动 mihomo 失败: ${err.message}`
        this.child = null
        this.emitStatus()
      })
    }

    const healthy = await this.waitForHealthy(10000)
    if (!healthy) {
      this.lastError = this.lastError ?? '等待 mihomo 控制接口响应超时，请检查端口占用或配置文件。'
      await this.stop()
      return this.getStatus()
    }

    this.streamHub.restart()

    if (settings.systemProxyEnabled) {
      try {
        await this.platform.setSystemProxy('127.0.0.1', settings.mixedPort)
        this.managedSystemProxy = true
      } catch {
        // Non-fatal
      }
    }

    this.emitStatus()
    return this.getStatus()
  }

  async stop(): Promise<CoreStatus> {
    this.streamHub.stop()

    if (this.child) {
      const proc = this.child
      this.child = null
      proc.removeAllListeners('exit')
      proc.kill()
      await new Promise((r) => setTimeout(r, 300))
    }

    if (this.elevatedRunning) {
      this.elevatedRunning = false
      await this.platform.stopElevatedMihomo(this.store.coreDataDir)
    }

    this.tunActive = false
    this.emitStatus()
    return this.getStatus()
  }

  async restart(): Promise<CoreStatus> {
    await this.stop()
    return this.start()
  }

  async reload(): Promise<CoreStatus> {
    this.generateAndSaveRuntimeConfig()
    if (!this.getStatus().running) {
      return this.start()
    }
    try {
      await this.client.reloadConfig(this.store.runtimeConfigPath)
      this.lastError = undefined
      this.emitStatus()
      return this.getStatus()
    } catch {
      // Fall back to full restart if hot-reload fails
      return this.restart()
    }
  }

  async applySystemProxy(enabled: boolean): Promise<void> {
    const settings = this.store.getSettings()
    if (enabled) {
      await this.platform.setSystemProxy(
        '127.0.0.1',
        settings.mixedPort,
        settings.systemProxyBypass
      )
      this.managedSystemProxy = true
    } else {
      await this.platform.clearSystemProxy()
      this.managedSystemProxy = false
    }
    this.store.updateSettings({ systemProxyEnabled: enabled })
  }

  async cleanupOnQuit(): Promise<void> {
    const settings = this.store.getSettings()
    if (this.managedSystemProxy || settings.systemProxyEnabled) {
      await this.platform.clearSystemProxy().catch(() => {})
      this.managedSystemProxy = false
    }
    await this.stop().catch(() => {})
  }
}
