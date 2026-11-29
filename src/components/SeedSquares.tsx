/**
 * The two colours of a design, drawn as one object.
 *
 * They overlap on purpose — one design, seen as a surface and an ink — and a
 * ring in the dialog's own colour separates them where they do.
 *
 * This is a picture, not a pair of controls. It used to be two buttons (pick
 * this canvas, pick this accent), which cost three tab stops per design and put
 * the real target in the smallest part of the card. The card around it is now
 * the button; mixing one design's surface with another's ink is still possible
 * in Advanced, where the background and accent fields do exactly that.
 */
interface SeedSquaresProps {
  canvas: string
  accent: string
}

export function SeedSquares({ canvas, accent }: SeedSquaresProps) {
  return (
    <span className="theme-card-colors" aria-hidden="true">
      <span className="theme-card-square theme-card-square--canvas" style={{ background: canvas }} />
      <span className="theme-card-square theme-card-square--accent" style={{ background: accent }} />
    </span>
  )
}
