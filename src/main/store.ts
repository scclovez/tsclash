import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_HARDENING, DEFAULT_SETTINGS } from '@shared/defaults'
import type { AppSettings, ProfileItem } from '@shared/types'

export class AppStore {
  readonly baseDir: string
  readonly profilesDir: string
  readonly coreDataDir: string
  readonly settingsPath: string
  readonly profilesPath: string
  readonly runtimeConfigPath: string

  private settings: AppSettings
  private profiles: ProfileItem[]

  constructor(baseDir: string) {
    this.baseDir = baseDir
    this.profilesDir = path.join(baseDir, 'profiles')
    this.coreDataDir = path.join(baseDir, 'core')
    this.settingsPath = path.join(baseDir, 'settings.json')
    this.profilesPath = path.join(baseDir, 'profiles.json')
    this.runtimeConfigPath = path.join(this.coreDataDir, 'runtime-config.yaml')

    this.ensureDirs()
    this.settings = this.loadSettings()
    this.profiles = this.loadProfiles()
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.baseDir, { recursive: true })
    fs.mkdirSync(this.profilesDir, { recursive: true })
    fs.mkdirSync(this.coreDataDir, { recursive: true })
  }

  private loadSettings(): AppSettings {
    let loaded: Partial<AppSettings> = {}
    if (fs.existsSync(this.settingsPath)) {
      try {
        loaded = JSON.parse(fs.readFileSync(this.settingsPath, 'utf-8')) as Partial<AppSettings>
      } catch {
        loaded = {}
      }
    }

    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...loaded,
      customRules: Array.isArray(loaded.customRules) ? [...loaded.customRules] : [],
      systemProxyBypass:
        typeof loaded.systemProxyBypass === 'string' && loaded.systemProxyBypass.trim()
          ? loaded.systemProxyBypass
          : DEFAULT_SETTINGS.systemProxyBypass,
      hardening: {
        ...DEFAULT_HARDENING,
        ...(loaded.hardening ?? {})
      }
    }

    if (!merged.controllerSecret) {
      merged.controllerSecret = crypto.randomBytes(16).toString('hex')
      this.writeJson(this.settingsPath, merged)
    }

    return merged
  }

  private loadProfiles(): ProfileItem[] {
    if (!fs.existsSync(this.profilesPath)) return []
    try {
      const data = JSON.parse(fs.readFileSync(this.profilesPath, 'utf-8'))
      return Array.isArray(data) ? (data as ProfileItem[]) : []
    } catch {
      return []
    }
  }

  private writeJson(filePath: string, data: unknown): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    const tmp = `${filePath}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
    fs.renameSync(tmp, filePath)
  }

  getSettings(): AppSettings {
    return {
      ...this.settings,
      customRules: [...this.settings.customRules],
      hardening: { ...this.settings.hardening }
    }
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const next: AppSettings = {
      ...this.settings,
      ...partial,
      customRules: Array.isArray(partial.customRules)
        ? [...partial.customRules]
        : [...this.settings.customRules],
      hardening: {
        ...this.settings.hardening,
        ...(partial.hardening ?? {})
      }
    }
    this.settings = next
    this.writeJson(this.settingsPath, next)
    return this.getSettings()
  }

  getProfiles(): ProfileItem[] {
    return this.profiles.map((p) => ({ ...p }))
  }

  saveProfiles(profiles: ProfileItem[]): void {
    this.profiles = profiles.map((p) => ({ ...p }))
    this.writeJson(this.profilesPath, this.profiles)
  }

  getProfileYamlPath(id: string): string {
    return path.join(this.profilesDir, `${id}.yaml`)
  }

  readProfileYaml(id: string): string {
    const p = this.getProfileYamlPath(id)
    if (!fs.existsSync(p)) return ''
    return fs.readFileSync(p, 'utf-8')
  }

  writeProfileYaml(id: string, yamlContent: string): void {
    fs.mkdirSync(this.profilesDir, { recursive: true })
    fs.writeFileSync(this.getProfileYamlPath(id), yamlContent, 'utf-8')
  }

  deleteProfileYaml(id: string): void {
    const p = this.getProfileYamlPath(id)
    if (fs.existsSync(p)) {
      fs.unlinkSync(p)
    }
  }

  writeRuntimeConfig(yamlContent: string): string {
    fs.mkdirSync(this.coreDataDir, { recursive: true })
    fs.writeFileSync(this.runtimeConfigPath, yamlContent, 'utf-8')
    return this.runtimeConfigPath
  }

  readRuntimeConfig(): string {
    if (!fs.existsSync(this.runtimeConfigPath)) return ''
    return fs.readFileSync(this.runtimeConfigPath, 'utf-8')
  }
}
