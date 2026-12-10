export type UniverseView = 'mcu' | 'expanded'

type UniverseToggleProps = {
  value: UniverseView
  onChange: (value: UniverseView) => void
}

function UniverseToggle({ value, onChange }: UniverseToggleProps) {
  return (
    <div className="flex rounded-full border border-(--border) bg-(--code-bg) p-1 text-sm font-medium">
      <button
        type="button"
        onClick={() => onChange('mcu')}
        className={`flex-1 rounded-full px-3 py-1.5 transition-colors ${
          value === 'mcu'
            ? 'bg-(--accent) text-white shadow-sm'
            : 'text-(--text) opacity-60 hover:opacity-100'
        }`}
      >
        MCU
      </button>
      <button
        type="button"
        onClick={() => onChange('expanded')}
        className={`flex-1 rounded-full px-3 py-1.5 transition-colors ${
          value === 'expanded'
            ? 'bg-(--accent) text-white shadow-sm'
            : 'text-(--text) opacity-60 hover:opacity-100'
        }`}
      >
        확장 유니버스
      </button>
    </div>
  )
}

export default UniverseToggle
