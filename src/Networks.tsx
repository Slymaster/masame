import { ui } from './i18n/ui'
import { ProgressBar } from './ProgressBar'
import { useEffect, useState } from 'react'
import { call, inTauri, type NetEntry, type NetState, type Progress } from './katago'
import { failureText, pick, t } from './i18n'
import { isMobile } from './platform'
import { Sheet } from './Sheet'
import { askFirst } from './files'
import { modelStatus, setupStatus } from './networkPlan'
import { Plate } from './today/Activities'

import { usableNetworks, type RemoteState } from './remoteEngine'
import { RemoteEngineRows } from './RemoteEngineRows'

interface Props {
  nets: NetState | null; progress: Record<string, Progress>; onClose: () => void; onChanged: () => void; opener: HTMLElement | null
  damaged: ReadonlySet<string>; checkedModel: (name: string, valid: boolean) => void
  game?: { configure: () => void; size: number }; scanError: string | null
  remote: RemoteState | null
}

const link = (which: string) => (e: React.MouseEvent) => { e.preventDefault(); void call('open_link', { which }) }
const label = (e: NetEntry) => pick(t.labels, e.key) ?? e.name
const size = (n: number) => n > 0 && n < 500_000 ? '< ' + t.mb(1_000_000) : t.mb(n)

export function Networks({ nets, progress, onClose, onChanged, opener, remote, scanError, game, damaged, checkedModel }: Props) {
  const [entries, setEntries] = useState<NetEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState(false)
  const localNets = usableNetworks(nets, damaged)
  const catalogue = () => {
    setChecking(true); setError(null)
    call<{ entries: NetEntry[]; error: unknown }>('networks_catalog')
      .then(r => { setEntries(r.entries); setChecked(true); setError(r.error ? failureText(r.error) : null) }, e => setError(failureText(e)))
      .finally(() => setChecking(false))
  }
  useEffect(() => {
    if (!inTauri()) return setError(t.managerInAppOnly)
    // Pinned presets are local. Fetch live ratings only on an explicit request.
    void call<NetEntry[]>('networks_presets').then(list => setEntries(current => current ?? list), e => setError(failureText(e)))
  }, [])
  const top = Math.max(0, ...(entries ?? []).map(e => e.elo ?? 0))
  const models = entries && (['recommended', 'current'] as const).map(id => {
    const list = entries.filter(e => e.section === id)
    return list.length > 0 && (
      <section key={id}>
        <div className="lab"><span>{t.sections[id]}</span><span /></div>
        {list.map(e => <Row key={e.name} e={e} top={top} nets={nets} p={progress[e.name]} onChanged={onChanged} damaged={damaged.has(e.name)} checkedModel={checkedModel} />)}
      </section>
    )
  })
  return (
    <Sheet title={game ? (ui('Jouer contre l’IA', 'Play against AI', 'Jugar contra la IA', 'Jogar contra a IA')) : t.engine} onClose={onClose} opener={opener}>
      {!game && <>
        {remote && <RemoteEngineRows state={remote} nets={localNets} />}
        <h3 className="sheet-sub">{t.networks}</h3>
        {remote && remote.link.state !== 'off' && localNets?.active && <p className="quiet" role="note">{t.networksLocalOnly}</p>}
      </>}
      {!game && remote?.enabled && !localNets?.active && <p className="quiet">{t.localNetworksHelp}</p>}
      {scanError && <p className="net-err" role="alert">{scanError} <button className="link" onClick={onChanged}>{t.retry}</button></p>}
      {!entries && !error && <p className="quiet">{t.loading}</p>}
      {entries && nets && !scanError && <OfflinePlay entries={entries} nets={nets} progress={progress} onChanged={onChanged} game={game} damaged={damaged} />}
      {error && !entries && <p role="alert" className="net-err">{error}</p>}
      {inTauri() && <details className="model-options" open={isMobile && !game || undefined}>
        <summary>{ui('Choisir ou vérifier un modèle', 'Choose or verify a model', 'Elegir o verificar un modelo', 'Escolher ou verificar um modelo')}</summary>
        <p className="quiet">{isMobile ? t.humanRequired : ui('Pour étudier seulement, un modèle d’analyse suffit. Le modèle Léger occupe le moins de place.',
          'For study alone, you only need an analysis model. Light uses the least disk space.',
          'Para estudiar solo necesitas un modelo de análisis. El ligero ocupa menos espacio.',
          'Para estudar, basta um modelo de análise. O leve ocupa menos espaço.')}</p>
        {models}
        {error && entries && <p role="alert" className="net-err">{error}</p>}
        <button className="btn" onClick={catalogue} disabled={checking}>{checking ? t.loading : checked
          ? (ui('Actualiser le catalogue', 'Refresh catalogue', 'Actualizar catálogo', 'Atualizar catálogo')) : (ui('Consulter le catalogue en ligne', 'Check the online catalogue', 'Consultar el catálogo en línea', 'Consultar o catálogo online'))}</button>
      </details>}
      <footer className="foot credits">
        <a href="#" onClick={link('katago')}>{t.creditsKataGo}</a> {t.creditsMid} <a href="#" onClick={link('license')}>{t.creditsLicense}</a>
      </footer>
    </Sheet>
  )
}

