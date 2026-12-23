import type {
  AiDiagnosticReport,
  AiUnlockResult,
  AppBootstrapState,
  AppSettings,
  ConnectionsSnapshot,
  CoreStatus,
  ElevationStatus,
  LogEntry,
  NodeProbeProgress,
  ProfileItem,
  ProxiesPayload,
  ProxyMode,
  RuntimeConfigPreview,
  SystemProxyStatus,
  TrafficTick
} from './types'

export const IPC = {
  APP_GET_STATE: 'app:getState',

  CORE_GET_STATUS: 'core:getStatus',
  CORE_START: 'core:start',
  CORE_STOP: 'core:stop',
  CORE_RESTART: 'core:restart',
  CORE_RELOAD: 'core:reload',
  CORE_STATUS_CHANGED: 'core:statusChanged',

  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_SET_MODE: 'settings:setMode',
  SETTINGS_SET_SYSPROXY: 'settings:setSystemProxy',
  SETTINGS_SET_TUN: 'settings:setTun',
  SETTINGS_CHANGED: 'settings:changed',

  PROFILES_LIST: 'profiles:list',
  PROFILES_IMPORT_URL: 'profiles:importUrl',
  PROFILES_IMPORT_FILE: 'profiles:importFile',
  PROFILES_REFRESH: 'profiles:refresh',
  PROFILES_DELETE: 'profiles:delete',
  PROFILES_ACTIVATE: 'profiles:activate',
  PROFILES_PREVIEW_RUNTIME: 'profiles:previewRuntime',

  PROXIES_GET: 'proxies:get',
  PROXIES_SELECT: 'proxies:select',
  PROXIES_TEST_DELAY: 'proxies:testDelay',
  PROXIES_TEST_GROUP_DELAY: 'proxies:testGroupDelay',

  DIAG_RUN_FULL: 'diagnostics:runFull',
  DIAG_PROBE_NODES: 'diagnostics:probeNodes',
  DIAG_NODE_PROBE_PROGRESS: 'diagnostics:nodeProbeProgress',
  DIAG_APPLY_FIX: 'diagnostics:applyFix',

  CONNECTIONS_GET: 'connections:get',
  CONNECTIONS_CLOSE: 'connections:close',
  CONNECTIONS_CLOSE_ALL: 'connections:closeAll',
  CONNECTIONS_UPDATE: 'connections:update',

  LOGS_GET_HISTORY: 'logs:getHistory',
  LOGS_CLEAR: 'logs:clear',
  LOGS_ENTRY: 'logs:entry',

  TRAFFIC_UPDATE: 'traffic:update',

  PLATFORM_GET_ELEVATION: 'platform:getElevation',
  PLATFORM_INSTALL_TASK: 'platform:installElevationTask',
  PLATFORM_UNINSTALL_TASK: 'platform:uninstallElevationTask',
  PLATFORM_GET_SYSPROXY: 'platform:getSystemProxy',

  DIALOG_PICK_YAML: 'dialog:pickYaml',
  DIALOG_PICK_CORE: 'dialog:pickCore',

  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE_TOGGLE: 'window:maximizeToggle',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:isMaximized',
  WINDOW_MAXIMIZED_CHANGED: 'window:maximizedChanged'
} as const

export interface TsClashApi {
  getState: () => Promise<AppBootstrapState>

  getCoreStatus: () => Promise<CoreStatus>
  startCore: () => Promise<CoreStatus>
  stopCore: () => Promise<CoreStatus>
  restartCore: () => Promise<CoreStatus>
  reloadCore: () => Promise<CoreStatus>

  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>
  setMode: (mode: ProxyMode) => Promise<AppSettings>
  setSystemProxy: (enabled: boolean) => Promise<SystemProxyStatus>
  setTun: (enabled: boolean) => Promise<CoreStatus>

  listProfiles: () => Promise<ProfileItem[]>
  importProfileUrl: (url: string, name?: string) => Promise<ProfileItem>
  importProfileFile: (filePath: string, name?: string) => Promise<ProfileItem>
  refreshProfile: (id: string) => Promise<ProfileItem>
  deleteProfile: (id: string) => Promise<void>
  activateProfile: (id: string) => Promise<CoreStatus>
  previewRuntimeConfig: (profileId?: string) => Promise<RuntimeConfigPreview>

  getProxies: () => Promise<ProxiesPayload>
  selectProxy: (groupName: string, proxyName: string) => Promise<void>
  testProxyDelay: (proxyName: string) => Promise<number>
  testGroupDelay: (groupName: string) => Promise<Record<string, number>>

  runFullDiagnostics: () => Promise<AiDiagnosticReport>
  probeNodesForGoogleAi: (nodeNames: string[]) => Promise<AiUnlockResult[]>
  applyDiagnosticFix: (action: string) => Promise<void>

  getConnections: () => Promise<ConnectionsSnapshot>
  closeConnection: (id: string) => Promise<void>
  closeAllConnections: () => Promise<void>

  getLogHistory: () => Promise<LogEntry[]>
  clearLogs: () => Promise<void>

  getElevationStatus: () => Promise<ElevationStatus>
  installElevationTask: () => Promise<ElevationStatus>
  uninstallElevationTask: () => Promise<ElevationStatus>
  getSystemProxyStatus: () => Promise<SystemProxyStatus>

  pickYamlFile: () => Promise<string | null>
  pickCoreExecutable: () => Promise<string | null>

  minimizeWindow: () => Promise<void>
  toggleMaximizeWindow: () => Promise<boolean>
  closeWindow: () => Promise<void>
  isWindowMaximized: () => Promise<boolean>

  onCoreStatusChanged: (cb: (status: CoreStatus) => void) => () => void
  onSettingsChanged: (cb: (settings: AppSettings) => void) => () => void
  onTrafficUpdate: (cb: (tick: TrafficTick) => void) => () => void
  onConnectionsUpdate: (cb: (snap: ConnectionsSnapshot) => void) => () => void
  onLogEntry: (cb: (entry: LogEntry) => void) => () => void
  onNodeProbeProgress: (cb: (progress: NodeProbeProgress) => void) => () => void
  onWindowMaximizedChanged: (cb: (maximized: boolean) => void) => () => void
}
