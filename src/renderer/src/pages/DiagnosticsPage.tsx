import React from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle
} from 'lucide-react'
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Google AI 体检中心</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            逐层排查内核、流量接管、IPv6 直连泄漏、出口地区与 Gemini / AI Studio 真实可达性
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRunDiagnostics()}
          disabled={running}
          className="btn-emerald px-5 py-2.5 text-sm"
        >
          <Sparkles className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />
          {running ? '正在全链路体检...' : '一键开始 Google AI 体检'}
        </button>
      </div>

      {/* Summary Banner */}
      {report && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
            report.overall === 'pass'
              ? 'border-emerald-500/35 bg-emerald-500/10'
              : report.overall === 'warn'
                ? 'border-amber-500/35 bg-amber-500/10'
                : 'border-rose-500/35 bg-rose-500/10'
          }`}
        >
          <div className="flex items-center gap-3">
            {report.overall === 'pass' ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-400" />
            ) : report.overall === 'warn' ? (
              <AlertTriangle className="h-7 w-7 text-amber-400" />
            ) : (
              <XCircle className="h-7 w-7 text-rose-400" />
            )}
            <div>
              <div className="text-sm font-semibold text-slate-100">
                {report.overall === 'pass'
                  ? '全链路通过：Google AI 代理环境健康'
                  : report.overall === 'warn'
                    ? '存在潜在风险：建议按下方提示一键修复'
                    : '检测到阻断项：Google AI 当前可能无法使用'}
              </div>
              <div className="mt-0.5 text-xs text-slate-300">
                检测时间：{new Date(report.checkedAt).toLocaleTimeString('zh-CN')}
                {report.exitIp ? ` · 出口 ${report.exitIp}` : ''}
                {report.exitCountry ? ` (${report.exitCountry})` : ''}
                {report.ipv6LeakDetected ? ' · 检测到直连 IPv6' : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Diagnostic Items */}
      {report ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {report.items.map((item) => (
            <div
              key={item.id}
              className={`card flex flex-col justify-between p-4 ${
                item.status === 'fail'
                  ? 'border-rose-500/40'
                  : item.status === 'warn'
                    ? 'border-amber-500/35'
                    : 'border-surface-700/80'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.status === 'pass' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : item.status === 'warn' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <span className="text-sm font-medium text-slate-100">{item.title}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      item.status === 'pass'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : item.status === 'warn'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {item.status === 'pass' ? '正常' : item.status === 'warn' ? '警告' : '异常'}
                  </span>
                </div>
                <div className="mt-2 text-xs font-medium text-slate-200">{item.summary}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{item.detail}</p>
              </div>

              {item.fixAction && (
                <div className="mt-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void onApplyFix(item.fixAction!)}
                    className="btn-secondary px-3 py-1.5 text-xs text-indigo-300 hover:border-indigo-400/40"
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
        <div className="card flex flex-col items-center justify-center p-12 text-center">
          <div className="rounded-2xl bg-indigo-500/15 p-4 text-indigo-400">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-base font-medium text-slate-100">尚未执行体检</h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
            点击右上角「一键开始 Google AI 体检」，即可一次性检测系统代理/TUN、IPv6 直连泄漏、QUIC 阻断状态、出口 IP 地区以及 Gemini 网页版与 API 的真实可用性。
          </p>
        </div>
      )}
    </div>
  )
}
