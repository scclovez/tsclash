import type { ElevationStatus, SystemProxyStatus } from '@shared/types'

export interface ElevatedLaunchOptions {
  corePath: string
  coreDataDir: string
  configPath: string
}

export interface PlatformAdapter {
  readonly platform: NodeJS.Platform
  setSystemProxy(host: string, port: number, bypass?: string): Promise<void>
  clearSystemProxy(): Promise<void>
  getSystemProxyStatus(): Promise<SystemProxyStatus>
  getElevationStatus(): Promise<ElevationStatus>
  installElevationTask(options: ElevatedLaunchOptions): Promise<ElevationStatus>
  uninstallElevationTask(): Promise<ElevationStatus>
  launchElevatedMihomo(options: ElevatedLaunchOptions): Promise<void>
  stopElevatedMihomo(coreDataDir: string): Promise<void>
  setAutoStart(enabled: boolean): Promise<void>
  getLanIps(): string[]
}
