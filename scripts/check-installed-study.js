// Injected only into disposable CI profiles. A second executable must reopen the same
// annotated branch and display the note entered through the study editor, not just a marker.
async function verifyInstalledStudy(before) {
  const key = 'masame.studyDraft'
  const note = 'D4 · Une seule liberté. Étudier la réponse en D5.'
  const wait = async read => {
    for (let n = 0; n < 160; n++) {
      const value = read()
      if (value) return value
      await new Promise(resolve => setTimeout(resolve, 75))
    }
    throw Error('Missing study control')
  }
  const study = await wait(() => document.querySelector('.workspaces button:nth-child(2):enabled'))
  if (before) {
    if (localStorage.getItem(key) !== null) throw Error('Refusing to replace an existing draft')
    const sgf = '(;GM[1]FF[4]CA[UTF-8]SZ[9]GN[Reading D4];B[cf];W[df];B[dg];W[gg];B[ef](;W[cd])(;W[fc]TR[df]LB[de:A]C[D4]))'
    const position = { sgf, cursor: 6, path: [0, 0, 0, 0, 0, 1] }
    localStorage.setItem(key, JSON.stringify({ v: 1, source: position, work: position }))
  }
  const raw = localStorage.getItem(key)
  if (!raw) throw Error('Draft missing after installation')
  const { work } = JSON.parse(raw)
  if (work.cursor !== 6 || work.path.join('.') !== '0.0.0.0.0.1' || !work.sgf.includes('TR[df]') ||
      !work.sgf.includes('LB[de:A]') || !work.sgf.includes('W[cd]')) throw Error('Draft branch or markup changed')
  study.click()
  const preview = await wait(() => document.querySelector('.draft-position'))
  if (!preview.querySelector('image') || !preview.querySelector('[data-point="F7"][data-color="-1"]') ||
      !preview.textContent.includes('Reading D4') || !preview.textContent.includes(before ? 'D4' : note)) {
    throw Error('Wrong annotated study preview')
  }
  document.querySelector('.saved-study + .ink-action').click()
  const editor = await wait(() => document.querySelector('.folio textarea'))
  if (editor.value !== (before ? 'D4' : note) || document.querySelector('.folio .tl input[type=range]').value !== '6') {
    throw Error('Study cursor or note changed')
  }
  if (before) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, note)
    editor.dispatchEvent(new Event('input', { bubbles: true }))
    await wait(() => JSON.parse(localStorage.getItem(key)).work.sgf.includes(note))
  }
  document.querySelector('.workspaces button:first-child').click()
  await wait(() => !document.querySelector('.folio'))
  if (!before && localStorage.getItem(key) !== raw) throw Error('Opening a draft changed it')
}
