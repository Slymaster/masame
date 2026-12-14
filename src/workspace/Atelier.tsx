import { useState, useSyncExternalStore } from 'react'
import { ambiances } from '../board3d/auto'
import type { Decor } from '../board3d/decors'
import { readyShapes, readyWoods } from '../board3d/gobans'
import { HOME, LOOKS, WIDE_ZOOM, readyDecors, type Orbit } from '../board3d/logic'
import { readySets, STONE_DATA, type StoneSet } from '../board3d/stoneSets'
import { Gallery } from '../Gallery'
import { lang, t } from '../i18n'
import { Icon } from '../Icon'
import { isMobile } from '../platform'
import { subscribeSave, saveWarning } from '../profileSave'
import { Seg } from '../Seg'
import type { Unlock } from '../stonesEarned'
import { Switch } from '../Switch'
import { displayTime, SunDial } from './SunDial'
import { Camera } from './Camera'
import { appearance, MAX_NAME, MAX_PRESETS, presetName, sameName, type Appearance, type Preset } from './presets'

export const thumb = (kind: 'decor' | 'stones' | 'goban' | 'wood', id: string) => `${import.meta.env.BASE_URL}assets/gallery/${kind}-${id}.webp`

interface Props {
  look: Appearance
  previewSun: (minute: number | null) => void
  autoDecor: Decor
  apply: (patch: Partial<Appearance>, pose?: Orbit) => void
  pose: () => Orbit
  reset: () => void
  locked: ReadonlySet<StoneSet>
  renew?: () => void
  presets: Preset[]
  save: (presets: Preset[]) => void
}

const condition = (s: StoneSet) => t.stoneLocked(t.unlocks[STONE_DATA[s].rare as Unlock])

