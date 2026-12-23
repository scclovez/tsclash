export type ProxyMode = 'rule' | 'global' | 'direct'

export type LogLevel = 'silent' | 'error' | 'warning' | 'info' | 'debug'

export type ThemeMode = 'system' | 'light' | 'dark'

export type AccentColor = 'blue' | 'indigo' | 'emerald' | 'violet' | 'rose' | 'amber'

export type ProxySortMode = 'default' | 'delay' | 'name'

export type ProxyColumns = 2 | 3

export interface HardeningConfig {
  /** Create and pin a dedicated Google AI select group */
  enableGoogleAiGroup: boolean
  /** Route core Google domains (accounts/googleapis/gstatic/etc.) to the Google AI group for session consistency */
  routeAllGoogleToAiGroup: boolean
  /** Exclude HK/MO/CN/RU/etc. restricted regions from Google AI group by default */
  excludeRestrictedAiRegions: boolean
  /** Reject UDP 443 (QUIC/HTTP3) to force browsers onto reliable TCP proxy tunnels */
  blockQuic: boolean
  /** Inject fake-ip DNS with respect-rules and anti-pollution nameservers */
  takeoverDns: boolean
  /** Enable TLS/HTTP/QUIC domain sniffing for pure-IP connections */
  enableSniffer: boolean
  /** Disable IPv6 in mihomo core to prevent direct ISP IPv6 leaks */
  blockIpv6Leak: boolean
}

export interface AppSettings {
  mixedPort: number
  controllerPort: number
  probePort: number
  controllerSecret: string
  allowLan: boolean
  mode: ProxyMode
  logLevel: LogLevel
  systemProxyEnabled: boolean
  tunEnabled: boolean
  autoStart: boolean
  closeToTray: boolean
  customCorePath: string
  activeProfileId: string | null
  themeMode: ThemeMode
  accentColor: AccentColor
  proxySortMode: ProxySortMode
  proxyColumns: ProxyColumns
  customRules: string[]
  systemProxyBypass: string
  hardening: HardeningConfig
}

export interface ProfileSubscriptionInfo {
  upload: number
  download: number
  total: number
  expire?: number
}

export interface ProfileItem {
  id: string
  name: string
  sourceType: 'url' | 'local'
  url?: string
  updatedAt: number
  nodeCount: number
  subscriptionInfo?: ProfileSubscriptionInfo
}

export interface CoreStatus {
  running: boolean
  elevated: boolean
  tunActive: boolean
  version: string
  corePath: string
  coreFound: boolean
  error?: string
  pid?: number
}

export interface ElevationStatus {
  taskInstalled: boolean
  isProcessElevated: boolean
  supported: boolean
}

export interface SystemProxyStatus {
  enabled: boolean
  server: string
}

export interface DelayHistoryItem {
  time: string
  delay: number
}

export interface ProxyNode {
  name: string
  type: string
  alive: boolean
  delay?: number
  history?: DelayHistoryItem[]
  udp?: boolean
}

export interface ProxyGroup {
  name: string
  type: string
  now: string
  all: string[]
  hidden?: boolean
}

export interface ProxiesPayload {
  groups: ProxyGroup[]
  nodes: Record<string, ProxyNode>
}

export type AiUnlockStatus = 'unlocked' | 'blocked' | 'error' | 'testing' | 'unknown'

export interface AiUnlockResult {
  nodeName: string
  status: AiUnlockStatus
  latencyMs?: number
  detail: string
  checkedAt: number
}

export type FixAction =
  | 'enable-quic-block'
  | 'enable-ipv6-block'
  | 'enable-hardening'
  | 'enable-sysproxy'
  | 'open-proxies'
  | 'start-core'

export interface DiagnosticItem {
  id: string
  title: string
  status: 'pass' | 'warn' | 'fail'
  summary: string
  detail: string
  fixAction?: FixAction
}

export interface AiDiagnosticReport {
  checkedAt: number
  overall: 'pass' | 'warn' | 'fail'
  exitIp?: string
  exitCountry?: string
  ipv6LeakDetected: boolean
  items: DiagnosticItem[]
}

export interface TrafficTick {
  up: number
  down: number
  timestamp: number
}

export interface MemoryTick {
  inuse: number
  oslimit: number
}

export interface RuleItem {
  type: string
  payload: string
  proxy: string
  size?: number
}

export interface NetworkIpInfo {
  ip: string
  countryCode: string
  country: string
  isp: string
  latencyMs: number
  checkedAt: number
}

export interface ConnectionMetadata {
  network: string
  type: string
  sourceIP: string
  destinationIP: string
  sourcePort: string
  destinationPort: string
  host: string
  dnsMode: string
  process?: string
  processPath?: string
}

export interface ConnectionItem {
  id: string
  metadata: ConnectionMetadata
  upload: number
  download: number
  start: string
  chains: string[]
  rule: string
  rulePayload: string
}

export interface ConnectionsSnapshot {
  downloadTotal: number
  uploadTotal: number
  connections: ConnectionItem[]
}

export interface LogEntry {
  type: string
  payload: string
  timestamp: number
}

export interface RuntimeConfigPreview {
  yaml: string
  appliedHardening: string[]
  googleAiNodeCount: number
  warnings: string[]
}

export interface AppBootstrapState {
  settings: AppSettings
  profiles: ProfileItem[]
  coreStatus: CoreStatus
  elevationStatus: ElevationStatus
  systemProxyStatus: SystemProxyStatus
  lanIps: string[]
}

export interface NodeProbeProgress {
  done: number
  total: number
  result: AiUnlockResult
  finished: boolean
}
