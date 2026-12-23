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
  const track = size === 'sm' ? 'h-6 w-11' : 'h-7 w-12'
  const thumb = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'
  const shift = checked ? (size === 'sm' ? 'translate-x-5' : 'translate-x-6') : 'translate-x-1'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${track}`}
      style={{
        backgroundColor: checked ? 'var(--m3-primary)' : 'var(--m3-surface-3)',
        borderColor: checked ? 'var(--m3-primary)' : 'var(--m3-border-strong)'
      }}
    >
      <span
        className={`inline-block transform rounded-full shadow transition-transform ${thumb} ${shift}`}
        style={{
          backgroundColor: checked ? 'var(--m3-on-primary)' : 'var(--m3-text-2)'
        }}
      />
    </button>
  )
}
