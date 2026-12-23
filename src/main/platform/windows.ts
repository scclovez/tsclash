import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { app } from 'electron'
import { WINDOWS_PROXY_BYPASS } from '@shared/defaults'
import type { ElevationStatus, SystemProxyStatus } from '@shared/types'
import type { ElevatedLaunchOptions, PlatformAdapter } from './types'

const execFileAsync = promisify(execFile)

export const ELEVATION_TASK_NAME = 'TsClashMihomoElevated'
export const STOP_FILE_NAME = 'mihomo.stop'
export const PID_FILE_NAME = 'mihomo.pid'
export const RUNNER_SCRIPT_NAME = 'run-mihomo-elevated.ps1'

const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'

function escapePowerShellSingleQuoted(value: string): string {
  return value.replace(/'/g, "''")
}

export function buildElevatedRunnerScript(options: ElevatedLaunchOptions): string {
  const corePath = escapePowerShellSingleQuoted(options.corePath)
  const coreDataDir = escapePowerShellSingleQuoted(options.coreDataDir)
  const configPath = escapePowerShellSingleQuoted(options.configPath)
  const stopFile = escapePowerShellSingleQuoted(path.join(options.coreDataDir, STOP_FILE_NAME))
  const pidFile = escapePowerShellSingleQuoted(path.join(options.coreDataDir, PID_FILE_NAME))

  return `$ErrorActionPreference = 'SilentlyContinue'
$corePath = '${corePath}'
$coreDataDir = '${coreDataDir}'
$configPath = '${configPath}'
$stopFile = '${stopFile}'
$pidFile = '${pidFile}'

if (Test-Path $stopFile) {
  Remove-Item $stopFile -Force -ErrorAction SilentlyContinue
}

if (Test-Path $pidFile) {
  $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($oldPid -and $oldPid -match '^\\d+$') {
    $oldProc = Get-Process -Id ([int]$oldPid) -ErrorAction SilentlyContinue
    if ($oldProc -and $oldProc.ProcessName -like '*mihomo*') {
      Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
    }
  }
}

$argsList = @('-d', $coreDataDir, '-f', $configPath)
$proc = Start-Process -FilePath $corePath -ArgumentList $argsList -WorkingDirectory $coreDataDir -WindowStyle Hidden -PassThru
if (-not $proc) {
  exit 1
}

Set-Content -Path $pidFile -Value $proc.Id -Encoding ASCII

try {
  while (-not $proc.HasExited) {
    if (Test-Path $stopFile) {
      Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
      Remove-Item $stopFile -Force -ErrorAction SilentlyContinue
      break
    }
    Start-Sleep -Milliseconds 300
  }
} finally {
  if (-not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
  if (Test-Path $pidFile) {
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  }
}
`
}

export function buildWinInetRefreshCommand(): string {
  return `
$sig = @'
[DllImport("wininet.dll", SetLastError = true, CharSet = CharSet.Auto)]
public static extern bool InternetSetOption(IntPtr hInternet, int dwOption, IntPtr lpBuffer, int dwBufferLength);
'@
$type = Add-Type -MemberDefinition $sig -Name 'WinInetRefresh' -Namespace 'TsClash' -PassThru -ErrorAction SilentlyContinue
if ($type) {
  [void]$type::InternetSetOption([IntPtr]::Zero, 39, [IntPtr]::Zero, 0)
  [void]$type::InternetSetOption([IntPtr]::Zero, 37, [IntPtr]::Zero, 0)
}
`
}

async function runPowerShell(script: string, timeoutMs = 15000): Promise<string> {
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    {
      windowsHide: true,
      timeout: timeoutMs
    }
  )
  return stdout.trim()
}

export class WindowsPlatformAdapter implements PlatformAdapter {
  readonly platform = 'win32' as const

  async setSystemProxy(host: string, port: number, bypass?: string): Promise<void> {
    const server = `${host}:${port}`
    const override = (bypass?.trim() || WINDOWS_PROXY_BYPASS)
    const script = `
$path = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
Set-ItemProperty -Path $path -Name ProxyEnable -Type DWord -Value 1
Set-ItemProperty -Path $path -Name ProxyServer -Type String -Value '${escapePowerShellSingleQuoted(server)}'
Set-ItemProperty -Path $path -Name ProxyOverride -Type String -Value '${escapePowerShellSingleQuoted(override)}'
${buildWinInetRefreshCommand()}
`
    await runPowerShell(script)
  }

  async clearSystemProxy(): Promise<void> {
    const script = `
$path = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
Set-ItemProperty -Path $path -Name ProxyEnable -Type DWord -Value 0
${buildWinInetRefreshCommand()}
`
    await runPowerShell(script)
  }

