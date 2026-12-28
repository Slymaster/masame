// Injected into two disposable builds only. The packaged React UI and updater do the work.
const before = '1.0.901'
const after = '1.0.902'
const marker = 'masame.qa.appimage'
const settings = 'baduk.settings'
const saved = JSON.parse(localStorage.getItem(settings) || '{}')
localStorage.setItem(settings, JSON.stringify({ ...saved, opponent: 'human', renderer: '2d', autoUpdate: false, lang: 'en', langChosen: true }))

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function waitFor(read) {
  for (let n = 0; n < 300; n++) {
    const value = read()
    if (value) return value
    await pause(100)
  }
  throw Error('Expected update step not reached')
}
const button = label => waitFor(() => Array.from(document.querySelectorAll('section[aria-label="Updates"] button:enabled'))
  .find(b => b.textContent === label))
const version = () => window.__TAURI_INTERNALS__.invoke('plugin:app|version')
const dialog = 'dialog.update-modal[open]'

addEventListener('DOMContentLoaded', async () => {
  const settingsButton = await waitFor(() => document.querySelector('.doors button:last-child'))
  const current = await version()
  // Only the relaunched binary, in the same profile, can make the final check.
  if (current === after) {
    if (localStorage.getItem(marker) !== 'retry' || saved.autoUpdate !== false) return
  } else if (current !== before || localStorage.getItem(marker)) return

  await verifyInstalledStudy(current === before)
  await verifyInstalledInitiation(current === before)
  settingsButton.click()
  ;(await button('Check for updates')).click()
  if (current === after) return
  ;(await button('Install and restart')).click()
  await waitFor(() => Number(document.querySelector(`${dialog} [role=progressbar]`)?.getAttribute('aria-valuenow')) > 0)
  await pause(3500) // give the isolated X display time to paint the stalled transfer for the report
  ;(await waitFor(() => document.querySelector(`${dialog} button:enabled`))).click()
  await waitFor(() => document.querySelector('.update-panel .engine')?.textContent === 'Installation cancelled.')
  const retry = await button('Install and restart')
  await waitFor(() => document.activeElement === retry)
  if (document.querySelector(dialog) || await version() !== before) return
  localStorage.setItem(marker, 'retry')
  retry.click()
})
