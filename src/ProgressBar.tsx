/** The bar keeps a fixed layout throughout a download or a review. Omit a value until the total is known. */
export function ProgressBar({ label, value, max = 100 }: { label: string; value: number | null; max?: number }) {
  const known = value !== null && Number.isFinite(value) && Number.isFinite(max) && max > 0
  const now = known ? Math.max(0, Math.min(max, value)) : undefined
  return <div className="bar" role="progressbar" aria-label={label} aria-valuenow={now} aria-valuemin={0} aria-valuemax={known ? max : undefined}>
    <i style={now === undefined ? undefined : { transform: `scaleX(${now / max})` }} />
  </div>
}
