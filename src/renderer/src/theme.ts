import type { AccentColor, ThemeMode } from '@shared/types'

export interface AccentOption {
  id: AccentColor
  label: string
  swatch: string
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'blue', label: '天空蓝', swatch: '#2563eb' },
  { id: 'indigo', label: '靛青', swatch: '#4f46e5' },
  { id: 'emerald', label: '翡翠绿', swatch: '#059669' },
  { id: 'violet', label: '紫罗兰', swatch: '#7c3aed' },
  { id: 'rose', label: '玫瑰粉', swatch: '#e11d48' },
  { id: 'amber', label: '琥珀橙', swatch: '#d97706' }
]

export function resolveEffectiveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'dark'
}

export function applyTheme(mode: ThemeMode, accent: AccentColor): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(mode)
  const root = document.documentElement
  root.setAttribute('data-theme', effective)
  root.setAttribute('data-accent', accent)
  root.classList.toggle('dark', effective === 'dark')
  return effective
}
