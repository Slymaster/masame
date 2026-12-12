import { memo } from 'react'
import { hoshiStep } from '../board3d/logic'

/** The same star points as the playing surface. The label below carries the accessible size. */
export const BoardPrint = memo(function BoardPrint({ size }: { size: number }) {
  const unit = 96 / (size - 1), step = unit * hoshiStep(size)
  const ruled = Array.from({ length: size }, (_, i) => {
    const p = i * unit
    return `M0 ${p}h96M${p} 0v96`
  }).join('')
  return <svg className="board-print" aria-hidden="true" viewBox="-6 -6 108 108">
    <path d={ruled} stroke="currentColor" strokeWidth={size === 19 ? 1.05 : 1.2} fill="none" />
    {[-step, 0, step].flatMap(x => [-step, 0, step].map(y =>
      (size === 19 || !!x === !!y) && <circle key={x + '/' + y} cx={48 + x} cy={48 + y} r={size === 19 ? 2.1 : 2.7} fill="currentColor" />))}
  </svg>
})
