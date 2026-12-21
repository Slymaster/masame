import { useEffect, useState, useSyncExternalStore } from 'react'
import { lang } from './i18n'
import { heapMiB, studioMeter } from './studioMetrics'
import { onMixerChange, readMixer, setVolume } from './studioSound'

const copy = {
  fr: {
    title: 'Son et performances', stones: 'Pierres et bols', ambient: 'Ambiance', measures: 'Mesures locales',
    idle: 'Sans nouvelle image', moving: 'Mouvement', background: 'Décor animé', fps: 'im/s', pending: 'En cours',
    query: 'Réponse de KataGo', engine: 'Durée avec requête en cours', errors: 'Échecs', reset: 'Réinitialiser les mesures',
    heap: 'Mémoire JavaScript', unavailable: 'Indisponible', wait: 'En attente de mesures',
    caption: 'Le p95 est le délai sous lequel se situent 95 % des intervalles mesurés. Les pauses entre deux coups sont exclues. La mémoire du moteur et du GPU est exclue.',
    on: 'Avec KataGo', off: 'Sans KataGo', thinking: 'Calcul en cours', high: 'Si les mouvements sont saccadés, essaie de couper la profondeur de champ ou de passer en 2D.',
    hint: 'Le son général et les ambiances doivent aussi être activés.', unit: 'Mio',
  },
  en: {
    title: 'Sound and performance', stones: 'Stones and bowls', ambient: 'Ambience', measures: 'Local measurements',
    idle: 'Time since last still frame', moving: 'Motion', background: 'Moving scenery', fps: 'fps', pending: 'In flight',
    query: 'KataGo response', engine: 'Time with a request in flight', errors: 'Failures', reset: 'Reset measurements',
    heap: 'JavaScript heap', unavailable: 'Unavailable', wait: 'Waiting for samples',
    caption: 'The p95 is the time within which 95% of the measured intervals fall. Pauses between moves are excluded. Memory excludes KataGo and the GPU.',
    on: 'With KataGo', off: 'Without KataGo', thinking: 'Thinking', high: 'If movements stutter, try disabling depth of field or switching to 2D.',
    hint: 'Master sound and ambience must also be switched on.', unit: 'MiB',
  },
  zh: {
    title: '音效与性能', stones: '落子与棋笥', ambient: '环境音', measures: '本地性能采样',
    idle: '距上次静止帧', moving: '画面移动', background: '动态场景', fps: 'fps', pending: '进行中',
    query: 'KataGo 响应', engine: '请求耗时', errors: '失败次数', reset: '重置采样',
    heap: 'JavaScript 堆内存', unavailable: '不可用', wait: '等待采样数据',
    caption: 'p95 表示 95% 采样间隔的上限，已排除落子之间的停顿。内存统计不包含 KataGo 与 GPU。',
    on: '开启 KataGo 时', off: '关闭 KataGo 时', thinking: '思考中', high: '如果画面移动卡顿，可尝试关闭景深虚化或切换至 2D 模式。',
    hint: '需同时开启总音效与环境音。', unit: 'MiB',
  },
  es: {
    title: 'Sonido y rendimiento', stones: 'Piedras y cuencos', ambient: 'Ambiente', measures: 'Mediciones locales',
    idle: 'Tiempo sin imágenes nuevas', moving: 'Movimiento', background: 'Escenario animado', fps: 'fps', pending: 'En curso',
    query: 'Respuesta de KataGo', engine: 'Tiempo con consultas en curso', errors: 'Errores', reset: 'Reiniciar mediciones',
    heap: 'Memoria de JavaScript', unavailable: 'No disponible', wait: 'Esperando mediciones',
    caption: 'El 95 % de los intervalos medidos dura como máximo lo que indica el p95. Se excluyen las pausas entre jugadas. La memoria no incluye la de KataGo ni la de la GPU.',
    on: 'Con KataGo', off: 'Sin KataGo', thinking: 'Pensando', high: 'Si el movimiento no es fluido, prueba a desactivar la profundidad de campo o a cambiar a 2D.',
    hint: 'También debes activar el sonido general y el sonido ambiental.', unit: 'MiB',
  },
  pt: {
    title: 'Som e desempenho', stones: 'Pedras e potes', ambient: 'Ambiente', measures: 'Medições locais',
    idle: 'Tempo sem novos quadros', moving: 'Movimento', background: 'Cenário animado', fps: 'fps', pending: 'Em andamento',
    query: 'Resposta do KataGo', engine: 'Tempo com consultas em andamento', errors: 'Falhas', reset: 'Zerar medições',
    heap: 'Memória do JavaScript', unavailable: 'Indisponível', wait: 'Aguardando medições',
    caption: 'O p95 indica a duração máxima de 95% dos intervalos medidos. As pausas entre as jogadas ficam de fora. A memória não inclui o uso pelo KataGo nem pela GPU.',
    on: 'Com KataGo', off: 'Sem KataGo', thinking: 'Pensando', high: 'Se o movimento travar, experimente desativar a profundidade de campo ou mudar para 2D.',
    hint: 'Ative também o som geral e o som ambiente.', unit: 'MiB',
  },
}

