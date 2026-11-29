import { useState } from 'react'
import { useT } from '../i18n/index.ts'

interface PrivateTextProps {
  value: string
  /** Which fact this is, for the button's label: `name`, `email`. */
  field: 'name' | 'email'
  /** The type scale of the line it replaces (`.settings-account-name`, …). */
  className?: string
}

/**
 * A name or an email that is unreadable until someone asks for it.
 *
 * The settings panel is the screen that tends to be open while a call is being
 * shared, and the account is the one section that names a person. Both lines
 * start blurred; a click reveals them, and a second click puts the blur back.
 *
 * It is a button, not a blurred `<span>`: the blur is a visual veil only, so the
 * value is also kept out of the accessibility tree (`aria-hidden`) until it is
 * revealed, and the label says what the click does instead of leaking the value
 * it is hiding. Enter and Space come free with the element.
 */
export function PrivateText({ value, field, className }: PrivateTextProps) {
  const t = useT()
  const [revealed, setRevealed] = useState(false)

  // Nothing to veil: a guest with no stored email would get an empty button
  // that promises a reveal and shows a blank line.
  if (value.trim() === '') return null

  return (
    <button
      type="button"
      className="private-text"
      aria-pressed={revealed}
      aria-label={
        revealed
          ? undefined
          : t('settings.account.reveal', { field: t(`settings.account.fields.${field}`) })
      }
      onClick={() => setRevealed((shown) => !shown)}
    >
      <span className={className} aria-hidden={revealed ? undefined : true}>
        {value}
      </span>
    </button>
  )
}
