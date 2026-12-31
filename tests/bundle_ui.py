"""Production chunks in a local browser. No real account, WebSocket, remote host or game."""
import functools
import http.server
import json
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = json.loads((ROOT / "src/ogs.fixture.json").read_text())["live"]["gamedata"]


class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def prepare(page, online):
    # A fixed Tauri response, the anonymised server fixture already used by Vitest, and a local socket.
    page.add_init_script("""(([online, game]) => {
      const settings = {renderer:'2d', opponent:'human', autoUpdate:false, lang:'en', langChosen:true}
      localStorage.setItem('baduk.settings', JSON.stringify(settings))
      // Both cases represent a returning OGS installation, with or without a still-valid session.
      localStorage.setItem('masame.ogs.device', 'test-device')
      const qa = window.checks = {calls:[], sockets:0, received:false, commands:[], rest:0}
      window.__TAURI_INTERNALS__ = {
        metadata:{currentWindow:{label:'main'}, currentWebview:{label:'main'}},
        transformCallback:() => 1, unregisterCallback:() => {},
        invoke:async (cmd,args) => {
          qa.calls.push(cmd)
          if (cmd === 'ogs_token') {
            if (!online) throw {code:'ogs_login_required'}
            return null
          }
          if (cmd === 'plugin:app|version') return '1.0.0'
          if (cmd === 'networks_state') return {active:'test', installed:[]}
          if (cmd === 'engine_status') return {state:'ready'}
          if (cmd === 'library_list') return []
          if (cmd === 'plugin:window|is_fullscreen') return false
          if (cmd === 'ogs_assistance') qa.blocked=args.blocked
          return null
        }
      }
      window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}}
      const original=window.fetch.bind(window)
      window.fetch = async (path, init) => {
        const url = new URL(path.url || path, location.href)
        if (url.origin === location.origin) return original(path, init)
        if (!online || url.origin !== 'https://online-go.com') throw Error('Unexpected external request')
        qa.rest++
        const reply=url.pathname==='/api/v1/ui/config' ? {user:game.players.white}
          : url.pathname==='/api/v1/me/games/' && url.searchParams.get('ended__isnull')==='true'
            ? {results:[{id:game.game_id, width:game.width, players:game.players}]} : {results:[]}
        return new Response(JSON.stringify(reply))
      }
      window.WebSocket=class extends EventTarget {
        static OPEN = 1
        readyState = 0
        constructor() {
          super()
          qa.sockets++
          setTimeout(() => {this.readyState=1;this.dispatchEvent(new Event('open'))}, 5)
        }
        send(raw) {
          const [cmd]=JSON.parse(raw)
          qa.commands.push(cmd)
          if (cmd==='game/connect') setTimeout(()=>{
            qa.received=true
            const payload=['game/'+game.game_id+'/gamedata',game]
            this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(payload)}))
          }, 10)
        }
        close() {this.readyState=3}
      }
    })(""" + json.dumps([online, FIXTURE]) + ")")


def exercise(browser, url, online):
    page = browser.new_page(viewport={"width": 1100, "height": 750}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    scripts, errors, remote = [], [], []
    page.on("pageerror", lambda exc: errors.append(type(exc).__name__))

    def filter_request(route):
        req = route.request
        if not req.url.startswith(url):
            remote.append(req.resource_type)
            route.abort()
            return
        if req.resource_type == "script":
            scripts.append(req.url.rsplit("/", 1)[-1])
        route.continue_()

    def count(name):
        return sum(part.startswith(name + "-") for part in set(scripts))

    page.route("**/*", filter_request)
    prepare(page, online)
    page.goto(url)
    page.wait_for_function("window.checks.calls.includes('ogs_token') && document.querySelector('.doors')")
    assert count("QuickFind") == 0 and count("ShareSheet") == 0
    if online:
        page.wait_for_function("window.checks.commands.includes('automatch/list')")
        assert count("goban-engine") == 1
        page.locator(".doors button").nth(2).click()
        page.locator(".game-row").first.click()
        page.wait_for_function("window.checks.received && window.checks.blocked")
        expect(page.locator(".tl input[type=range]")).to_have_value(str(len(FIXTURE["moves"])))
        expect(page.locator(".workspaces button").nth(2)).to_be_disabled()
        page.keyboard.press("a")
        assert not page.evaluate("window.checks.calls.includes('engine_analyze')")
        page.get_by_role("button", name="Share", exact=True).click()
        expect(page.locator(".share-board")).to_be_visible()
        expect(page.locator("#share-setup")).to_have_count(0)
        expect(page.locator("#share-sgf")).to_contain_text("keeps its origin")
        expect(page.locator(".share-record")).to_contain_text("Copy the OGS link")
        assert page.evaluate("window.checks.sockets") == 1
    else:
        # Escape on the first commit of a lazy sheet, before passive focus effects.
        # Keep the real keyboard check below on the subsequent opening.
        share = page.get_by_role("button", name="Share", exact=True)
        page.evaluate("""() => {
          window.checks.appeared = false
          const mounted = new MutationObserver(() => {
            if (!document.querySelector('.share-board')) return
            mounted.disconnect()
            window.checks.appeared = true
            window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape',cancelable:true}))
          })
          mounted.observe(document.body, {childList:true, subtree:true})
        }""")
        share.press("Enter")
        page.wait_for_function("window.checks.appeared")
        expect(page.locator(".share-board")).to_have_count(0)
        expect(share).to_be_focused()
        share.click()
        expect(page.locator(".share-board")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator(".share-board")).to_have_count(0)
        page.locator(".find-trigger").click()
        field = page.locator(".quick-find input")
        field.fill("workshop")
        field.press("Enter")
        expect(page.locator(".atelier")).to_be_visible()
        assert count("QuickFind") == 1
        assert count("goban-engine") == 0
        assert page.evaluate("window.checks.sockets===0 && window.checks.rest===0")
    assert count("ShareSheet") == 1
    assert not remote and not errors, (remote, errors)
    page.close()


if __name__ == "__main__":
    folder = ROOT / "dist"
    assert (folder / "index.html").exists(), "Run pnpm build first"
    serve = functools.partial(Local, directory=folder)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for driver in [pw.chromium, pw.webkit]:
                with driver.launch() as browser:
                    for online in [False, True]:
                        exercise(browser, f"http://127.0.0.1:{server.server_port}/", online)
                        print(driver.name, "signed-in fixture" if online else "offline", "passed", flush=True)
        finally:
            server.shutdown()
