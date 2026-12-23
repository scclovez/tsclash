import os from 'node:os'
import type { ElevationStatus, SystemProxyStatus } from '@shared/types'
import { WindowsPlatformAdapter } from './windows'
import type { ElevatedLaunchOptions, PlatformAdapter } from './types'

class FallbackPlatformAdapter implements PlatformAdapter {
  readonly platform = process.platform

  async setSystemProxy(): Promise<void> {
    throw new Error('当前操作系统暂未实现系统代理自动配置，请手动设置代理地址。')
  }
  async clearSystemProxy(): Promise<void> {
    // no-op
  }
  async getSystemProxyStatus(): Promise<SystemProxyStatus> {
    return { enabled: false, server: '' }
  }
  async getElevationStatus(): Promise<ElevationStatus> {
    return { taskInstalled: false, isProcessElevated: false, supported: false }
  }
  async installElevationTask(): Promise<ElevationStatus> {
    return this.getElevationStatus()
  }
  async uninstallElevationTask(): Promise<ElevationStatus> {
    return this.getElevationStatus()
  }
  async launchElevatedMihomo(_options: ElevatedLaunchOptions): Promise<void> {
    throw new Error('当前操作系统暂未实现提权启动 TUN。')
  }
  async stopElevatedMihomo(): Promise<void> {
    // no-op
  }
  async setAutoStart(): Promise<void> {
    // no-op
  }
  getLanIps(): string[] {
    const nets = os.networkInterfaces()
    const ips: string[] = []
    for (const entries of Object.values(nets)) {
      if (!entries) continue
      for (const net of entries) {
        if (net.family === 'IPv4' && !net.internal) {
          ips.push(net.address)
        }
      }
    }
    return ips
  }
}

export function createPlatformAdapter(): PlatformAdapter {
  if (process.platform === 'win32') {
    return new WindowsPlatformAdapter()
  }
  return new FallbackPlatformAdapter()
}

export type { PlatformAdapter, ElevatedLaunchOptions }
