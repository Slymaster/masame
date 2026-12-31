import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import { openSgfFile } from '../files'
import type { Game } from '../game'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { assistanceGuard } from '../ogsSafety'
import { invalidFile, Steps } from './controls'
import { adjacent, finished, readFinished, type Direction } from './logic'
import { compareVoices, type Disagreement, type Note } from './voices'

function Fragment({ id, note }: { id: string; note: Note }) {
  return <div className="s13-voice">
    <b>{id}</b>
    <div>{note.text.map((text, i) => <p dir="auto" key={i}>{text}</p>)}
      {note.symbols.length > 0 && <p>{note.symbols.join(' · ')}</p>}
      {!note.text.length && !note.symbols.length && <em>{ui('Sans annotation', 'No annotation', 'Sin anotación', 'Sem anotação', '无注释')}</em>}
    </div>
  </div>
}

export function Voices({ game, rows, setOther, go, browse }: {
  game: Game; rows?: Disagreement[]; setOther: (game?: Game) => void; go: (i: number) => void; browse: (d: Direction) => void
}) {
  const [issue, setIssue] = useState<'file' | 'line'>()
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  useLayoutEffect(() => () => { generation.current++ }, [game])
  const read = async () => {
    const id = ++generation.current, allowed = assistanceGuard(game)
    const live = () => id === generation.current && allowed()
    setBusy(true); setIssue(undefined)
    try {
      const text = await openSgfFile()
      if (!live() || text === null) return
      const other = readFinished(text)
      if (!other) { setIssue('file'); return }
      const compared = compareVoices(game, other)
      if (!compared.rows) { setIssue('line'); return }
      setOther(other)
      if (compared.rows.length) go(compared.rows[0].at)
    } catch { if (live()) setIssue('file') }
    finally { if (live()) setBusy(false) }
  }
  const indices = rows?.map(r => r.at) ?? []
  const at = indices.indexOf(game.cursor), item = rows?.[at]
  const ply = (d: Direction) => {
    const pos = adjacent(indices, game.cursor, d)
    return pos === undefined ? undefined : game.moveNumber(pos)
  }
  if (!finished(game)) return <p role="status">{ui('Ouvre d’abord une partie terminée avec son résultat.',
    'First open a finished game with a result.', 'Abre primero una partida terminada con resultado.',
    'Abra primeiro uma partida terminada com resultado.', '请先打开一盘已结束且有结果的棋谱。')}</p>
  return <>
    <p>{ui('A est l’étude ouverte. Compare ses notes et repères avec un autre SGF de la même partie.',
      'A is the open study. Compare its notes and marks with another SGF of the same game.',
      'A es el estudio abierto. Compara sus notas y marcas con otro SGF de la misma partida.',
      'A é o estudo aberto. Compare as notas e marcas com outro SGF da mesma partida.', 'A 是当前研究。打开同一对局的另一份 SGF，对比注释和标记。')}</p>
    <div className="s13-line">
      <button type="button" disabled={busy} onClick={read}><Icon name="book" />
        {rows ? ui('Changer de SGF B', 'Replace SGF B', 'Cambiar SGF B', 'Trocar SGF B', '更换 SGF B')
          : ui('Ouvrir le SGF B', 'Open SGF B', 'Abrir SGF B', 'Abrir SGF B', '打开 SGF B')}</button>
      {rows && <button type="button" disabled={busy} onClick={() => { setOther(); setIssue(undefined) }}>{ui('Retirer B', 'Remove B', 'Quitar B', 'Retirar B', '移除 B')}</button>}
    </div>
    {issue && <p role="alert">{issue === 'file' ? invalidFile() : ui('Les lignes diffèrent. Vérifie la position initiale, les couleurs et tous les coups.',
      'Different lines. Check the setup, colours and all moves.',
      'Las líneas difieren. Comprueba la posición inicial, los colores y las jugadas.',
      'As linhas diferem. Confira a posição inicial, as cores e as jogadas.', '手顺不同。请检查初始局面、颜色及每一手棋。')}</p>}
    {rows && (rows.length === 0 ?
      <p role="status">{ui('Les annotations sont identiques sur cette ligne.', 'Annotations match on this line.',
        'Las anotaciones coinciden en esta línea.', 'As anotações coincidem nesta linha.', '本手顺的注释相同。')}</p> :
      <>
        <Steps prev={ply(-1)} next={ply(1)} onGo={browse}
          label={ui('Écarts', 'Differences', 'Diferencias', 'Diferenças', '不同之处') + ' ' + (item ? (at + 1) + ' / ' : '') + rows.length} />
        {item ? <div className="s13-pair" aria-live="polite">
          <b>{t.move(item.ply)}</b><Fragment id="A" note={item.a} /><Fragment id="B" note={item.b} />
        </div> : <p>{ui('Aucun écart ici.', 'No difference here.', 'Aquí no hay diferencias.', 'Nenhuma diferença aqui.', '此处没有不同。')}</p>}
      </>)}
  </>
}