const current = () => studioMeter.snapshot(performance.now())

export function StudioControls({ thinking }: { thinking: boolean }) {
  const d = copy[lang] ?? copy.en
  const mixer = useSyncExternalStore(onMixerChange, readMixer)
  const [expanded, setExpanded] = useState(false)
  const [show, setShow] = useState(false)
  const [metrics, report] = useState(current)
  useEffect(() => {
    if (!show || !expanded) return
    report(current())
    const id = setInterval(() => { if (!document.hidden) report(current()) }, 1000)
    return () => clearInterval(id)
  }, [show, expanded])
  const heap = heapMiB()
  const number = (value: number) => value.toLocaleString(lang, { maximumFractionDigits: 1 })
  const timing = (m: typeof metrics.motion, rate = true) => m.p95 === null || !m.rate ? d.wait :
    `${rate ? number(m.rate) + ' ' + d.fps + ' · ' : ''}p95 ${number(m.p95)} ms · n=${m.n}`
  return <details onToggle={e => { if (e.target === e.currentTarget) setExpanded(e.currentTarget.open) }}>
    <summary style={{ cursor: 'pointer' }}>{d.title}</summary>
    {(['stones', 'ambient'] as const).map(k =>
      <label key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(8em,1fr) minmax(64px,1fr) 3.5em', gap: 10, alignItems: 'center', padding: '6px 0' }}>
        {d[k]}<input aria-label={d[k]} type="range" min={0} max={100} step={1} value={mixer[k]}
          style={{ minWidth: 0, width: '100%', accentColor: 'var(--accent)' }} onChange={e => setVolume(k, Number(e.currentTarget.value))} />
        <span style={{ textAlign: 'right' }}>{mixer[k]} %</span>
      </label>)}
    <p className="quiet">{d.hint}</p>
    <details onToggle={e => setShow(e.currentTarget.open)}>
      <summary style={{ cursor: 'pointer' }}>{d.measures}</summary>
      {show && <>
        <p className="quiet" style={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.8 }}>
          {metrics.renderer && `${metrics.renderer} · `}{d.moving} · {timing(metrics.motion)}<br />
          {d.background} · {timing(metrics.ambient)}<br />
          {d.idle} · {metrics.idleMs === null ? '—' : number(metrics.idleMs / 1000) + ' s'}<br />
          {d.on} · {timing(metrics.parallel)}<br />
          {d.off} · {timing(metrics.alone)}<br />
          {d.query} · {timing(metrics.latency, false)}<br />
          {d.pending} · {metrics.pending}{thinking && ` · ${d.thinking}`} · {d.errors} · {metrics.errors}<br />
          {d.engine} · {number(metrics.busyMs / 1000)} s<br />
          {d.heap} · {heap === null ? d.unavailable : `${number(heap)} ${d.unit}`}
        </p>
        {metrics.renderer === '3D' && metrics.motion.n >= 60 && (metrics.motion.p95 ?? 0) > 25 && <p className="say">{d.high}</p>}
        <p className="quiet">{d.caption}</p>
        <button className="link" onClick={() => { studioMeter.reset(); report(current()) }}>{d.reset}</button>
      </>}
    </details>
  </details>
}