function OfflinePlay({ entries, nets, progress, onChanged, game, damaged }: Pick<Props, 'progress' | 'onChanged' | 'game' | 'damaged'> & { entries: NetEntry[]; nets: NetState }) {
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const plan = setupStatus(entries, nets, progress, damaged)
  const prepare = async () => {
    if (starting || plan.busy) return
    setStarting(true); setError(null)
    try {
      for (const e of plan.needed) await call('network_download', { name: e.name })
    } catch (e) { setError(failureText(e)) }
    finally { onChanged(); setStarting(false) }
  }
  const cancel = (name: string) => {
    setError(null)
    void call('network_cancel', { name }).catch(e => setError(failureText(e)))
  }
  return <section className="offline-play">
    <div className="model-intro">
      <Plate name="opponent" />
      <div>
        <h3 role="status">{plan.ready ? (ui('Modèles installés', 'Models installed', 'Modelos instalados', 'Modelos instalados')) : (ui('Jouer hors ligne', 'Play offline', 'Jugar sin conexión', 'Jogar offline'))}</h3>
        <p className="quiet">{isMobile
          ? ui('KataGo joue et analyse tes coups sur cet appareil.',
            'KataGo plays and analyses your moves on this device.',
            'KataGo juega y analiza tus jugadas en este dispositivo.',
            'O KataGo joga e analisa suas jogadas neste dispositivo.')
          : ui('KataGo joue à ton niveau et analyse tes coups sur cet ordinateur.',
            'KataGo plays at your level and analyses your moves on this computer.',
            'KataGo juega a tu nivel y analiza tus jugadas en esta computadora.',
            'O KataGo joga no seu nível e analisa suas jogadas neste computador.')}</p>
      </div>
    </div>
    {[plan.analysis, nets.human].map((name, i) => {
      if (!name) return null
      const entry = entries.find(e => e.name === name)
      const p = progress[name], m = entry && modelStatus(entry, nets, p)
      const installed = !damaged.has(name) && (!i ? !!nets.active : !!m?.installed)
      const title = i ? (ui('Adversaire', 'Opponent', 'Rival', 'Adversário')) : (ui('Analyse', 'Analysis', 'Análisis', 'Análise'))
      const description = entry ? label(entry) : name
      const status = m?.verifying ? t.verifying : m?.busy ? (m.received ? t.percent(m.percent) : t.downloadingNow)
        : damaged.has(name) ? (ui('À réparer', 'Needs repair', 'Requiere reparación', 'Precisa de reparo')) : installed ? t.installed : m?.received ? t.interruptedAt(m.percent) : entry ? size(entry.bytes) : ''
      return <div className="model-part" key={name}>
        <div>
          <span aria-hidden="true" className={i ? 'model-white' : 'model-black'} />
          <span>{title}<small>{description}</small></span>
          {m?.busy && !m.verifying && <button className="link" aria-label={t.cancel + ' · ' + description} onClick={() => cancel(name)}>{t.cancel}</button>}
          <span className={installed ? 'installed' : undefined}>{status}</span>
        </div>
        {m?.busy && <ProgressBar label={title} value={m.percent} />}
        {!m?.busy && !installed && p?.state === 'error' && p.error && <p role="alert" className="net-err">{failureText(p.error)}</p>}
      </div>
    })}
    {error && <p className="net-err" role="alert">{error}</p>}
    {plan.ready ? game && <button className="btn accent" onClick={game.configure}>
      {ui('Configurer la partie', 'Set up game', 'Preparar partida', 'Preparar partida')} · {game.size}×{game.size}
    </button> : plan.needed.length > 0 && <>
      <button className="btn accent" aria-disabled={plan.busy || starting || undefined} onClick={prepare}>
        {plan.busy || starting ? (ui('Préparation en cours…', 'Setting up…', 'Preparando…', 'Preparando…'))
          : plan.remaining === 0 ? (ui('Vérifier les fichiers', 'Verify files', 'Verificar archivos', 'Verificar arquivos'))
          : (plan.resume ? t.resume : plan.repair ? (ui('Réparer', 'Repair', 'Reparar', 'Reparar')) : t.download) + ' · ' + (plan.resume ? '≈ ' : '') + size(plan.remaining)}
      </button>
      <p className="quiet">{plan.busy || starting ? isMobile
        ? (ui('Garde Masame au premier plan. En cas d’interruption, tu pourras reprendre ici.',
          'Keep Masame in the foreground. If interrupted, resume here.',
          'Mantén Masame en primer plano. Si se interrumpe, podrás continuar aquí.',
          'Mantenha o Masame em primeiro plano. Se houver uma interrupção, continue por aqui.'))
        : (ui('Tu peux fermer ce volet. Masame continue tant que l’application reste ouverte.',
          'You can close this panel. Setup continues while Masame stays open.',
          'Puedes cerrar este panel. La instalación continúa mientras Masame siga abierto.',
          'Pode fechar este painel. A instalação continua enquanto o Masame estiver aberto.'))
        : (ui('Masame vérifie chaque fichier avant de l’utiliser.',
          'Masame verifies each file before using it.',
          'Masame verifica cada archivo antes de usarlo.',
          'O Masame verifica cada arquivo antes de usá-lo.'))}</p>
    </>}
  </section>
}

