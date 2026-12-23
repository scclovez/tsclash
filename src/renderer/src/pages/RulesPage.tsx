import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { FileText, RefreshCw, Search } from 'lucide-react'
import type { CoreStatus, RuleItem } from '@shared/types'

interface RulesPageProps {
  coreStatus: CoreStatus
}

const RULE_TYPE_FILTERS = ['all', 'DomainSuffix', 'Domain', 'GeoIP', 'IPCIDR', 'Logic', 'Match']
const PAGE_SIZE = 100

export const RulesPage: React.FC<RulesPageProps> = ({ coreStatus }) => {
  const [rules, setRules] = useState<RuleItem[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const loadRules = useCallback(async () => {
    if (!coreStatus.running) {
      setRules([])
      return
    }
    setLoading(true)
    try {
      const list = await window.tsclash.getRules()
      setRules(list)
    } catch {
      setRules([])
    } finally {
      setLoading(false)
    }
  }, [coreStatus.running])

  useEffect(() => {
    void loadRules()
  }, [loadRules])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rules.filter((r) => {
      if (typeFilter !== 'all' && r.type.toLowerCase() !== typeFilter.toLowerCase()) return false
      if (
        q &&
        !r.payload.toLowerCase().includes(q) &&
        !r.proxy.toLowerCase().includes(q) &&
        !r.type.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [rules, typeFilter, search])

  const displayed = filtered.slice(0, visibleCount)

  if (!coreStatus.running) {
    return (
      <div className="m3-card flex h-72 flex-col items-center justify-center p-8 text-center">
        <FileText className="mb-3 h-8 w-8" style={{ color: 'var(--m3-text-3)' }} />
        <p className="text-base font-medium" style={{ color: 'var(--m3-text)' }}>
          内核尚未运行
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--m3-text-3)' }}>
          启动内核后即可查看当前生效的分流规则
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--m3-text)' }}>
            规则
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--m3-text-3)' }}>
            共 {rules.length} 条生效规则 · 当前匹配 {filtered.length} 条
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRules()}
          disabled={loading}
          className="m3-btn-outlined text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新规则
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[200px] max-w-sm flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--m3-text-3)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setVisibleCount(PAGE_SIZE)
            }}
            placeholder="搜索规则域名 / 策略组..."
            className="m3-input w-full py-1.5 pl-9 pr-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {RULE_TYPE_FILTERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTypeFilter(t)
                setVisibleCount(PAGE_SIZE)
              }}
              className={
                typeFilter === t
                  ? 'm3-btn-tonal px-2.5 py-1 text-[11px]'
                  : 'm3-btn-outlined px-2.5 py-1 text-[11px]'
              }
            >
              {t === 'all' ? '全部' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="m3-card flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead
            className="sticky top-0"
            style={{
              backgroundColor: 'var(--m3-surface-2)',
              borderBottom: '1px solid var(--m3-border)',
              color: 'var(--m3-text-2)'
            }}
          >
            <tr>
              <th className="w-14 px-4 py-2.5 font-medium">#</th>
              <th className="w-36 px-3 py-2.5 font-medium">类型</th>
              <th className="px-3 py-2.5 font-medium">匹配内容</th>
              <th className="w-44 px-4 py-2.5 font-medium">目标策略</th>
            </tr>
          </thead>
          <tbody>
            {displayed.map((rule, idx) => (
              <tr
                key={`${rule.type}-${rule.payload}-${idx}`}
                style={{ borderBottom: '1px solid var(--m3-border)' }}
              >
                <td className="px-4 py-2 font-mono" style={{ color: 'var(--m3-text-3)' }}>
                  {idx + 1}
                </td>
                <td className="px-3 py-2">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                    style={{ backgroundColor: 'var(--m3-surface-2)', color: 'var(--m3-text-2)' }}
                  >
                    {rule.type}
                  </span>
                </td>
                <td className="max-w-[380px] truncate px-3 py-2 font-mono" style={{ color: 'var(--m3-text)' }} title={rule.payload}>
                  {rule.payload || '-'}
                </td>
                <td className="px-4 py-2 font-medium" style={{ color: 'var(--m3-primary)' }}>
                  {rule.proxy}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length > visibleCount && (
          <div className="p-3 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="m3-btn-tonal text-xs"
            >
              加载更多 ({displayed.length} / {filtered.length})
            </button>
          </div>
        )}

        {displayed.length === 0 && (
          <div className="p-10 text-center text-sm" style={{ color: 'var(--m3-text-3)' }}>
            没有匹配的规则
          </div>
        )}
      </div>
    </div>
  )
}
