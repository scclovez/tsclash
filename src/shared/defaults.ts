import type { AppSettings, HardeningConfig } from './types'

export const GOOGLE_AI_GROUP_NAME = '🤖 Google AI'
export const GOOGLE_AI_AUTO_GROUP_NAME = '⚡ AI 自动优选'
export const PROBE_GROUP_NAME = '__tsclash_probe__'
export const PROBE_LISTENER_NAME = 'tsclash-probe'

export const GOOGLE_AI_DOMAINS = [
  'gemini.google.com',
  'aistudio.google.com',
  'ai.studio',
  'generativelanguage.googleapis.com',
  'alkalimakersuite-pa.clients6.google.com',
  'aisandbox-pa.googleapis.com',
  'proactivebackend-pa.googleapis.com',
  'geller-pa.googleapis.com',
  'waa-pa.googleapis.com',
  'makersuite.google.com',
  'notebooklm.google.com',
  'notebooklm.google',
  'labs.google',
  'labs.google.com',
  'deepmind.com',
  'deepmind.google',
  'ai.google.dev',
  'jules.google.com',
  'opal.google',
  'antigravity.google',
  'cloudcode-pa.googleapis.com',
  'daily-cloudcode-pa.sandbox.googleapis.com',
  'cloudaicompanion.googleapis.com',
  'o.pki.goog',
  'pki.goog'
]

export const GOOGLE_CORE_DOMAINS = [
  'google.com',
  'googleapis.com',
  'googleapis.cn',
  'gstatic.com',
  'googleusercontent.com',
  'googlevideo.com',
  'accounts.google.com',
  'g.co',
  'ggpht.com',
  'gvt1.com',
  'gvt2.com',
  'withgoogle.com',
  'recaptcha.net'
]

export const AI_PREFERRED_NODE_REGEX =
  /\b(GPT|AI|Gemini|OpenAI|ChatGPT)\b|解锁|原生|住宅|家宽/i

export const PREFERRED_AI_REGION_REGEX =
  /(^|[\s\-_[\]()|])(US|USA|SG|SGP|JP|JPN|TW|TWN|UK|GBR|CA|CAN|DE|DEU|KR|KOR)([\s\-_[\]()|]|$)|美国|美國|新加坡|狮城|日本|东京|大阪|台湾|台灣|英国|英國|加拿大|德国|德國|韩国|韓國/i

export const RESTRICTED_AI_REGION_REGEX =
  /(^|[\s\-_[\]()|])(HK|Hong\s*Kong|HKG|MO|Macau|Macao|CN|China|CHN|RU|Russia|BY|Belarus)([\s\-_[\]()|]|$)|香港|澳门|澳門|中国|中國|内地|俄罗斯|俄羅斯|白俄/i

export const INFO_NODE_REGEX =
  /过滤掉|条线路|线路数|剩余|剩餘|到期|套餐|官网|官網|重置|群组|群組|频道|頻道|地址|防失联|失联|通知|公告|更新|维护|客服|网址|教程|使用说明|节点数|过期|過期|expire|traffic|notice|website|telegram|filter/i

export const RESTRICTED_COUNTRY_CODES = new Set([
  'HK',
  'MO',
  'CN',
  'RU',
  'BY',
  'KP',
  'IR',
  'SY',
  'CU'
])

export const FAKE_IP_FILTERS = [
  '*.lan',
  '*.local',
  '*.localdomain',
  'localhost.ptlogin2.qq.com',
  '+.msftconnecttest.com',
  '+.msftncsi.com',
  'time.*.com',
  'time.*.gov',
  'time.*.edu.cn',
  'time.*.apple.com',
  'ntp.*.com',
  '*.ntp.org.cn',
  '+.pool.ntp.org',
  '+.stun.*.*',
  '+.stun.*.*.*',
  'lens.l.google.com',
  'stun.l.google.com',
  '+.srv.nintendo.net',
  '+.stun.playstation.net',
  'xbox.*.microsoft.com',
  '*.mcdn.bilivideo.cn',
  'WORKGROUP'
]

export const CN_DNS_FALLBACK_DOMAINS = [
  '+.cn',
  '+.qq.com',
  '+.weixin.qq.com',
  '+.taobao.com',
  '+.tmall.com',
  '+.jd.com',
  '+.baidu.com',
  '+.bilibili.com',
  '+.zhihu.com',
  '+.163.com',
  '+.126.com',
  '+.aliyun.com',
  '+.aliyuncs.com',
  '+.tencent.com',
  '+.douyin.com',
  '+.bytedance.com',
  '+.meituan.com',
  '+.xiaomi.com',
  '+.mi.com',
  '+.apple.com',
  '+.icloud.com'
]

export const WINDOWS_PROXY_BYPASS =
  'localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*;<local>'

export const DEFAULT_HARDENING: HardeningConfig = {
  enableGoogleAiGroup: true,
  routeAllGoogleToAiGroup: true,
  excludeRestrictedAiRegions: true,
  blockQuic: true,
  takeoverDns: true,
  enableSniffer: true,
  blockIpv6Leak: true
}

export const DEFAULT_SETTINGS: AppSettings = {
  mixedPort: 7897,
  controllerPort: 19090,
  probePort: 17899,
  controllerSecret: '',
  allowLan: false,
  mode: 'rule',
  logLevel: 'info',
  systemProxyEnabled: false,
  tunEnabled: false,
  autoStart: false,
  closeToTray: true,
  customCorePath: '',
  activeProfileId: null,
  themeMode: 'system',
  accentColor: 'blue',
  proxySortMode: 'default',
  proxyColumns: 3,
  customRules: [],
  systemProxyBypass: WINDOWS_PROXY_BYPASS,
  hardening: { ...DEFAULT_HARDENING }
}

export const DEFAULT_DELAY_TEST_URL = 'https://www.gstatic.com/generate_204'
export const DEFAULT_DELAY_TIMEOUT_MS = 5000