function SavedLooks({ look, pose, apply, presets, save, locked }: Props) {
  const fr = lang === 'fr'
  const [draft, setDraft] = useState('')
  const [request, confirm] = useState<{ item: Preset; action: 'replace' | 'remove' | 'rename' } | null>(null)
  const [message, say] = useState('')
  const warning = useSyncExternalStore(subscribeSave, saveWarning)
  const name = presetName(draft)
  const editing = request?.action === 'rename'
  const duplicate = presets.some(p => (!editing || p !== request?.item) && sameName(p.name, name))
  const full = presets.length >= MAX_PRESETS
  const cancel = () => { confirm(null); setDraft('') }
  const snapshot = (name: string): Preset => ({ name, look: appearance(look), pose: pose() })
  const submit = () => {
    if (!name || name.length > MAX_NAME || duplicate || full && !editing) return
    save(editing ? presets.map(p => p === request.item ? { ...p, name } : p) : [...presets, snapshot(name)])
    say(editing ? (fr ? 'Atelier renommé' : 'Workshop renamed') : (fr ? 'Atelier enregistré' : 'Workshop saved'))
    cancel()
  }
  const commit = () => {
    if (!request) return
    const replace = request.action === 'replace'
    save(replace ? presets.map(p => p === request.item ? snapshot(p.name) : p) : presets.filter(p => p !== request.item))
    say(replace ? (fr ? 'Cadrage et réglages actualisés' : 'View and settings updated') : (fr ? 'Atelier supprimé' : 'Workshop removed'))
    cancel()
  }
  const rename = fr ? 'Renommer' : 'Rename', replace = fr ? 'Remplacer' : 'Replace', remove = fr ? 'Supprimer' : 'Remove'
  return <div className="saved-looks">
    <p className="quiet">{fr ? 'Retrouve le décor, les matières, la lumière et le cadrage de ton choix sur toutes tes parties.' : 'Recall a room, materials, lighting and camera angle in any game.'}</p>
    {(!full || editing) && <form className="preset-form" onSubmit={e => { e.preventDefault(); submit() }}>
      <label htmlFor="preset-name">{editing ? rename : fr ? 'Enregistrer la vue actuelle' : 'Save current view'}</label>
      <input id="preset-name" maxLength={MAX_NAME} value={draft} placeholder={fr ? 'Nom de l’atelier' : 'Workshop name'}
        onChange={e => { setDraft(e.target.value); say('') }} aria-invalid={duplicate} />
      <button className="btn accent" disabled={!name || duplicate || name.length > MAX_NAME}>{editing ? rename : fr ? 'Enregistrer' : 'Save'}</button>
      {duplicate && <p className="quiet" role="alert">{fr ? 'Ce nom est déjà pris.' : 'This name is already in use.'}</p>}
      {editing && <button className="link" type="button" onClick={cancel}>{t.cancel}</button>}
    </form>}
    <div className="lab"><span>{fr ? 'Mes ateliers' : 'My workshops'}</span><span>{presets.length} / {MAX_PRESETS}</span></div>
    {(message || warning === 'save') && <p className="quiet" role="status">{warning === 'save'
      ? fr ? 'Enregistrement local en attente. Réessaie après avoir libéré de l’espace.' : 'Local save pending. Free up space and try again.'
      : message}</p>}
    {presets.map(p => {
      const two = p.look.renderer === '2d'
      const room = p.look.decor === 'auto' ? t.decorAuto : t.decors[p.look.decor]
      const lit = !two && (p.look.decor === 'auto' || !LOOKS[p.look.decor].tod)
      const time = lit && p.look.light === 'manual' && p.look.sunMinute !== undefined ? displayTime(p.look.sunMinute) : null
      const unavailable = locked.has(p.look.stones)
      return <div key={p.name} className="saved-look">
        <button className="recall-look" disabled={unavailable} onClick={() => {
          cancel(); apply({ hemisphere: undefined, sunMinute: undefined, ...appearance(p.look) }, p.pose); say(fr ? `« ${p.name} » appliqué` : `Applied “${p.name}”`)
        }}>
          <img src={two || p.look.decor === 'auto' ? thumb('stones', p.look.stones) : thumb('decor', p.look.decor)} alt="" />
          <span><b>{p.name}</b><small>{[two ? '2D' : room, time, lit && p.look.hemisphere === 'south' && t.sun.south, t.woods[p.look.wood], t.stoneSets[p.look.stones]].filter(Boolean).join(' · ')}</small></span>
          <Icon name="chevron-right" />
        </button>
        {unavailable && <p className="quiet">{condition(p.look.stones)}</p>}
        {request?.item === p && !editing ? <div className="confirm-look">
          <p>{request.action === 'replace' ? fr ? 'Remplacer par la vue actuelle ?' : 'Replace with the current view?' : fr ? 'Supprimer cet atelier ?' : 'Remove this workshop?'}</p>
          <button className="link" onClick={cancel}>{t.cancel}</button>
          <button className="btn accent" onClick={commit}>{request.action === 'replace' ? replace : remove}</button>
        </div> : <div className="look-actions">
          {([['rename', rename], ['replace', replace], ['remove', remove]] as const).map(([action, label]) =>
            <button key={action} onClick={() => {
              say(''); confirm({ item: p, action }); setDraft(action === 'rename' ? p.name : '')
              if (action === 'rename') requestAnimationFrame(() => {
                const field = document.querySelector<HTMLInputElement>('#preset-name')
                field?.focus(); field?.select()
              })
            }}>{label}</button>)}
        </div>}
      </div>
    })}
  </div>
}

