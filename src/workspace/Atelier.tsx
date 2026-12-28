import { ui } from '../i18n/ui'
import { useState, useSyncExternalStore } from 'react'
import { ambiances } from '../board3d/auto'
import type { Decor } from '../board3d/decors'
import { readyShapes, readyWoods } from '../board3d/gobans'
import { HOME, LOOKS, WIDE_ZOOM, readyDecors, type Orbit } from '../board3d/logic'
import { readySets, STONE_DATA, type StoneSet } from '../board3d/stoneSets'
import { Gallery } from '../Gallery'
import { t } from '../i18n'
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
    say(editing ? (ui('Atelier renommé', 'Workshop renamed', 'Taller renombrado', 'Ateliê renomeado', '工坊已重命名')) : (ui('Atelier enregistré', 'Workshop saved', 'Taller guardado', 'Ateliê salvo', '工坊已保存')))
    cancel()
  }
  const commit = () => {
    if (!request) return
    const replace = request.action === 'replace'
    save(replace ? presets.map(p => p === request.item ? snapshot(p.name) : p) : presets.filter(p => p !== request.item))
    say(replace ? (ui('Cadrage et réglages actualisés', 'View and settings updated', 'Vista y ajustes actualizados', 'Visual e ajustes atualizados', '视角与设置已更新')) : (ui('Atelier supprimé', 'Workshop removed', 'Taller eliminado', 'Ateliê removido', '工坊已删除')))
    cancel()
  }
  const rename = ui('Renommer', 'Rename', 'Renombrar', 'Renomear', '重命名'), replace = ui('Remplacer', 'Replace', 'Reemplazar', 'Substituir', '替换'), remove = ui('Supprimer', 'Remove', 'Eliminar', 'Remover', '删除')
  return <div className="saved-looks">
    <p className="quiet">{ui('Retrouve le décor, les matières, la lumière et le cadrage de ton choix sur toutes tes parties.',
      'Recall a room, materials, lighting and camera angle in any game.',
      'Recupera el ambiente, los materiales, la luz y el ángulo de cámara en cualquier partida.',
      'Recupere o ambiente, os materiais, a luz e o ângulo da câmera em qualquer partida.', '在任意对局中一键恢复你保存的场景、材质、光影与视角。')}</p>
    {(!full || editing) && <form className="preset-form" onSubmit={e => { e.preventDefault(); submit() }}>
      <label htmlFor="preset-name">{editing ? rename : ui('Enregistrer la vue actuelle', 'Save current view', 'Guardar vista actual', 'Salvar visual atual', '保存当前视角')}</label>
      <input id="preset-name" maxLength={MAX_NAME} value={draft} placeholder={ui('Nom de l’atelier', 'Workshop name', 'Nombre del taller', 'Nome do ateliê', '工坊名称')}
        onChange={e => { setDraft(e.target.value); say('') }} aria-invalid={duplicate} />
      <button className="btn accent" disabled={!name || duplicate || name.length > MAX_NAME}>{editing ? rename : ui('Enregistrer', 'Save', 'Guardar', 'Salvar', '保存')}</button>
      {duplicate && <p className="quiet" role="alert">{ui('Ce nom est déjà pris.', 'This name is already in use.', 'Este nombre ya está en uso.', 'Este nome já está em uso.', '此名称已被使用。')}</p>}
      {editing && <button className="link" type="button" onClick={cancel}>{t.cancel}</button>}
    </form>}
    <div className="lab"><span>{ui('Mes ateliers', 'My workshops', 'Mis talleres', 'Meus ateliês', '我的工坊')}</span><span>{presets.length} / {MAX_PRESETS}</span></div>
    {(message || warning === 'save') && <p className="quiet" role="status">{warning === 'save'
      ? ui('Enregistrement local en attente. Réessaie après avoir libéré de l’espace.',
        'Local save pending. Free up space and try again.',
        'Guardado local pendiente. Libera espacio e inténtalo de nuevo.',
        'Salvamento local pendente. Libere espaço e tente de novo.', '本地保存待处理。请清理存储空间后重试。')
      : message}</p>}
    {presets.map(p => {
      const two = p.look.renderer === '2d'
      const room = p.look.decor === 'auto' ? t.decorAuto : t.decors[p.look.decor]
      const lit = !two && (p.look.decor === 'auto' || !LOOKS[p.look.decor].tod)
      const time = lit && p.look.light === 'manual' && p.look.sunMinute !== undefined ? displayTime(p.look.sunMinute) : null
      const unavailable = locked.has(p.look.stones)
      return <div key={p.name} className="saved-look">
        <button className="recall-look" disabled={unavailable} onClick={() => {
          cancel(); apply({ hemisphere: undefined, sunMinute: undefined, ...appearance(p.look) }, p.pose); say(ui(`« ${p.name} » appliqué`, `Applied “${p.name}”`, `Se aplicó «${p.name}»`, `“${p.name}” aplicado`, `已应用“${p.name}”`))
        }}>
          <img src={two || p.look.decor === 'auto' ? thumb('stones', p.look.stones) : thumb('decor', p.look.decor)} alt="" />
          <span><b>{p.name}</b><small>{[two ? '2D' : room, time, lit && p.look.hemisphere === 'south' && t.sun.south, t.woods[p.look.wood], t.stoneSets[p.look.stones]].filter(Boolean).join(' · ')}</small></span>
          <Icon name="chevron-right" />
        </button>
        {unavailable && <p className="quiet">{condition(p.look.stones)}</p>}
        {request?.item === p && !editing ? <div className="confirm-look">
          <p>{request.action === 'replace' ? ui('Remplacer par la vue actuelle ?', 'Replace with the current view?', '¿Reemplazar con la vista actual?', 'Substituir pelo visual atual?', '要用当前视角替换吗？') : ui('Supprimer cet atelier ?', 'Remove this workshop?', '¿Eliminar este taller?', 'Remover este ateliê?', '确定删除此工坊吗？')}</p>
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
  const three = look.renderer === '3d'
  const [tab, setTab] = useState<Section>('collection')
  const [section, choose] = useState<Collection>(three ? 'decor' : 'stones')
  const collections: [Collection, string][] = []
  if (three) collections.push(['decor', t.decor])
  collections.push(['stones', t.stonesLabel])
  if (three && readyShapes().length > 1) collections.push(['goban', t.gobanLabel])
  if (readyWoods().length > 1) collections.push(['wood', t.woodLabel])
  const collection = collections.some(([k]) => k === section) ? section : 'stones'
  const tabs: [Section, string][] = [['collection', 'Collections']]
  if (three) tabs.push(['effects', ui('Ambiance', 'Atmosphere', 'Ambiente', 'Ambiente', '氛围')])
  tabs.push(['saved', ui('Mes ateliers', 'My workshops', 'Mis talleres', 'Meus ateliês', '我的工坊')])
  const active = !three && tab === 'effects' ? 'collection' : tab
  const fixed = LOOKS[look.decor === 'auto' ? autoDecor : look.decor].tod !== null
  const moods = ambiances(locked)
  return <section className="atelier" id="atelier">
    <Camera look={look} apply={apply} reset={reset} />
    {!isMobile && three && look.camera === 'contemplation' && <div className="camera-frame" role="group" aria-label={ui('Cadrage', 'Framing', 'Encuadre', 'Enquadramento', '构图')}>
      <button onClick={() => apply({}, { ...HOME, zoom: WIDE_ZOOM })}>{ui('Plan large', 'Wide shot', 'Plano general', 'Plano geral', '广角')}</button>
      {([['↶', ui('Tourner à gauche', 'Turn left', 'Girar a la izquierda', 'Girar à esquerda', '向左旋转'), 'yaw', -.1], ['↷', ui('Tourner à droite', 'Turn right', 'Girar a la derecha', 'Girar à direita', '向右旋转'), 'yaw', .1],
        ['↑', ui('Relever la caméra', 'Raise camera', 'Subir la cámara', 'Elevar câmera', '抬高视角'), 'tilt', -.075], ['↓', ui('Abaisser la caméra', 'Lower camera', 'Bajar la cámara', 'Baixar câmera', '降低视角'), 'tilt', .075],
        ['−', ui('Éloigner', 'Zoom out', 'Alejar', 'Afastar', '拉远'), 'zoom', 1.1], ['+', ui('Rapprocher', 'Zoom in', 'Acercar', 'Aproximar', '拉近'), 'zoom', 1 / 1.1]] as const)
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
      <Seg label={ui('Matières et décor', 'Materials and room', 'Materiales y sala', 'Materiais e sala', '材质与场景')} value={collection} options={collections} set={choose} />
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
