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
  ko: {
    title: '소리 및 성능', stones: '바둑돌과 돌통', ambient: '환경음', measures: '기기 측정값',
    idle: '마지막 정지화면 이후 시간', moving: '움직임', background: '움직이는 배경', fps: 'fps', pending: '처리 중',
    query: 'KataGo 응답', engine: '비행 중 요청 있는 시간', errors: '실패', reset: '측정값 초기화',
    heap: 'JavaScript 힙', unavailable: '사용 불가', wait: '측정 대기 중',
    caption: 'p95는 측정된 구간의 95%가 포함되는 시간입니다. 이동 사이에 있는 정지 시간은 제외됩니다. 메모리는 KataGo와 GPU를 제외합니다.',
    on: 'KataGo 사용', off: 'KataGo 미사용', thinking: '생각 중', high: '움직임이 멈추는 경우, 심도 효과를 비활성화하거나 2D로 전환해 보세요.',
    hint: '마스터 사운드와 분위기도 켜져야 합니다.', unit: 'MiB',
  },
  ja: {
    title: 'サウンドと性能', stones: '碁石と碁笥', ambient: '環境音', measures: '端末の測定値',
    idle: '最後の静止画からの時間', moving: '動き', background: '動く背景', fps: 'fps', pending: '処理中',
    query: 'KataGoの応答', engine: 'フライト中のリクエスト付き時間', errors: '失敗', reset: '測定値をリセット',
    heap: 'JavaScriptヒープ', unavailable: '利用不可', wait: '測定待ち',
    caption: 'p95は、測定された間隔の95%が収まる時間です。移動間の一時停止は除外されます。メモリはKataGoとGPUを除外します。',
    on: 'KataGoあり', off: 'KataGoなし', thinking: '思考中', high: '動きが詰まると、ディープフォクトルの無効化や2Dへの切り替えを試してみてください。',
    hint: 'マスターサウンドとアンビエランスもオンにしてください。', unit: 'MiB',
  },
  de: {
    title: 'Ton und Leistung', stones: 'Steine und Dosen', ambient: 'Umgebungsklang', measures: 'Lokale Messwerte',
    idle: 'Zeit seit dem letzten Stativbild', moving: 'Bewegung', background: 'Animierter Hintergrund', fps: 'fps', pending: 'In Arbeit',
    query: 'KataGo-Antwort', engine: 'Zeit mit einer Anfrage in der Luft', errors: 'Fehler', reset: 'Messwerte zurücksetzen',
    heap: 'JavaScript-Heap', unavailable: 'Nicht verfügbar', wait: 'Warte auf Messwerte',
    caption: 'Der p95 ist die Zeitspanne, in der 95 % der gemessenen Intervalle liegen. Pausen zwischen den Züge werden ausgeschlossen. Der Speicher schließt KataGo und die GPU aus.',
    on: 'Mit KataGo', off: 'Ohne KataGo', thinking: 'Denkt nach', high: 'Wenn die Züge stocken, versuchen Sie, die Tiefenschärfe zu deaktivieren oder auf 2D umzuschalten.',
    hint: 'Master-Sound und Ambiente müssen ebenfalls eingeschaltet sein.', unit: 'MiB',
  },
  it: {
    title: 'Audio e prestazioni', stones: 'Pietre e ciotole', ambient: 'Suoni ambientali', measures: 'Misure locali',
    idle: 'Tempo trascorso dall\'ultimo\'istantanea', moving: 'Movimento', background: 'Sfondo animato', fps: 'fps', pending: 'In corso',
    query: 'Risposta di KataGo', engine: 'Tempo con una richiesta in volo', errors: 'Errori', reset: 'Azzera misure',
    heap: 'Heap JavaScript', unavailable: 'Non disponibile', wait: 'In attesa di campioni',
    caption: 'Il p95 è il tempo entro il quale il 95% degli intervalli misurati cade. Le pause tra i mosse sono escluse. La memoria esclude KataGo e la GPU.',
    on: 'Con KataGo', off: 'Senza KataGo', thinking: 'Riflessione', high: 'Se i mosse si bloccano, prova a disattivare la profondità di campo o a passare al 2D.',
    hint: 'Anche il suono principale e l\'ambiente devono essere attivati.', unit: 'MiB',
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
