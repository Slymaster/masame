// Only for disposable, model-free Windows and AppImage installations. The first
// run creates a record through the UI. The second process must read it from disk.
async function verifyInstalledInitiation(before) {
  const invoke = (name, args = {}) => window.__TAURI_INTERNALS__.invoke(name, args)
  const wait = async (label, read) => {
    for (let n = 0; n < 150; n++) {
      const value = await read()
      if (value) return value
      await new Promise(resolve => setTimeout(resolve, 80))
    }
    throw Error('Initiation check timed out: ' + label)
  }
  const control = selector => wait(selector, () => document.querySelector(selector))
  const click = async selector => (await control(selector)).click()
  const key = 'masame.qa.initiation'
  const draft = localStorage.getItem('masame.studyDraft')
  const previous = JSON.parse(localStorage.getItem(key))
  const list = () => invoke('library_list')
  const current = () => invoke('library_current_read')
  const sgf = id => invoke('library_read', { id })

  if ((await invoke('networks_state')).active) throw Error('Expected a model-free profile')
  let id
  if (before) {
    if (previous || (await list()).length || await current()) throw Error('Expected an empty test library')
    await click('.doors button:first-child')
    await click('.sheet .initiation-start:enabled')
    const coach = await control('.body > .coach-options select')
    coach.value = 'advanced'
    coach.dispatchEvent(new Event('change', { bubbles: true }))
    await click('.acts button[title="P"]:enabled')
    const checkpoint = await wait('single reply after pass', async () => {
      const c = await current()
      return c?.cursor === 2 && c
    })
    if (!checkpoint.bot?.initiation || checkpoint.bot.sign !== -1 || checkpoint.clock !== null) {
      throw Error('Wrong opponent, side or clock in native checkpoint')
    }
    id = checkpoint.id
    await click('.acts .act:last-child:enabled')
    await wait('result', async () => (await list()).some(e => e.id === id && e.result))
  } else {
    if (!previous?.id) throw Error('Missing reference game after installation')
    id = previous.id
    await click('.doors button:nth-child(3)')
    await click('.lib-row:enabled')
  }
  const entries = await list()
  const entry = entries[0]
  if (entries.length !== 1 || entry.id !== id || entry.size !== 9 || !entry.initiation || entry.me !== 1 ||
      entry.result !== 'W+R' || entry.resume || entry.black.rank || entry.white.rank || await current()) {
    throw Error('Native library lost its unrated game, result or final checkpoint')
  }
  const record = await sgf(id)
  if (!record.includes('RE[W+R]') || !record.includes(';B[]') || !/;W\[[a-i]{2}\]/.test(record) ||
      (record.match(/;[BW]\[/g) || []).length !== 2 || /[BW]R\[/.test(record)) {
    throw Error('Unexpected SGF, duplicate reply or fictitious rank')
  }
  if (JSON.parse(localStorage.getItem('masame.coach'))?.mode !== 'advanced') throw Error('Coach setting lost')
  await click('.coach-recap:enabled')
  const outcome = (await control('.coach-outcome')).textContent
  if (!outcome || (!before && (previous.outcome !== outcome || previous.record !== record))) {
    throw Error('Game or recap changed across installations')
  }
  await click('.acts button:last-child')
  await wait('return to game', () => !document.querySelector('.coach-review'))
  if (await sgf(id) !== record || localStorage.getItem('masame.studyDraft') !== draft) {
    throw Error('Recap modified the game or annotated study')
  }
  if (before) localStorage.setItem(key, JSON.stringify({ id, outcome, record }))
}
