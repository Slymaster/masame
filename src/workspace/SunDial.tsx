import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { clockMinute, studioTime, type TimeMode } from '../board3d/daylight'
import { sunOn, type Hemisphere, type TimeName } from '../board3d/logic'
import { t } from '../i18n'
import { Seg } from '../Seg'
import type { Appearance } from './presets'
import './sunDial.css'

const presets: Record<TimeName, number> = { morning: 9 * 60, afternoon: 14 * 60, evening: 19 * 60 }
const times: TimeMode[] = ['auto', 'morning', 'afternoon', 'evening', 'manual']
const digits = (n: number) => String(n).padStart(2, '0')
export const displayTime = (n: number) => digits(Math.floor(n / 60)) + ':' + digits(n % 60)

const clamp = (v: number) => Math.max(0, Math.min(1, v))
function tint(a: string, b: string, v: number) {
  return '#' + [1, 3, 5].map(i => {
    const from = parseInt(a.slice(i, i + 2), 16), to = parseInt(b.slice(i, i + 2), 16)
    return Math.round(from + (to - from) * v).toString(16).padStart(2, '0')
  }).join('')
}
const nightSky = ['#333751', '#ac95a4', '#615d7a', '#242436']
const dawnSky = ['#b26553', '#ffda95', '#ad6550', '#432b30']
const winterSky = ['#89a8af', '#fff1cc', '#869893', '#324f4c']
const summerSky = ['#8b9aa7', '#ffe5b2', '#928b7f', '#464341']
const pine = 'M0 0l-3 7 2-.8-5 7 3-.5-5 7.5 4-1-6 8 9-1v5h2v-5l9 1-6-8 4 1-5-7.5 3 .5-5-7 2 .8Z'
const grove = [[0, 39, 1.1], [10, 48, .78], [18, 53, .68], [24, 43, 1], [33, 56, .59], [41, 58, .52],
  [305, 55, .58], [312, 51, .64], [320, 44, .9], [329, 53, .6], [340, 35, 1.15], [354, 42, .8], [360, 26, 1.3]]

/** An ink landscape on the slider. The light itself comes from the renderer, never from these illustrative colours. */
function SkyStrip({ day, minute, mode, hemisphere }: { day: Date; minute: number; mode: TimeMode; hemisphere: Hemisphere }) {
  const id = useId()
  const { hour, halfDay, decl } = sunOn(studioTime(day, minute), hemisphere)
  const sun = mode === 'morning' ? .42 : mode === 'afternoon' ? .91 : mode === 'evening' ? .04 : 1 - Math.abs(hour - 12) / halfDay
  const night = clamp(-sun / .25), daylight = clamp((sun - .08) / .4)
  const warmth = mode === 'morning' ? 0 : mode === 'afternoon' ? 1 : clamp(.5 + decl / 46.88)
  const x = 11 + 338 * minute / 1439, y = 33 - 16 * night - 20 * Math.sin(Math.max(0, sun) * Math.PI / 2)
  const [sky, mist, ridge, ink] = dawnSky.map((hue, i) =>
    tint(tint(hue, nightSky[i], night), tint(winterSky[i], summerSky[i], warmth), daylight))
  return <svg viewBox="0 0 360 92" aria-hidden="true" className="sky-strip">
    <defs>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor={sky} /><stop offset=".63" stopColor={mist} /><stop offset="1" stopColor={ridge} />
      </linearGradient>
    </defs>
    <path fill={`url(#${id})`} d="M0 0h360v92H0z" />
    {night > 0 && [[23, 18], [74, 9], [89, 22], [174, 13], [252, 19], [280, 6], [322, 22]].map(([cx, cy]) =>
      <circle key={cx} cx={cx} cy={cy} r=".92" fill="#fff3da" opacity={night} />)}
    <circle cx={x} cy={y} r="13.5" fill="#fff0cc" opacity=".18" />
    <circle cx={x} cy={y} r="8.6" fill={tint('#fff2c6', '#fffbe9', night)} />
    <g fill={mist} opacity=".59">
      <path d="M32 25h29l5-2h12l4 2h30l-10 2H60l-2 2H44l-4-2zM237 31h24l4-2h15l7 2h25l-11 2h-55z"/>
    </g>
    <path fill={ridge} opacity=".72" d="M0 57 39 44 63 47 86 38 102 42 120 40 135 45 163 36 184 24 192 26 202 32 244 50 270 40 286 43 319 33 360 41V79H0Z" />
    <path fill={mist} opacity=".82" d="m159 38 25-14 8 2 10 6 13 6-14-4-4 1-6-4-5 3-3-3-8 5-3-1zM0 55l116-3-26 4-90 3zm128-8 115-1 26 2-61-1-27 3z" />
    <path fill={ridge} d="M0 39 18 42 36 40 69 53 91 57 121 53 149 57 180 47 202 53 235 55 256 51 283 54 321 37 360 43V79H0Z" />
    <path fill={mist} opacity=".4" d="m57 62 48-7 49 4 34-4 44 6 62-5 66 3v23H43z"/>
    <path fill={ink} d="M0 56Q25 69 55 67L90 61 117 66 178 69 219 68 247 63 283 68 311 65 340 55 360 47V92H0Z" />
    <g fill={ink}>{grove.map(([u, v, z]) => <path key={u} d={pine} transform={`translate(${u} ${v}) scale(${z})`} />)}</g>
    <g stroke="#fff5dd" fill="none" strokeWidth="1">
      <path opacity=".48" d="M11 80H349" />
      {[11, 95.5, 180, 264.5, 349].map(u => <path key={u} d={`M${u} 77v6`} />)}
      <path d={`M${x} ${y + 11}V80`} opacity=".86" strokeDasharray="1.5 2.5" />
    </g>
    <circle cx={x} cy={80} r="5.5" fill="#fff8ea" stroke={ink} strokeWidth="1.75"/>
  </svg>
}

