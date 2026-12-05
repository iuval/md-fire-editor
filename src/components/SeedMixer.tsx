import { useRef, type KeyboardEvent } from 'react'
import { useT, type MessageKey } from '../i18n/index.ts'
import { PRESETS, designAppearance, type SeedRole, type Seeds } from '../lib/theme'

/**
 * Background from one ready-made design, accent from another.
 *
 * Two rows of swatches, one per seed, in the same order as the preset grid:
 * the six light designs, a gap, the six dark ones. Each row is a radio group —
 * one tab stop, arrows move and pick — because the preset cards were once
 * three tab stops each and the panel was rebuilt to stop that. Twelve swatches
 * a row adds two stops, not twenty-four.
 *
 * Only the two seeds can be mixed: every other colour is derived from them, so
 * text and borders follow the surface you picked, and an accent that came from
 * a dark design is re-solved to read on a light one.
 */

const ROWS: Array<{ role: SeedRole; labelKey: MessageKey }> = [
  { role: 'canvas', labelKey: 'themeDialog.background' },
  { role: 'accent', labelKey: 'themeDialog.accent' },
]

// The grid's order: light designs first, then dark, so a swatch sits in the same
// place it does in the cards above.
const ORDERED = [
  ...PRESETS.filter((preset) => designAppearance(preset.seeds) === 'light'),
  ...PRESETS.filter((preset) => designAppearance(preset.seeds) === 'dark'),
]
const LIGHT_COUNT = PRESETS.filter((preset) => designAppearance(preset.seeds) === 'light').length

interface SeedMixerProps {
  seeds: Seeds
  onPick: (role: SeedRole, presetId: string) => void
}

export function SeedMixer({ seeds, onPick }: SeedMixerProps) {
  const t = useT()
  return (
    <div className="theme-section">
      <span className="theme-section-title">{t('themeDialog.mix')}</span>
      <p className="theme-mix-hint">{t('themeDialog.mixHint')}</p>
      {ROWS.map((row) => (
        <SwatchRow
          key={row.role}
          role={row.role}
          label={t(row.labelKey)}
          value={seeds[row.role]}
          onPick={(presetId) => onPick(row.role, presetId)}
        />
      ))}
    </div>
  )
}

interface SwatchRowProps {
  role: SeedRole
  label: string
  value: string
  onPick: (presetId: string) => void
}

function SwatchRow({ role, label, value, onPick }: SwatchRowProps) {
  const t = useT()
  const group = useRef<HTMLDivElement>(null)
  const checked = ORDERED.findIndex(
    (preset) => preset.seeds[role].toLowerCase() === value.toLowerCase(),
  )
  // A colour typed in Advanced matches no swatch; the first one then holds the
  // tab stop so the row is still reachable.
  const focusable = checked === -1 ? 0 : checked

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    const edge = event.key === 'Home' ? 0 : event.key === 'End' ? ORDERED.length - 1 : null
    if (step === 0 && edge === null) return
    event.preventDefault()
    const next = edge ?? (focusable + step + ORDERED.length) % ORDERED.length
    onPick(ORDERED[next].id)
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <div className="theme-mix-row">
      <span className="theme-mix-label" id={`theme-mix-${role}`}>
        {label}
      </span>
      <div
        ref={group}
        className="theme-mix-swatches"
        role="radiogroup"
        aria-labelledby={`theme-mix-${role}`}
        onKeyDown={onKeyDown}
      >
        {ORDERED.map((preset, index) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            className={index === LIGHT_COUNT ? 'theme-mix-swatch theme-mix-swatch--first-dark' : 'theme-mix-swatch'}
            aria-checked={index === checked}
            aria-label={t(preset.nameKey)}
            title={t(preset.nameKey)}
            tabIndex={index === focusable ? 0 : -1}
            onClick={() => onPick(preset.id)}
          >
            <span className="theme-mix-chip" style={{ background: preset.seeds[role] }} />
          </button>
        ))}
      </div>
    </div>
  )
}
