import { describe, expect, it } from 'vitest'
import { WINDOWS_PROXY_BYPASS } from '@shared/defaults'
import {
  buildElevatedRunnerScript,
  buildWinInetRefreshCommand,
  PID_FILE_NAME,
  STOP_FILE_NAME
} from '../src/main/platform/windows'

describe('windows platform helpers', () => {
  it('defines sensible localhost/LAN proxy bypass list', () => {
    expect(WINDOWS_PROXY_BYPASS).toContain('localhost')
    expect(WINDOWS_PROXY_BYPASS).toContain('127.*')
    expect(WINDOWS_PROXY_BYPASS).toContain('192.168.*')
    expect(WINDOWS_PROXY_BYPASS).toContain('<local>')
  })

  it('builds WinINet refresh command with options 39 and 37', () => {
    const cmd = buildWinInetRefreshCommand()
    expect(cmd).toContain('InternetSetOption')
    expect(cmd).toContain('39')
    expect(cmd).toContain('37')
  })

  it('builds elevated runner script with stop-file watchdog and escaped paths', () => {
    const script = buildElevatedRunnerScript({
      corePath: "C:\\Program Files\\ts'clash\\mihomo.exe",
      coreDataDir: 'C:\\Users\\Alice Smith\\AppData\\Roaming\\tsclash\\core',
      configPath: 'C:\\Users\\Alice Smith\\AppData\\Roaming\\tsclash\\core\\runtime-config.yaml'
    })

    expect(script).toContain("C:\\Program Files\\ts''clash\\mihomo.exe")
    expect(script).toContain(STOP_FILE_NAME)
    expect(script).toContain(PID_FILE_NAME)
    expect(script).toContain('Test-Path $stopFile')
    expect(script).toContain('Stop-Process -Id $proc.Id -Force')
  })
})
