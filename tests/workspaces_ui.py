"""Vanilla Vite, no real profiles. Pass a URL, optionally --webkit or --3d."""
import json
import sys
from playwright.sync_api import sync_playwright, expect

URL = next((v for v in sys.argv[1:] if v.startswith("http")), "http://127.0.0.1:1420")
MODE = "3d" if "--3d" in sys.argv else "2d"


def point(page, x, y):
    canvas = page.locator("canvas")
    xy = canvas.evaluate("""async(c,[x,y])=>{
      if(c.dataset.r==='3d') { const p=window.__badukView.debug.project(x,y); return {x:p[0],y:p[1]} }
      const {geom}=await import('/src/board/BoardView.ts')
      const g=geom(c.clientWidth,window.__badukState.signMap.length,true,devicePixelRatio)
      return {x:g.P[x],y:g.P[y]}
    }""", [x, y])
    canvas.click(position=xy)


def exercise(browser):
    errors = []
    page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="reduce")
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Reproducible simulator replies for an original 9x9 teaching example. No strength claim.
    record = "(;FF[4]GM[1]SZ[9]RU[Japanese]KM[6.5];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])"
    def reply(lead, n):
        return {"ok": {"rootInfo": {"winrate": 0.5, "visits": n, "scoreLead": lead},
                       "moveInfos": [{"move": "H8", "order": 0, "pv": ["H8"]}]}}
    commands = {"take_opened": {"ok": {"name": "lesson.sgf", "text": record}},
                "networks_state": {"ok": {"active": "test-net", "human": "human", "installed": []}},
                "engine_status": {"ok": {"state": "ready"}},
                "engine_analyze": [reply(-2, 100), reply(1, 100), reply(-3, 400), reply(1, 400)]}
    settings = {"renderer": MODE, "opponent": "human", "coords": True, "autoUpdate": False}
    page.add_init_script("localStorage.setItem('baduk.settings'," + json.dumps(json.dumps(settings)) + ");"
                         "sessionStorage.setItem('baduk.devMock'," + json.dumps(json.dumps({"commands": commands})) + ");")
    page.goto(URL)
    board = page.locator("canvas")
    bar = page.locator(".workspaces button")
    def button(name):
        return page.get_by_role("button", name=name, exact=True)
    def ready():
        expect(page.get_by_role("slider", name="History")).to_have_value("6")
        if MODE == "3d":
            page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity === '1'", timeout=90000)
    ready()
    original = page.evaluate("window.__badukState.signMap")
    page.keyboard.press("Tab")
    expect(board).to_be_focused()
    page.keyboard.press("ArrowLeft")
    expect(page.locator(".board-cursor")).to_contain_text("D5")
    page.keyboard.press("q")
    expect(page.locator(".card")).to_be_hidden()
    expect(board).not_to_be_focused()
    page.keyboard.press("Escape")
    expect(page.locator(".card")).to_be_visible()
    page.keyboard.press("q")
    page.mouse.dblclick(420, 400)
    expect(page.locator(".card")).to_be_visible()
    assert page.evaluate("window.__badukState.signMap") == original
    bar.nth(2).click()
    point(page, 3, 4)
    point(page, 4, 3)
    expect(board).not_to_be_focused()
    expect(page.locator(".folio")).to_contain_text("KataGo favours B")
    page.get_by_text("Inspect evidence").click()
    expect(page.locator(".folio")).to_contain_text("400")
    button("Explore A").click()
    expect(page.get_by_role("slider", name="Study position")).to_have_value("7")
    note = page.locator("textarea")
    note.fill("Étude D5 ] 星")
    note.press("Escape")
    button("Undo").click()
    expect(note).to_have_value("")
    button("Redo").click()
    expect(note).to_have_value("Étude D5 ] 星")
    bar.first.click()
    expect(page.get_by_role("slider", name="History")).to_have_value("6")
    assert page.evaluate("window.__badukState.signMap") == original
    page.reload()
    ready()
    bar.nth(1).click()
    expect(note).to_have_value("Étude D5 ] 星")
    bar.nth(3).click()
    page.get_by_text("First steps", exact=True).first.click()
    for step, points in enumerate([[(3, 5)], [(3, 4), (3, 6)], [(3, 4)], [(3, 4)], [(1, 1)]]):
        for v in points:
            point(page, *v)
        if step >= 2:
            after = page.evaluate("window.__badukState.signMap")
            page.get_by_role("radio", name="Before the move").click()
            expect(page.locator(".lesson-group")).to_contain_text("1 liberty")
            assert page.evaluate("window.__badukState.signMap") != after
            page.get_by_role("radio", name="After the move").click()
            assert page.evaluate("window.__badukState.signMap") == after
        button("Continue").click()
    button("Pass").click()
    button("27").click()
    expect(page.locator(".folio")).to_contain_text("nine points each")
    button("18").click()
    button("Continue").click()
    for v in [(2, 5), (3, 6), (4, 5), (3, 4)]:
        point(page, *v)
    expect(button("Play on 9 × 9")).to_be_visible()
    assert page.evaluate("window.__badukState.captures.black") == 1
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='engine_analyze').length") == 0
    assert not errors, errors
    page.close()
    print("Keyboard, silence, A/B, independent study, SGF notes, resume, six lessons and guided game passed", MODE)