// Align input with the drawn rail, including zoom and either end cap. In WebKit a
// captured pointer stops driving the native range thumb after the first click.
function minuteAt(e: PointerEvent<HTMLInputElement>) {
  const { left, width } = e.currentTarget.getBoundingClientRect()
  return Math.round(1439 * clamp(((e.clientX - left) * 360 / width - 11) / 338))
}

export function SunDial({ look, apply, preview, fixed }: {
  look: Appearance; apply: (patch: Partial<Appearance>) => void; preview: (minute: number | null) => void; fixed: boolean
}) {
  const l = t.sun, { light, hemisphere = 'north' } = look
  const [day, setDay] = useState(() => new Date())
  const drag = useRef<number | null>(null)
  const guide = useId()
  const minute = light === 'auto' ? clockMinute(day) : light === 'manual' ? look.sunMinute ?? clockMinute(day) : presets[light]
  const current = light === 'manual' || light === 'auto' ? displayTime(minute) : t.lights[light]
  const season = l.seasons[Math.floor(((day.getMonth() + (hemisphere === 'south' ? 7 : 1)) % 12) / 3)]
  useEffect(() => {
    if (fixed && look.decor !== 'auto') return
    let timer: number
    const refresh = () => {
      clearTimeout(timer)
      if (document.hidden) return
      const now = new Date()
      setDay(now)
      const next = new Date(now)
      if (!fixed && light === 'auto') next.setMinutes(now.getMinutes() + 1, 0, 0)
      else next.setHours(24, 0, 0, 0)
      timer = window.setTimeout(refresh, next.getTime() - now.getTime())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [fixed, light, look.decor])
  useEffect(() => () => preview(null), [preview])
  const choose = (mode: TimeMode) => apply(mode === 'manual' ? { light: mode, sunMinute: look.sunMinute ?? minute } : { light: mode })
  const commit = (n: number) => { apply({ light: 'manual', sunMinute: n }); preview(null) }
  return <div className="sun-dial">
    <div className="sun-heading">
      <span>{t.light} {!fixed && <kbd>L</kbd>}</span>
      {!fixed && <span className="sky-hour">{current}</span>}
    </div>
    {fixed ? <p className="quiet">{t.ownLight}</p> : <>
      <div className="sky-control">
        <SkyStrip day={day} minute={minute} mode={light} hemisphere={hemisphere} />
        <input aria-label={l.time} aria-valuetext={light === 'auto' ? t.lights.auto + ' · ' + current : current} aria-describedby={guide} title={l.keys} type="range" min={0} max={1439} value={minute}
          onKeyDown={e => {
            if (drag.current !== null || e.altKey || e.metaKey || e.ctrlKey) return
            if (e.key === 'PageUp' || e.key === 'PageDown') {
              e.preventDefault()
              commit(Math.max(0, Math.min(1439, minute + (e.key === 'PageUp' ? 60 : -60))))
            }
          }}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return
            e.preventDefault()
            e.currentTarget.focus({ preventScroll: true })
            drag.current = e.pointerId
            e.currentTarget.setPointerCapture(e.pointerId)
            preview(minuteAt(e))
          }}
          onPointerMove={e => { if (drag.current === e.pointerId) preview(minuteAt(e)) }}
          onChange={e => { if (drag.current === null) commit(e.currentTarget.valueAsNumber) }}
          onPointerUp={e => {
            if (drag.current !== e.pointerId) return
            drag.current = null
            commit(minuteAt(e))
          }}
          onLostPointerCapture={e => {
            if (drag.current === e.pointerId) { drag.current = null; preview(null) }
          }} />
      </div>
      <Seg label={t.light} value={light} options={times.map(mode => [mode, mode === 'manual' ? l.manual : t.lights[mode],
        mode === 'auto' ? t.lightAutoHint : undefined])} set={choose} />
      <p className="quiet sky-guide" id={guide}>{l.guide}</p>
    </>}
    {(!fixed || look.decor === 'auto') && <div className="sky-season" title={l.seasonal}>
      <span>{l.hemisphere} <small>{season}</small></span>
      <Seg label={l.hemisphere} value={hemisphere} options={[['north', l.north], ['south', l.south]]}
        set={value => apply({ hemisphere: value })} />
    </div>}
  </div>
}