type Collection = 'decor' | 'stones' | 'goban' | 'wood'
type Section = 'collection' | 'effects' | 'saved'
export function Atelier(props: Props) {
  const { look, apply, autoDecor, reset, locked, renew, pose } = props
  const fr = lang === 'fr', three = look.renderer === '3d'
  const [tab, setTab] = useState<Section>('collection')
  const [section, choose] = useState<Collection>(three ? 'decor' : 'stones')
  const collections: [Collection, string][] = []
  if (three) collections.push(['decor', t.decor])
  collections.push(['stones', t.stonesLabel])
  if (three && readyShapes().length > 1) collections.push(['goban', t.gobanLabel])
  if (readyWoods().length > 1) collections.push(['wood', t.woodLabel])
  const collection = collections.some(([k]) => k === section) ? section : 'stones'
  const tabs: [Section, string][] = [['collection', 'Collections']]
  if (three) tabs.push(['effects', fr ? 'Ambiance' : 'Atmosphere'])
  tabs.push(['saved', fr ? 'Mes ateliers' : 'My workshops'])
  const active = !three && tab === 'effects' ? 'collection' : tab
  const fixed = LOOKS[look.decor === 'auto' ? autoDecor : look.decor].tod !== null
  const moods = ambiances(locked)
  return <section className="atelier" id="atelier">
    <Camera look={look} apply={apply} reset={reset} />
    {!isMobile && three && look.camera === 'contemplation' && <div className="camera-frame" role="group" aria-label={fr ? 'Cadrage' : 'Framing'}>
      <button onClick={() => apply({}, { ...HOME, zoom: WIDE_ZOOM })}>{fr ? 'Plan large' : 'Wide shot'}</button>
      {([['↶', fr ? 'Tourner à gauche' : 'Turn left', 'yaw', -.1], ['↷', fr ? 'Tourner à droite' : 'Turn right', 'yaw', .1],
        ['↑', fr ? 'Relever la caméra' : 'Raise camera', 'tilt', -.075], ['↓', fr ? 'Abaisser la caméra' : 'Lower camera', 'tilt', .075],
        ['−', fr ? 'Éloigner' : 'Zoom out', 'zoom', 1.1], ['+', fr ? 'Rapprocher' : 'Zoom in', 'zoom', 1 / 1.1]] as const)
        .map(([icon, title, key, step]) => <button key={icon} aria-label={title} title={title} onClick={() => {
          const p = pose()
          apply({}, { ...p, [key]: key === 'zoom' ? p.zoom * step : p[key] + step })
        }}>{icon}</button>)}
    </div>}
    <Seg label={t.atelier} value={active} options={tabs} set={setTab} />
    {active === 'saved' ? <SavedLooks {...props} /> : active === 'effects' ? <div className="opts">
      <SunDial look={look} apply={apply} preview={props.previewSun} fixed={fixed} />
      <Switch label={t.highContrast} on={look.highContrast} toggle={() => apply({ highContrast: !look.highContrast })} />
      <Switch label={t.depthOfField} title={t.depthOfFieldHint} on={look.depthOfField} toggle={() => apply({ depthOfField: !look.depthOfField })} />
      <Switch label={t.ambientSound} title={t.ambientSoundHint} on={look.ambientSound} toggle={() => apply({ ambientSound: !look.ambientSound })} />
      {!isMobile && <Switch label={t.opponentHand} title={t.opponentHandHint} on={look.opponentHand} toggle={() => apply({ opponentHand: !look.opponentHand })} />}
      {moods.length > 0 && <div className="field">
        <div className="lab"><span>{t.ambiancesLabel}</span><span /></div>
        <Gallery label={t.ambiancesLabel} value={moods.find(a => a.decor === look.decor && a.stones === look.stones && (!a.goban || a.goban === look.goban))?.id ?? null}
          set={id => { const a = moods.find(m => m.id === id)!; apply({ decor: a.decor, stones: a.stones, ...(a.goban && { goban: a.goban }) }) }}
          options={moods.map(a => [a.id, t.ambiances[a.id], `${t.decors[a.decor]} · ${t.stoneSets[a.stones]}`, thumb('decor', a.decor)])} />
      </div>}
    </div> : <div className="collections">
      <Seg label={fr ? 'Matières et décor' : 'Materials and room'} value={collection} options={collections} set={choose} />
      {collection === 'decor' && <Gallery label={t.decor} value={look.decor} set={decor => apply({ decor })}
        options={[['auto', t.decorAuto, t.decorAutoHint, thumb('decor', autoDecor)], ...readyDecors().map(d => [d, t.decors[d], t.decorHints[d], thumb('decor', d)] as const)]} />}
      {collection === 'stones' && <>
        {look.stones === 'famille' && renew && <button className="link renew" onClick={renew}>{t.renewStones}</button>}
        <Gallery label={t.stonesLabel} value={look.stones} set={stones => { if (!locked.has(stones)) apply({ stones }) }}
          options={readySets().map(s => [s, t.stoneSets[s], t.stoneHints[s], thumb('stones', s), locked.has(s) ? condition(s) : undefined])} />
      </>}
      {collection === 'goban' && <Gallery label={t.gobanLabel} value={look.goban} set={goban => apply({ goban })}
        options={readyShapes().map(g => [g, t.gobans[g], t.gobanHints[g], thumb('goban', g)])} />}
      {collection === 'wood' && <Gallery label={t.woodLabel} value={look.wood} set={wood => apply({ wood })}
        options={readyWoods().map(w => [w, t.woods[w], t.woodHints[w], thumb('wood', w)])} />}
    </div>}
  </section>
}
