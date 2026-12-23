import WebSocket from 'ws'
import type { ConnectionsSnapshot, LogEntry, TrafficTick } from '@shared/types'

const MAX_LOG_HISTORY = 500

export interface StreamHandlers {
  onTraffic: (tick: TrafficTick) => void
  onConnections: (snap: ConnectionsSnapshot) => void
  onLog: (entry: LogEntry) => void
}

export class StreamHub {
  private sockets: {
    traffic?: WebSocket
    connections?: WebSocket
    logs?: WebSocket
  } = {}
  private timers: Record<string, NodeJS.Timeout | undefined> = {}
  private running = false
  private logHistory: LogEntry[] = []
  private retryCounts: Record<string, number> = {}

  constructor(
    private readonly getEndpoint: () => { port: number; secret: string; logLevel: string },
    private readonly handlers: StreamHandlers
  ) {}

  start(): void {
    if (this.running) return
    this.running = true
    this.connect('traffic')
    this.connect('connections')
    this.connect('logs')
  }

  stop(): void {
    this.running = false
    for (const key of Object.keys(this.timers)) {
      const t = this.timers[key]
      if (t) clearTimeout(t)
      delete this.timers[key]
    }
    this.closeSocket('traffic')
    this.closeSocket('connections')
    this.closeSocket('logs')
    this.retryCounts = {}
  }

  restart(): void {
    this.stop()
    this.start()
  }

  getLogHistory(): LogEntry[] {
    return this.logHistory.slice()
  }

  clearLogs(): void {
    this.logHistory = []
  }

  private closeSocket(name: 'traffic' | 'connections' | 'logs'): void {
    const ws = this.sockets[name]
    if (ws) {
      ws.removeAllListeners()
      ws.terminate()
      delete this.sockets[name]
    }
  }

  private scheduleReconnect(name: 'traffic' | 'connections' | 'logs'): void {
    if (!this.running) return
    const existing = this.timers[name]
    if (existing) clearTimeout(existing)

    const attempts = (this.retryCounts[name] ?? 0) + 1
    this.retryCounts[name] = attempts
    const delay = Math.min(1000 * Math.pow(1.5, Math.min(attempts, 6)), 8000)
    this.timers[name] = setTimeout(() => {
      this.connect(name)
    }, delay)
  }

  private connect(name: 'traffic' | 'connections' | 'logs'): void {
    if (!this.running) return
    this.closeSocket(name)

    const { port, secret, logLevel } = this.getEndpoint()
    const path =
      name === 'logs' ? `/logs?level=${encodeURIComponent(logLevel || 'info')}` : `/${name}`
    const params = secret ? `${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(secret)}` : ''
    const url = `ws://127.0.0.1:${port}${path}${params}`

    try {
      const ws = new WebSocket(url)
      this.sockets[name] = ws

      ws.on('open', () => {
        this.retryCounts[name] = 0
      })

      ws.on('message', (raw) => {
        try {
          const data = JSON.parse(raw.toString()) as Record<string, unknown>
          if (name === 'traffic') {
            this.handlers.onTraffic({
              up: Number(data.up ?? 0),
              down: Number(data.down ?? 0),
              timestamp: Date.now()
            })
          } else if (name === 'connections') {
            this.handlers.onConnections({
              downloadTotal: Number(data.downloadTotal ?? 0),
              uploadTotal: Number(data.uploadTotal ?? 0),
              connections: Array.isArray(data.connections) ? (data.connections as ConnectionsSnapshot['connections']) : []
            })
          } else if (name === 'logs') {
            const entry: LogEntry = {
              type: String(data.type ?? 'info'),
              payload: String(data.payload ?? ''),
              timestamp: Date.now()
            }
            this.logHistory.push(entry)
            if (this.logHistory.length > MAX_LOG_HISTORY) {
              this.logHistory.splice(0, this.logHistory.length - MAX_LOG_HISTORY)
            }
            this.handlers.onLog(entry)
          }
        } catch {
          // ignore malformed frames
        }
      })

      ws.on('close', () => {
        if (this.sockets[name] === ws) {
          delete this.sockets[name]
        }
        this.scheduleReconnect(name)
      })

      ws.on('error', () => {
        ws.close()
      })
    } catch {
      this.scheduleReconnect(name)
    }
  }
}
