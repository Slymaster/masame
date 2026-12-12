"""Local Vite smoke test for a rendered board, the mixer and the close handshake.

Usage: python tests/performance_ui.py http://127.0.0.1:1420 [--webkit] [--3d]
Disposable browser context. One delayed mock response exercises the overlap
counter without running KataGo. These samples are not native GPU benchmarks.
"""
import json
import sys
from playwright.sync_api import sync_playwright, expect

url = next((v for v in sys.argv[1:] if v.startswith("http")), "http://127.0.0.1:1420")
mode = "3d" if "--3d" in sys.argv else "2d"
engine = "webkit" if "--webkit" in sys.argv else "chromium"


def run(browser):
    page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="no-preference")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    game = {"id": "two-demo", "source": "two", "me": 0, "date": 123, "size": 19, "komi": 6.5,
            "handicap": 0, "black": {"name": "", "rank": ""}, "white": {"name": "", "rank": ""}}
    current = {"id": "two-demo", "cursor": 1, "clock": None, "bot": None, "handicap": 0}
    commands = {
        "library_list": {"ok": [game]}, "library_current_read": {"ok": current},
        "library_read": {"ok": "(;GM[1]SZ[19]KM[6.5];B[dd])"},
        "library_checkpoint": {"ok": None, "delay": 180}, "library_flush_ack": {"ok": True},
        "library_flush_pending": {"ok": 820},
        "profile_pending": {"ok": None}, "profile_daily": {"ok": None},
        "profile_status": {"ok": {"previous": False, "daily": False}},
        "engine_analyze": {"ok": {}, "delay": 1400},
    }
    settings = {"renderer": mode, "opponent": "human", "coords": True, "autoUpdate": False,
                "light": "afternoon", "decor": "atelier", "lang": "en", "langChosen": True}
    page.add_init_script("localStorage.setItem('baduk.settings'," + json.dumps(json.dumps(settings)) + ");"
                         "sessionStorage.setItem('baduk.devMock'," + json.dumps(json.dumps({"commands": commands})) + ");")
    page.goto(url)
    # Native WM_CLOSE can arrive before the WebView subscribes after an update.
    page.wait_for_function("""window.__badukMock?.calls.some(c => c.cmd === 'library_flush_ack' &&
      c.args.ticket === 820 && c.args.ok === true) && document.body.inert""")
    page.evaluate("""() => {
      window.__badukMock.emit('library-flush', 820)
      window.__badukMock.emit('library-resume')
    }""")
    page.wait_for_function("!document.body.inert")
    board = page.locator("canvas")
    expect(board).to_have_attribute("data-r", mode, timeout=60000)
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=90000)
    page.wait_for_function("window.__badukState?.signMap?.[3]?.[3] === 1")
    page.evaluate("""async () => {
      await document.fonts.ready
      for (let i=0; i<6; i++) await new Promise(r => requestAnimationFrame(r))
      // Reuse Vite's exact module URL, including any hot-reload version.
      const loaded = path => performance.getEntriesByType('resource')
        .find(e => e.name.split('?')[0] === location.origin + path)?.name ?? path
      const { studioMeter: m, heapMiB, engineRequest } = await import(loaded('/src/studioMetrics.ts'))
      const { call } = await import(loaded('/src/katago.ts'))
      window.measure = () => ({ ...m.snapshot(performance.now()), heapMiB: heapMiB() })
      window.duringQuery = () => { void engineRequest(() => call('engine_analyze', {query: {}})) }
      m.reset()
    }""")

    def place(x, y):
        point = board.evaluate("""async (c,[x,y]) => {
          if (c.dataset.r === '3d') { const [a,b] = window.__badukView.debug.project(x,y); return {x:a,y:b} }
          const {geom} = await import('/src/board/BoardView.ts')
          const g=geom(c.clientWidth,19,true,devicePixelRatio)
          return {x:g.P[x],y:g.P[y]}
        }""", [x, y])
        board.click(position=point)
        page.wait_for_function("([x,y]) => window.__badukState.signMap[y][x] !== 0", arg=[x, y])
        # The 650 ms rejection animation keeps the motion sample measurable
        # even if the short first placement was spent compiling shaders.
        page.evaluate("""() => new Promise(resolve => requestAnimationFrame(() => {
          window.__badukView.shake([10,10], 1)
          resolve()
        }))""")

    place(9, 9)
    page.wait_for_function("measure().alone.n > 0 && measure().phase !== 'motion'")
    if mode == '2d':
        page.wait_for_function("measure().idleMs > 400")
    page.evaluate("duringQuery()")
    place(8, 9)
    page.wait_for_function("measure().parallel.n > 0 && measure().latency.n === 1 && measure().phase !== 'motion'")
    result = page.evaluate("measure()")
    assert result['renderer'] == mode.upper()
    assert result['motion']['n'] <= 360 and result['motion']['p95'] > 0
    assert result['pending'] == 0 and result['errors'] == 0
    # A synthetic host request waits for the delayed checkpoint before it receives its ticket.
    page.evaluate("""() => { window.ticketAt = performance.now(); window.__badukMock.emit('library-flush', 821) }""")
    page.wait_for_function("""window.__badukMock.calls.some(c => c.cmd === 'library_flush_ack' &&
      c.args.ticket === 821 && c.args.ok === true)""")
    assert page.evaluate("performance.now() - ticketAt >= 170 && document.body.inert")
    page.evaluate("window.__badukMock.emit('library-resume')")
    page.locator(".doors button").last.click()
    page.get_by_text("Sound and performance", exact=True).click()
    stones = page.get_by_role("slider", name="Stones and bowls")
    stones.press("Home")
    page.get_by_role("slider", name="Ambience").press("ArrowLeft")
    assert page.evaluate("JSON.parse(localStorage.getItem('masame.studio'))") == {"v": 1, "stones": 0, "ambient": 99}
    page.get_by_text("Local measurements", exact=True).click()
    expect(page.get_by_text("Reset measurements", exact=True)).to_be_visible()
    page.get_by_text("Reset measurements", exact=True).click()
    assert page.evaluate("measure().latency.n === 0")
    assert page.evaluate("window.__badukMock.calls.filter(c => c.cmd === 'library_flush_ack').map(c=>c.args.ticket)") == [820, 821]
    assert not errors, errors
    print(json.dumps({"browser": engine, "simulatedEngine": True, **result}, ensure_ascii=False))
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.webkit.launch() if engine == "webkit" else p.chromium.launch(
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        try:
            run(b)
        finally:
            b.close()
