import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type TsClashApi } from '@shared/ipc'
import type {
  AppSettings,
  ConnectionsSnapshot,
  CoreStatus,
  LogEntry,
  MemoryTick,
  NodeProbeProgress,
  TrafficTick
} from '@shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: TsClashApi = {
  getState: () => ipcRenderer.invoke(IPC.APP_GET_STATE),
  openDataDir: () => ipcRenderer.invoke(IPC.APP_OPEN_DATA_DIR),

  getCoreStatus: () => ipcRenderer.invoke(IPC.CORE_GET_STATUS),
  startCore: () => ipcRenderer.invoke(IPC.CORE_START),
  stopCore: () => ipcRenderer.invoke(IPC.CORE_STOP),
  restartCore: () => ipcRenderer.invoke(IPC.CORE_RESTART),
  reloadCore: () => ipcRenderer.invoke(IPC.CORE_RELOAD),
  getRules: () => ipcRenderer.invoke(IPC.CORE_GET_RULES),
  flushFakeIpCache: () => ipcRenderer.invoke(IPC.CORE_FLUSH_FAKEIP),
  updateGeoDatabases: () => ipcRenderer.invoke(IPC.CORE_UPDATE_GEO),

  updateSettings: (partial) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, partial),
  setMode: (mode) => ipcRenderer.invoke(IPC.SETTINGS_SET_MODE, mode),
  setSystemProxy: (enabled) => ipcRenderer.invoke(IPC.SETTINGS_SET_SYSPROXY, enabled),
  setTun: (enabled) => ipcRenderer.invoke(IPC.SETTINGS_SET_TUN, enabled),

  listProfiles: () => ipcRenderer.invoke(IPC.PROFILES_LIST),
  importProfileUrl: (url, name) => ipcRenderer.invoke(IPC.PROFILES_IMPORT_URL, url, name),
  importProfileFile: (filePath, name) => ipcRenderer.invoke(IPC.PROFILES_IMPORT_FILE, filePath, name),
  importProfileText: (content, name) => ipcRenderer.invoke(IPC.PROFILES_IMPORT_TEXT, content, name),
  updateProfileMeta: (id, meta) => ipcRenderer.invoke(IPC.PROFILES_UPDATE_META, id, meta),
  readProfileRaw: (id) => ipcRenderer.invoke(IPC.PROFILES_READ_RAW, id),
  saveProfileRaw: (id, content) => ipcRenderer.invoke(IPC.PROFILES_SAVE_RAW, id, content),
  refreshProfile: (id) => ipcRenderer.invoke(IPC.PROFILES_REFRESH, id),
  deleteProfile: (id) => ipcRenderer.invoke(IPC.PROFILES_DELETE, id),
  activateProfile: (id) => ipcRenderer.invoke(IPC.PROFILES_ACTIVATE, id),
  previewRuntimeConfig: (profileId) => ipcRenderer.invoke(IPC.PROFILES_PREVIEW_RUNTIME, profileId),

  getProxies: () => ipcRenderer.invoke(IPC.PROXIES_GET),
  selectProxy: (groupName, proxyName) =>
    ipcRenderer.invoke(IPC.PROXIES_SELECT, groupName, proxyName),
  testProxyDelay: (proxyName) => ipcRenderer.invoke(IPC.PROXIES_TEST_DELAY, proxyName),
  testGroupDelay: (groupName) => ipcRenderer.invoke(IPC.PROXIES_TEST_GROUP_DELAY, groupName),

  runFullDiagnostics: () => ipcRenderer.invoke(IPC.DIAG_RUN_FULL),
  checkNetworkIp: () => ipcRenderer.invoke(IPC.DIAG_CHECK_NETWORK_IP),
  probeNodesForGoogleAi: (nodeNames) => ipcRenderer.invoke(IPC.DIAG_PROBE_NODES, nodeNames),
  applyDiagnosticFix: (action) => ipcRenderer.invoke(IPC.DIAG_APPLY_FIX, action),

  getConnections: () => ipcRenderer.invoke(IPC.CONNECTIONS_GET),
  closeConnection: (id) => ipcRenderer.invoke(IPC.CONNECTIONS_CLOSE, id),
  closeAllConnections: () => ipcRenderer.invoke(IPC.CONNECTIONS_CLOSE_ALL),

  getLogHistory: () => ipcRenderer.invoke(IPC.LOGS_GET_HISTORY),
  clearLogs: () => ipcRenderer.invoke(IPC.LOGS_CLEAR),

  getElevationStatus: () => ipcRenderer.invoke(IPC.PLATFORM_GET_ELEVATION),
  installElevationTask: () => ipcRenderer.invoke(IPC.PLATFORM_INSTALL_TASK),
  uninstallElevationTask: () => ipcRenderer.invoke(IPC.PLATFORM_UNINSTALL_TASK),
  getSystemProxyStatus: () => ipcRenderer.invoke(IPC.PLATFORM_GET_SYSPROXY),

  pickYamlFile: () => ipcRenderer.invoke(IPC.DIALOG_PICK_YAML),
  pickCoreExecutable: () => ipcRenderer.invoke(IPC.DIALOG_PICK_CORE),

  minimizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE_TOGGLE),
  closeWindow: () => ipcRenderer.invoke(IPC.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),

  onCoreStatusChanged: (cb) => subscribe<CoreStatus>(IPC.CORE_STATUS_CHANGED, cb),
  onSettingsChanged: (cb) => subscribe<AppSettings>(IPC.SETTINGS_CHANGED, cb),
  onTrafficUpdate: (cb) => subscribe<TrafficTick>(IPC.TRAFFIC_UPDATE, cb),
  onMemoryUpdate: (cb) => subscribe<MemoryTick>(IPC.CORE_MEMORY_UPDATE, cb),
  onConnectionsUpdate: (cb) => subscribe<ConnectionsSnapshot>(IPC.CONNECTIONS_UPDATE, cb),
  onLogEntry: (cb) => subscribe<LogEntry>(IPC.LOGS_ENTRY, cb),
  onNodeProbeProgress: (cb) => subscribe<NodeProbeProgress>(IPC.DIAG_NODE_PROBE_PROGRESS, cb),
  onWindowMaximizedChanged: (cb) => subscribe<boolean>(IPC.WINDOW_MAXIMIZED_CHANGED, cb)
}

contextBridge.exposeInMainWorld('tsclash', api)
