import { useId } from 'react'
import { useT } from '../i18n/index.ts'

interface ImportProgressProps {
  /** Notes already queued for a write. */
  done: number
  /** Notes the run plans to write. */
  total: number
  /**
   * `inline` sits in the vault tab of the settings popup, where an import is
   * started; `floating` covers the workspace for a run that began elsewhere.
   */
  variant?: 'inline' | 'floating'
}

/**
 * A vault import is hundreds of server writes, so "importing…" without a total
 * cannot be told apart from a frozen tab. The bar answers that with the two
 * numbers that matter, and takes no clicks: a note opened meanwhile stays
 * usable.
 *
 * The numbers travel as `role="progressbar"` attributes as well as text, so a
 * screen reader reads the value from the role instead of a sentence that
 * changes on every note.
 */
export function ImportProgress({ done, total, variant = 'floating' }: ImportProgressProps) {
  const t = useT()
  const labelId = useId()
  // The plan can list a note the second pass drops (an AppleDouble body), so the
  // count is clamped: a bar stuck at 97% reads as a broken import.
  const written = Math.max(0, Math.min(done, total))
  const percent = total > 0 ? Math.round((written / total) * 100) : 0

  return (
    <div className={`import-progress import-progress--${variant}`}>
      <span className="import-progress-label" id={labelId}>
        {t('notice.importProgress', { done: written, total })}
      </span>
      <div
        className="import-progress-track"
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={written}
        data-percent={percent}
      >
        <span
          className="import-progress-fill"
          style={{ width: `${percent}%` }}
          data-testid="import-progress-fill"
        />
      </div>
    </div>
  )
}