def export_study(browser):
    page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="reduce", locale="en-US")
    page.add_init_script("localStorage.setItem('baduk.settings',JSON.stringify({renderer:'2d',opponent:'human',lang:'en',langChosen:true}))")
    page.goto(URL)
    page.get_by_role("button", name="Workspace Analyze").click()
    expect(page.get_by_role("button", name="Choose a network")).to_be_visible()
    page.get_by_role("button", name="Workspace Study").click()
    page.locator("textarea").fill("My study, with variations 星")
    page.get_by_role("button", name="Share", exact=True).click()
    with page.expect_download() as download:
        page.get_by_role("button", name="Save the game (SGF)").click()
    assert download.value.suggested_filename == "Masame-study.sgf"
    assert "C[My study, with variations 星]" in download.value.path().read_text(encoding="utf-8")
    page.evaluate("""() => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File(['(;SZ[13];B[dd])'], 'fresh.sgf'))
      window.dispatchEvent(new DragEvent('drop', {dataTransfer}))
    }""")
    page.wait_for_function("window.__badukState.signMap.length === 13")
    expect(page.locator(".folio")).to_have_count(0)
    page.get_by_role("button", name="Workspace Study").click()
    page.get_by_role("button", name="Resume draft").click()
    expect(page.locator("textarea")).to_have_value("My study, with variations 星")
    page.close()
    print("Missing network, SGF share, replacement game and draft recovery passed")


def phones(browser):
    for ua in ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "Mozilla/5.0 (Linux; Android 15)"]:
        page = browser.new_page(viewport={"width": 390, "height": 820}, is_mobile=True, has_touch=True, user_agent=ua)
        page.goto(URL)
        expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
        expect(page.locator(".workspaces")).to_have_count(0)
        expect(page.locator(".doors button")).to_have_count(4)
        page.wait_for_function("window.__badukState?.signMap.length === 19")
        cell = page.locator("canvas")
        cell.tap()
        cell.tap()
        page.wait_for_function("window.__badukState.signMap[9][9] !== 0")
        page.close()
    print("Mobile viewport and tap confirmation passed on both user agents")


def cjk_fonts(browser):
    for lang, tag, expected, forbidden in [
        ("zh", "zh-CN", "Microsoft YaHei UI", "Yu Gothic"),
        ("ja", "ja", "Yu Gothic UI", "Microsoft YaHei"),
        ("ko", "ko", "Malgun Gothic", "Yu Gothic"),
    ]:
        page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="reduce")
        page.add_init_script(f"localStorage.setItem('baduk.settings',JSON.stringify({{renderer:'2d',opponent:'human',lang:{lang!r},langChosen:true}}))")
        page.goto(URL)
        page.wait_for_function("window.__badukState && document.querySelector('.meta')")
        info = page.evaluate("""() => {
          const pick = sel => {
            const el = document.querySelector(sel)
            if (!el) return null
            const s = getComputedStyle(el)
            return { family: s.fontFamily, synthStyle: s.fontSynthesisStyle, style: s.fontStyle }
          }
          return { lang: document.documentElement.lang, meta: pick('.meta'), act: pick('.act'), state: pick('.state') }
        }""")
        assert info["lang"] == tag, info
        for k in ("meta", "act", "state"):
            assert expected in info[k]["family"], (lang, k, info[k])
            assert forbidden not in info[k]["family"], (lang, k, info[k])
            assert info[k]["synthStyle"] == "none", (lang, k, info[k])
        if lang == "zh":
            page.locator(".theme-open").click()
            page.wait_for_selector(".theme-grid small")
            small = page.evaluate("getComputedStyle(document.querySelector('.theme-grid small')).fontFamily")
            assert expected in small and forbidden not in small, small
            fonts = set()
            for key in ["celadon", "washi", "laque", "brume", "prune", "indigo"]:
                if not page.locator(".theme-grid").is_visible():
                    page.locator(".theme-open").click()
                    page.wait_for_selector(".theme-grid")
                page.locator(f"[data-choice={key}]").click()
                page.wait_for_function("k => document.documentElement.dataset.theme === k", arg=key)
                fam = page.evaluate("getComputedStyle(document.body).fontFamily")
                assert expected in fam and forbidden not in fam, (key, fam)
                fonts.add(fam)
                if key == "washi":
                    assert page.evaluate("getComputedStyle(document.querySelector('.state')).fontStyle") == "normal"
            assert len(fonts) == 6, fonts
        page.close()
    print("Locale-specific CJK font fallbacks across themes passed")


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.webkit.launch() if "--webkit" in sys.argv else p.chromium.launch(
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        exercise(browser)
        if MODE == "2d":
            export_study(browser)
            phones(browser)
            cjk_fonts(browser)
        browser.close()