  async getSystemProxyStatus(): Promise<SystemProxyStatus> {
    try {
      const { stdout } = await execFileAsync('reg.exe', ['query', REG_KEY], {
        windowsHide: true,
        timeout: 5000
      })
      const enableMatch = /ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(stdout)
      const serverMatch = /ProxyServer\s+REG_SZ\s+(.+)/i.exec(stdout)
      return {
        enabled: enableMatch ? parseInt(enableMatch[1], 16) === 1 : false,
        server: serverMatch ? serverMatch[1].trim() : ''
      }
    } catch {
      return { enabled: false, server: '' }
    }
  }

  private writeRunnerScript(options: ElevatedLaunchOptions): string {
    fs.mkdirSync(options.coreDataDir, { recursive: true })
    const scriptPath = path.join(options.coreDataDir, RUNNER_SCRIPT_NAME)
    fs.writeFileSync(scriptPath, buildElevatedRunnerScript(options), 'utf-8')
    return scriptPath
  }

  private async isTaskInstalled(): Promise<boolean> {
    try {
      await execFileAsync('schtasks.exe', ['/Query', '/TN', ELEVATION_TASK_NAME], {
        windowsHide: true,
        timeout: 5000
      })
      return true
    } catch {
      return false
    }
  }

  private async isCurrentProcessElevated(): Promise<boolean> {
    try {
      const out = await runPowerShell(
        '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'
      )
      return out.toLowerCase() === 'true'
    } catch {
      return false
    }
  }

  async getElevationStatus(): Promise<ElevationStatus> {
    const [taskInstalled, isProcessElevated] = await Promise.all([
      this.isTaskInstalled(),
      this.isCurrentProcessElevated()
    ])
    return {
      taskInstalled,
      isProcessElevated,
      supported: true
    }
  }

  async installElevationTask(options: ElevatedLaunchOptions): Promise<ElevationStatus> {
    const scriptPath = this.writeRunnerScript(options)
    const psArgs = `-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${scriptPath}"`
    const installScript = `
$inner = @"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '${escapePowerShellSingleQuoted(psArgs)}'
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName '${ELEVATION_TASK_NAME}' -Action $action -Principal $principal -Settings $settings -Force | Out-Null
"@
$bytes = [System.Text.Encoding]::Unicode.GetBytes($inner)
$encoded = [Convert]::ToBase64String($bytes)
Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand',$encoded)
`
    await runPowerShell(installScript, 60000)
    return this.getElevationStatus()
  }

  async uninstallElevationTask(): Promise<ElevationStatus> {
    const script = `
$inner = "Unregister-ScheduledTask -TaskName '${ELEVATION_TASK_NAME}' -Confirm:\$false -ErrorAction SilentlyContinue"
$bytes = [System.Text.Encoding]::Unicode.GetBytes($inner)
$encoded = [Convert]::ToBase64String($bytes)
Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand',$encoded)
`
    await runPowerShell(script, 60000)
    return this.getElevationStatus()
  }

  async launchElevatedMihomo(options: ElevatedLaunchOptions): Promise<void> {
    const scriptPath = this.writeRunnerScript(options)
    const stopFile = path.join(options.coreDataDir, STOP_FILE_NAME)
    if (fs.existsSync(stopFile)) {
      fs.unlinkSync(stopFile)
    }

    const installed = await this.isTaskInstalled()
    if (installed) {
      try {
        await execFileAsync('schtasks.exe', ['/Run', '/TN', ELEVATION_TASK_NAME], {
          windowsHide: true,
          timeout: 8000
        })
        return
      } catch {
        // Fallback to on-demand UAC prompt
      }
    }

    const uacScript = `Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden -ArgumentList @('-NoProfile','-WindowStyle','Hidden','-ExecutionPolicy','Bypass','-File','${escapePowerShellSingleQuoted(scriptPath)}')`
    await runPowerShell(uacScript, 30000)
  }

  async stopElevatedMihomo(coreDataDir: string): Promise<void> {
    const stopFile = path.join(coreDataDir, STOP_FILE_NAME)
    const pidFile = path.join(coreDataDir, PID_FILE_NAME)
    fs.mkdirSync(coreDataDir, { recursive: true })
    fs.writeFileSync(stopFile, 'stop', 'utf-8')

    // Wait up to 4 seconds for watchdog to exit mihomo cleanly
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      if (!fs.existsSync(pidFile)) {
        break
      }
      await new Promise((r) => setTimeout(r, 200))
    }

    if (fs.existsSync(stopFile)) {
      try {
        fs.unlinkSync(stopFile)
      } catch {
        // ignore
      }
    }
  }

  async setAutoStart(enabled: boolean): Promise<void> {
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath
      })
    } catch {
      // Ignore in non-packaged environments
    }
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
