import React from 'react'
import { AlertTriangle, CheckCircle2, ShieldCheck, Sparkles, Wrench, XCircle } from 'lucide-react'
import type { AiDiagnosticReport, FixAction } from '@shared/types'

interface DiagnosticsPageProps {
  report: AiDiagnosticReport | null
  running: boolean
  onRunDiagnostics: () => Promise<void>
  onApplyFix: (action: FixAction) => Promise<void>
}

const FIX_LABELS: Record<FixAction, string> = {
  'start-core': '启动内核',
  'enable-sysproxy': '开启系统代理',
  'enable-quic-block': '开启 QUIC 阻断',
  'enable-ipv6-block': '开启 IPv6 防泄漏',
  'enable-hardening': '一键启用全部防护',
  'open-proxies': '前往切换节点'
}

export const DiagnosticsPage: React.FC<DiagnosticsPageProps> = ({
  report,
  running,
  onRunDiagnostics,
  onApplyFix
}) => {
  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
            Google AI 体检中心
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            逐层排查内核、流量接管、IPv6 直连泄漏、出口地区与 Gemini / AI Studio 真实连通性
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRunDiagnostics()}
          disabled={running}
          className="m3-btn-filled px-5 py-2.5 text-sm"
        >
          <Sparkles className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />
          {running ? '正在全链路体检...' : '一键开始体检'}
        </button>
      </div>

      {report && (
        <div
          className="m3-card flex flex-wrap items-center justify-between gap-4 p-4"
          style={{
            borderColor:
              report.overall === 'pass'
                ? 'rgba(16, 185, 129, 0.4)'
                : report.overall === 'warn'
                  ? 'rgba(245, 158, 11, 0.4)'
                  : 'rgba(244, 63, 94, 0.4)'
          }}
        >
          <div className="flex items-center gap-3">
            {report.overall === 'pass' ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-500" />
            ) : report.overall === 'warn' ? (
              <AlertTriangle className="h-7 w-7 text-amber-500" />
            ) : (
              <XCircle className="h-7 w-7 text-rose-500" />
            )}
            <div>
              <div className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                {report.overall === 'pass'
                  ? '全链路通过：Google AI 代理环境健康'
                  : report.overall === 'warn'
                    ? '存在潜在风险：建议按下方提示修复'
                    : '检测到阻断项：Google AI 当前不可用'}
              </div>
              <div className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-2)' }}>
                {new Date(report.checkedAt).toLocaleTimeString('zh-CN')}
                {report.exitIp ? ` · 出口 ${report.exitIp}` : ''}
                {report.exitCountry ? ` (${report.exitCountry})` : ''}
                {report.ipv6LeakDetected ? ' · 检测到直连 IPv6' : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {report ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {report.items.map((item) => (
            <div key={item.id} className="m3-card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.status === 'pass' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : item.status === 'warn' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    <span className="text-sm font-semibold" style={{ color: 'var(--m3-text)' }}>
                      {item.title}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      item.status === 'pass'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : item.status === 'warn'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    {item.status === 'pass' ? '正常' : item.status === 'warn' ? '警告' : '异常'}
                  </span>
                </div>
                <div className="mt-2 text-xs font-medium" style={{ color: 'var(--m3-text)' }}>
                  {item.summary}
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--m3-text-2)' }}>
                  {item.detail}
                </p>
              </div>

              {item.fixAction && (
                <div className="mt-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void onApplyFix(item.fixAction!)}
                    className="m3-btn-tonal px-3 py-1 text-xs"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    {FIX_LABELS[item.fixAction]}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="m3-card flex flex-col items-center justify-center p-12 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)'
            }}
          >
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold" style={{ color: 'var(--m3-text)' }}>
            尚未执行体检
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed" style={{ color: 'var(--m3-text-2)' }}>
            点击右上角「一键开始体检」，一次性检测系统代理/TUN、IPv6 泄漏、出口地区以及 Gemini 网页版、AI Studio 与 Gemini API 的真实可用性。
          </p>
        </div>
      )}
    </div>
  )
}