function Row({ e, top, nets, p, onChanged, damaged, checkedModel }: Pick<Props, 'nets' | 'onChanged' | 'checkedModel'> & {
  e: NetEntry; top: number; p?: Progress; damaged: boolean
}) {
  const [err, setErr] = useState<string | null>(null)
  const [check, setCheck] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle')
  const verify = async () => {
    setCheck('checking'); setErr(null)
    try { await call('network_verify', { name: e.name }); setCheck('valid'); checkedModel(e.name, true) }
    catch (failure) {
      setCheck('invalid')
      const code = (failure as { code?: string })?.code
      if (code === 'hash_mismatch' || code === 'size_mismatch' || code === 'file_missing') {
        checkedModel(e.name, false)
        setErr(ui('Le fichier installé ne correspond pas au modèle attendu. Répare-le avant de jouer.',
          'The installed file does not match the expected model. Repair it before playing.',
          'El archivo instalado no coincide con el modelo esperado. Repáralo antes de jugar.',
          'O arquivo instalado não corresponde ao modelo esperado. Repare-o antes de jogar.'))
      } else setErr(failureText(failure))
    }
  }
  useEffect(() => { setCheck('idle'); setErr(null) }, [e.name, p?.state])
  const inst = nets?.installed.find(i => i.name === e.name && i.complete) ?? nets?.installed.find(i => i.name === e.name)
  const human = e.name === nets?.human
  const { busy, repairing } = modelStatus(e, nets, p)
  const act = (cmd: string) => { setErr(null); call(cmd, { name: e.name }).then(onChanged, x => setErr(failureText(x))) }
  const remove = async () => {
    try {
      const device = isMobile ? (ui('cet appareil', 'this device', 'este dispositivo', 'este dispositivo')) : (ui('cet ordinateur', 'this computer', 'esta computadora', 'este computador'))
      if (await askFirst(ui(`Supprimer le modèle « ${label(e)} » de ${device} ?`,
        `Remove the ${label(e)} model from ${device}?`,
        `¿Eliminar el modelo ${label(e)} de ${device}?`,
        `Remover o modelo ${label(e)} deste dispositivo?`), t.remove)) act('network_delete')
    } catch (e) { setErr(failureText(e)) }
  }
  const pct = (n: number, d: number) => Math.floor((100 * n) / Math.max(1, d))
  const rating = e.elo == null || e.evaluating ? null : Math.round(e.elo) // a fresh net's Elo is noise until it has rating games
  const strength = rating == null ? 0 : Math.max(0.06, Math.min(1, (rating - (top - 1000)) / 1000))

  let status: string
  if (p?.state === 'verifying') status = t.verifying
  else if (busy && p?.state === 'downloading') status = t.progress(pct(p.received, p.total), t.mb(p.received), t.mb(p.total))
  else if (busy) status = t.downloadingNow
  else if (check === 'checking') status = t.verifying
  else if (check === 'valid') status = ui('Intégrité vérifiée', 'Integrity verified', 'Integridad verificada', 'Integridade verificada')
  else if (damaged) status = ui('À réparer', 'Needs repair', 'Requiere reparación', 'Precisa de reparo')
  else if (inst?.complete) status = t.installed
  else if (repairing) status = ui('À réparer', 'Needs repair', 'Requiere reparación', 'Precisa de reparo')
  else if (inst) status = t.interruptedAt(pct(inst.bytes, e.bytes))
  else status = '' // the size is on the details line
  const message = err ?? (!busy && p?.state === 'error' && p.error ? failureText(p.error) : null)

  return (
    <div className={`net${inst?.complete ? ' on' : ''}`}>
      <div className="net-head">
        <span className="net-name">{pick(t.labels, e.key) ?? e.key}</span>
        <span role="status" className={`net-status${message ? ' err' : ''}`}>{message ? t.error : status}</span>
      </div>
      <div className="net-tech" title={e.name}>{e.name}</div>
      {pick(t.notes, e.key) && <div className="net-meta">{pick(t.notes, e.key)}</div>}
      <div className="net-meta">
        {human ? <span>{t.imitates}</span> : (
          <>
            <span className="meter" title={rating == null ? t.notRatedYet : t.elo(rating)}><i style={{ width: `${strength * 100}%` }} /></span>
            <span>{e.evaluating ? t.evaluating : rating == null ? t.unrated : t.elo(rating)}{e.games != null && ` · ${t.games(e.games)}`}</span>
          </>
        )}
        <span className="dim">{t.mb(e.bytes)} · {t.month(e.createdAt)}</span>
      </div>
      {busy && (p?.state === 'downloading' || p?.state === 'verifying') && <ProgressBar label={pick(t.labels, e.key) ?? e.name} value={p.total ? pct(p.received, p.total) : null} />}
      {message && <p className="net-err">{message}</p>}
      <div className="net-acts">
        {busy ? <button className="link" onClick={() => act('network_cancel')} disabled={p?.state === 'verifying'}>{t.cancel}</button>
          : inst?.complete ? <>
            {!human && (
              <label className="use">
                <input type="radio" name="active-net" checked={nets?.active === e.name} disabled={damaged} onChange={() => act('network_set_active')} />
                {t.useForAnalysis}
              </label>
            )}
            {check === 'invalid' || damaged
              ? <button className="link accent" onClick={() => act('network_download')}>{ui('Réparer', 'Repair', 'Reparar', 'Reparar')} · {t.mb(e.bytes)}</button>
              : <button className="link" disabled={check === 'checking'} onClick={verify}>{ui('Vérifier', 'Verify', 'Verificar', 'Verificar')}</button>}
            <button className="link" disabled={check === 'checking'} onClick={remove}>{t.remove}</button>
          </>
          : <button className="link accent" onClick={() => act('network_download')}>{inst ? (ui('Reprendre ou réparer', 'Resume or repair', 'Reanudar o reparar', 'Retomar ou reparar')) : t.download}</button>}
      </div>
    </div>
  )
}
