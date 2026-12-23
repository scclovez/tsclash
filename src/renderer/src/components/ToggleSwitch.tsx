import React from 'react'

interface ToggleSwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  size?: 'sm' | 'md'
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  size = 'md'
}) => {
  const track = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'
  const thumb = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5 h-[18px] w-[18px]'
  const shift = size === 'sm' ? (checked ? 'translate-x-4' : 'translate-x-1') : checked ? 'translate-x-5' : 'translate-x-1'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${track} ${
        checked ? 'bg-emerald-500' : 'bg-surface-600'
      }`}
    >
      <span
        className={`inline-block transform rounded-full bg-white shadow transition-transform ${thumb} ${shift}`}
      />
    </button>
  )
}
