"""Phone regressions on an isolated Masame Vite server. Run once per engine, optionally --webkit.
Uses synthetic settings, SGFs and bridge calls. Native upgrades are a separate qualification.
"""
import sys

from playwright.sync_api import expect, sync_playwright

from interface_ui import board, book_entry, finish, fits, launch


def start(browser, width=393, height=852, lang="fr", mode="2d", network=False, **kwargs):
    platform = "ios" if browser.browser_type.name == "webkit" else "android"
    page, errors = launch(browser, mobile=platform, lang=lang, mode=mode, network=network, **kwargs)
    page.set_default_timeout(15000)
    page.set_viewport_size({"width": width, "height": height})
    top, bottom = (20, 0) if width <= 330 else (59, 34)
    page.add_style_tag(content=f":root{{--safe-t:{top}px!important;--safe-b:{bottom}px!important}}")
    return page, errors


def tap_point(page, x, y, count=2):
    canvas = page.locator("canvas")
    position = canvas.evaluate("""async (canvas, [x,y]) => {
      if (canvas.dataset.r === '3d') {
        const [left, top] = window.__badukView.debug.project(x,y)
        return {x:left,y:top}
      }
      const {geom} = await import('/src/board/BoardView.ts')
      const g = geom(canvas.clientWidth, window.__badukState.signMap.length, true, devicePixelRatio)
      return {x:g.P[x],y:g.P[y]}
    }""", [x, y])
    for _ in range(count):
        canvas.tap(position=position)


def free_hand(page, kind):
    # Real taps above exercise the browser. Separate pointer streams exercise cancellation
    # and pinching even where a browser driver's touchscreen only exposes taps.
    page.locator("canvas").evaluate("""(canvas, kind) => {
      const r = canvas.getBoundingClientRect(), cx=r.x+r.width/2, cy=r.y+r.height/2
      const fire = (event,id,dx,dy) => canvas.dispatchEvent(new PointerEvent('pointer'+event, {
        pointerId:id, pointerType:'touch', clientX:cx+dx, clientY:cy+dy, bubbles:true
      }))
      if (kind === 'pinch') {
        fire('down',1,-35,0); fire('down',2,35,0)
        fire('move',1,-52,14); fire('move',2,69,14)
        fire('up',1,-52,14); fire('up',2,69,14)
      } else {
        fire('down',1,0,0)
        if (kind === 'turn') { fire('move',1,64,18); fire('up',1,64,18) }
        else { fire('cancel',1,0,0); fire('up',1,0,0) }
      }
    }""", kind)


def camera(page):
    return page.evaluate("window.__badukView.cameraPose()")


def ready(page):
    page.wait_for_function("""document.querySelector("canvas[data-r='3d'][data-ready='true']")
      && document.querySelector("canvas").style.opacity === '1'""", timeout=60000)
    expect(page.locator(".board-loading")).to_be_hidden()


def workshop(browser):
    page, errors = start(browser, mode="3d")
    original = board(page)
    # An old profile could contain '3d' even though phones could only display 2D.
    expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
    page.locator(".mobile-look").tap()
    expect(page.locator(".studio-back")).to_be_visible()
    expect(page.locator(".doors")).to_be_hidden()
    page.get_by_role("radio", name="Caméra libre", exact=True).tap()
    ready(page)
    assert page.evaluate("""() => {
      const c=document.querySelector('canvas').getBoundingClientRect(), s=document.querySelector('.sheet').getBoundingClientRect()
      return c.y >= 58 && Math.abs(c.bottom-s.top)<2 && document.elementFromPoint(c.x+20,c.y+20).tagName==='CANVAS'
    }""")
    home = camera(page)
    tap_point(page, 4, 4)
    free_hand(page, "turn")
    turned = camera(page)
    assert abs(turned["yaw"] - home["yaw"]) > .1
    free_hand(page, "pinch")
    zoomed = camera(page)
    assert zoomed["zoom"] < turned["zoom"] and board(page) == original
    page.get_by_role("radio", name="Mes ateliers").tap()
    page.locator("#preset-name").fill("Goban du soir")
    page.get_by_role("button", name="Enregistrer", exact=True).tap()
    expect(page.locator(".recall-look")).to_have_count(1)
    page.locator(".sheet .close").tap()
    ready(page)
    page.get_by_role("button", name="Recentrer la vue 3D").tap()
    assert abs(camera(page)["yaw"] - home["yaw"]) < .001
    free_hand(page, "cancel")
    tap_point(page, 4, 4, 1)
    assert board(page) == original
    free_hand(page, "turn")
    assert board(page) == original
    page.get_by_role("button", name="Recentrer la vue 3D").tap()
    page.locator(".mobile-look").tap()
    page.get_by_role("radio", name="3D fixe").tap()
    page.get_by_role("button", name="Sans interface").tap()
    stage = page.locator(".stage.silent")
    expect(stage).to_be_visible()
    expect(page.locator(".doors")).to_be_hidden()
    ready(page)
    assert page.locator("canvas").bounding_box()["height"] >= 840
    for gesture in ("turn", "pinch", "cancel"):
        free_hand(page, gesture)
        expect(stage).to_be_visible()
    expect(stage.locator(".mobile-return")).to_have_css("opacity", "0")
    page.locator("canvas").tap(position={"x": 170, "y": 180})
    expect(page.locator(".mobile-look")).to_be_visible()
    assert board(page) == original
    page.locator(".mobile-look").tap()
    expect(page.get_by_role("radio", name="3D fixe")).to_have_attribute("aria-checked", "true")
    page.get_by_role("button", name="Sans interface").tap()
    page.keyboard.press("Escape")
    expect(page.locator(".mobile-look")).to_be_visible()
    assert board(page) == original
    ready(page)
    tap_point(page, 4, 4, 1)
    assert board(page) == original
    tap_point(page, 4, 4, 1)
    page.wait_for_function("window.__badukState.signMap[4][4]===1")
    played = board(page)
    page.locator(".doors button").last.tap()
    page.wait_for_function("window.__badukView.paused === true")
    page.locator(".studio-entry").tap()
    page.wait_for_function("window.__badukView.paused === false")
    page.get_by_role("radio", name="Mes ateliers").tap()
    page.locator(".recall-look").tap()
    assert abs(camera(page)["yaw"] - zoomed["yaw"]) < .001
    page.locator(".sheet .close").tap()
    expect(page.locator(".studio-entry")).to_be_visible()
    page.locator(".sheet .close").tap()
    assert board(page) == played
    page.reload()
    ready(page)
    page.locator(".mobile-look").tap()
    page.get_by_role("radio", name="Mes ateliers").tap()
    expect(page.locator(".recall-look")).to_contain_text("Goban du soir")
    page.get_by_role("radio", name="2D", exact=True).tap()
    expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
    page.locator(".sheet .close").tap()
    page.reload()
    expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
    finish(page, errors)


def context_loss(browser):
    page, errors = start(browser, mode="2d")
    original = board(page)
    page.locator(".mobile-look").tap()
    page.get_by_role("radio", name="3D fixe", exact=True).tap()
    ready(page)
    page.get_by_role("button", name="Sans interface").tap()
    expect(page.locator(".stage.silent")).to_be_visible()
    # Lose an established context, not just a failed WebGL creation.
    page.locator("canvas").evaluate("""c=>c.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))""")
    expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
    expect(page.locator(".stage.silent")).to_have_count(0)
    expect(page.locator(".doors")).to_be_visible()
    assert board(page) == original
    page.locator(".mobile-look").tap()
    expect(page.locator(".view-fallback")).to_be_visible()
    page.get_by_role("radio", name="Caméra libre").tap()
    ready(page)
    expect(page.locator(".view-fallback")).to_have_count(0)
    page.locator(".sheet .close").tap()
    assert board(page) == original
    finish(page, errors)


def fallback(browser):
    page, errors = start(browser, 320, 568, "en")
    untouched = board(page)
    page.evaluate("""() => {
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        return type.startsWith('webgl') ? null : get.call(this,type,...args)
      }
    }""")
    page.locator(".mobile-look").tap()
    page.get_by_role("radio", name="Fixed 3D").tap()
    expect(page.locator(".view-fallback")).to_have_text("Back in 2D. You can try 3D again in Settings › Workshop.", timeout=20000)
    expect(page.locator("canvas")).to_have_attribute("data-r", "2d")
    assert page.evaluate("JSON.parse(localStorage.getItem('baduk.settings')).renderer === '3d'")
    page.locator(".sheet .close").tap()
    assert board(page) == untouched
    # The workshop and the game may size the canvas differently. Wait for
    # the resize observer before calculating coordinates for the two taps.
    page.wait_for_function("""() => {
      const canvas=document.querySelector(".mobile:not(.preview) canvas[data-r='2d']")
      if (!canvas) return false
      const r=canvas.parentElement.getBoundingClientRect()
      return canvas.clientWidth===Math.max(200,Math.floor(Math.min(r.width,r.height)))
    }""")
    tap_point(page, 4, 4)
    page.wait_for_function("window.__badukState.signMap[4][4]===1")
    finish(page, errors)


def lesson_action(page, name):
    # Playwright's tap would auto-scroll a clipped button. Verify a real player sees it first.
    action = page.locator(".acts").get_by_role("button", name=name, exact=True)
    expect(action).to_be_in_viewport(ratio=1)
    assert action.evaluate("""el => {
        const r = el.getBoundingClientRect()
        return r.width >= 44 && r.height >= 44 &&
            [r.top + 3, r.bottom - 3].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)))
    }"""), name
    return action


def lessons(browser):
    page, errors = start(browser, 320, 568, strict=True)
    original = board(page)
    learn = page.locator(".doors button").nth(1)
    learn.tap()
    page.get_by_role("radio", name="3 min", exact=True).tap()
    assert page.evaluate("JSON.parse(localStorage.getItem('masame.practicePlan')).minutes") == 3
    page.get_by_role("radio", name="Complet", exact=True).tap()
    page.locator(".ritual-steps summary").tap()
    expect(page.locator(".td-rail")).to_be_visible()
    page.locator(".ritual-steps summary").tap()
    page.locator(".begin-study").tap()
    guide = page.locator(".first-steps")
    expect(guide).to_contain_text("1 / 6")
    expect(guide).to_contain_text("Touche deux fois")
    expect(page.locator(".meta .cands")).to_have_count(0)
    expect(page.get_by_role("button", name="Retour à la partie")).to_be_visible()
    tap_point(page, 3, 5)
    expect(guide.locator(".lesson-group li")).to_have_count(4)
    lesson_action(page, "Continuer").tap()
    tap_point(page, 3, 6)
    tap_point(page, 3, 4)
    lesson_action(page, "Continuer").tap()
    tap_point(page, 3, 4)
    expect(guide).to_contain_text("un prisonnier")
    guide.get_by_role("radio", name="Avant le coup").tap()
    assert board(page)[5][3] == -1
    guide.get_by_role("radio", name="Après le coup").tap()
    assert board(page)[5][3] == 0
    fits(page, ".first-steps, .lesson-index, .lesson-path, .lesson-text, .first-steps .seg")
    page.locator(".acts button").first.tap()
    assert board(page) == original
    learn.tap()
    expect(page.locator(".begin-study")).to_contain_text("Sortir de l’atari")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def guided_game(browser):
    # A complete touchscreen course, starting with a new, fully offline profile.
    page, errors = start(browser, 320, 568, lang="en", record=None, strict=True)
    first = page.locator(".phone-start .first-route").first
    setup = page.locator(".phone-start [data-setup]")
    for item in (first, setup):
        expect(item).to_be_in_viewport(ratio=1)
        assert item.evaluate("""el => {
          const r=el.getBoundingClientRect()
          return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.left+12,y)))
        }""")
    first.tap()
    guide = page.locator(".first-steps")
    expect(guide).to_contain_text("Tap the same point twice to play.")
    page.wait_for_function("window.__badukState.signMap.length === 9")
    for step, points in enumerate([[(3, 5)], [(3, 4), (3, 6)], [(3, 4)], [(3, 4)], [(1, 1)]]):
        for point in points:
            tap_point(page, *point)
        if step == 4:
            expect(guide).to_contain_text("Immediate recapture")
        if step == 1:
            page.locator(".body").evaluate("el => el.scrollTop = el.scrollHeight")
        lesson_action(page, "Continue").tap()
        assert page.locator(".body").evaluate("el => el.scrollTop") == 0
    lesson_action(page, "Pass").tap()
    lesson_action(page, "27").tap()
    expect(guide).to_contain_text("nine points each")
    lesson_action(page, "18").tap()
    lesson_action(page, "Continue").tap()
    for point in [(2, 5), (3, 6), (4, 5), (3, 4)]:
        tap_point(page, *point)
    lesson_action(page, "Play on 9 × 9")
    assert page.evaluate("window.__badukState.captures.black") == 1
    assert page.evaluate("localStorage.getItem('masame.firstSteps')") == "6"
    assert not page.evaluate("""window.__badukMock.calls.some(c =>
      ['engine_analyze','network_download','networks_catalog'].includes(c.cmd))""")
    finish(page, errors)


def phone_models(browser):
    ios = browser.browser_type.name == "webkit"
    kind, size, total = ("fast", 97898094, "197 MB") if ios else ("compact", 14466254, "114 MB")
    models = [dict(name="opponent", key="human", bytes=99066230), dict(name="reader", key=kind, bytes=size)]
    if ios:
        models.append(dict(name="alternate", key="light", bytes=38245507))
    presets = [dict(m, createdAt="2026-07-01T00:00:00Z", section="recommended") for m in models]
    empty = dict(human="opponent", active=None, installed=[], downloading=[])
    commands = {"networks_presets": {"ok": presets}, "networks_state": {"ok": empty}, "network_download": {"ok": None},
                "network_verify": {"err": {"code": "hash_mismatch"}}, "plugin:dialog|message": {"ok": "Cancel"}}
    page, errors = start(browser, 320, 568, lang="en", record=None, commands=commands, strict=True)
    calls = lambda cmd: page.evaluate("cmd=>window.__badukMock.calls.filter(c=>c.cmd===cmd).map(c=>c.args.name)", cmd)
    card = page.locator(".phone-start")
    expect(card.locator("[data-setup]")).to_contain_text(total)
    card.locator("[data-setup]").tap()
    setup = page.locator(".offline-play")
    primary = setup.locator(":scope > .btn")
    expect(primary).to_have_text("Download · " + total)
    fits(page, ".sheet, .model-part, .offline-play, .model-intro")
    assert not calls("networks_catalog") and not calls("network_download")
    page.locator(".sheet .close").tap()
    page.locator(".doors button").first.tap()
    size_button = page.get_by_role("radio", name="13×13")
    size_button.tap()
    page.locator(".sheet [data-setup]").tap()
    expect(primary).to_have_text("Download · " + total)
    page.locator(".sheet .close").tap()
    expect(size_button).to_be_checked()
    page.locator(".sheet [data-setup]").tap()
    primary.tap()
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='network_download').length===2")
    assert calls("network_download") == ["reader", "opponent"]
    complete = dict(empty, active="reader", activeKey=kind, installed=[
        dict(name=m["name"], bytes=m["bytes"], complete=True) for m in models[:2]])
    page.evaluate("""files=>{
      const invoke = window.__TAURI_INTERNALS__.invoke
      window.__TAURI_INTERNALS__.invoke = (cmd,args) => cmd==='networks_state' ? Promise.resolve(files) : invoke(cmd,args)
      window.__badukMock.emit('network-progress', {name:'reader', state:'done'})
    }""", complete)
    expect(primary).to_have_text("Set up game · 13×13")
    page.locator(".model-options summary").tap()
    row = page.locator(".model-options .net").nth(1)
    row.get_by_role("button", name="Delete").tap()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:dialog|message')")
    assert not calls("network_delete")
    row.get_by_role("button", name="Verify").tap()
    expect(primary).to_have_text("Repair · " + ("98 MB" if ios else "14 MB"))
    primary.tap()
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='network_download').length===3")
    assert calls("network_download")[-1] == "reader"
    page.evaluate("window.__badukMock.emit('network-progress',{name:'reader',state:'done'})")
    expect(primary).to_have_text("Set up game · 13×13")
    primary.tap()
    expect(size_button).to_be_checked()
    expect(page.locator(".sheet").get_by_role("button", name="Start", exact=True)).to_be_enabled()
    assert not calls("networks_catalog") and not calls("engine_analyze")
    finish(page, errors)


def compare(browser):
    def reply(lead, visits):
        return {"ok": {"rootInfo": {"winrate": 0.5, "visits": visits, "scoreLead": lead},
                       "moveInfos": [{"move": "H8", "order": 0, "pv": ["H8"]}]}}
    page, errors = start(browser, 320, 568, lang="en", strict=True, commands={
        "engine_analyze": [reply(-0.4, 100), reply(3.5, 100), reply(-0.56, 400), reply(3.56, 400),
                           reply(4.63, 17), reply(-4.78, 19), reply(4.77, 79), reply(-4.72, 82)]})
    original = board(page)
    page.locator(".doors button").nth(1).tap()
    page.locator(".deck-row").filter(has_text="Compare two moves").tap()
    expect(page.locator(".candidate-pair")).to_be_visible()
    tap_point(page, 4, 4)
    tap_point(page, 4, 4)
    expect(page.locator(".compare-feedback")).to_contain_text("legal empty intersection")
    tap_point(page, 0, 0)
    expect(page.locator(".compare-feedback")).to_have_count(0)
    expect(page.locator(".compare-values")).to_contain_text("Group liberties")
    expect(page.locator(".compare-together, .explore-actions")).to_have_count(0)
    fits(page, ".folio, .candidate, .compare-previews, .compare-values")
    for i in (1, 2, 0):
        page.locator(".compare-previews button").nth(i).tap()
        line = board(page)
        assert line[4][4] == int(i == 1) and line[0][0] == int(i == 2)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    # Installing a network preserves A/B. Replacing it invalidates all of the preceding engine's evidence.
    def change_network(name):
        page.evaluate("""name=>{
          const invoke = window.__TAURI_INTERNALS__.invoke
          window.__TAURI_INTERNALS__.invoke = (cmd,args) => cmd==='networks_state'
             ? Promise.resolve({active:name,human:'opponent',downloading:[],installed:[]}) : invoke(cmd,args)
          window.__badukMock.emit('network-progress',{name,state:'done'})
        }""", name)

    change_network("new-model")
    read = page.get_by_role("button", name="Compare with KataGo")
    expect(read).to_be_visible()
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    read.tap()
    expect(page.locator(".verdict")).to_contain_text("KataGo favours B")
    page.get_by_text("Inspect evidence", exact=True).tap()
    expect(page.locator(".folio details")).to_contain_text("new-model")
    fits(page, ".folio, .compare-values, .compare-values td")
    change_network("another-model")
    expect(read).to_be_visible()
    expect(page.locator(".verdict, .folio details")).to_have_count(0)
    expect(page.locator(".compare-values")).to_contain_text("Group liberties")
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='engine_analyze').length") == 4
    read.tap()
    verdict = page.locator(".verdict")
    expect(verdict).to_contain_text("Deep read incomplete")
    expect(verdict).to_contain_text("79 visits and B received 82")
    expect(verdict).not_to_contain_text("favours")
    page.locator(".acts button").first.tap()
    assert board(page) == original
    assert page.evaluate("localStorage.getItem('masame.studyDraft')") is None
    finish(page, errors)


def phone_library(browser):
    # The only matching game is beyond the first fifty records.
    resume = {"id": "again", "cursor": 2, "line": [], "bot": None, "handicap": 0, "clock": None}
    rows = [book_entry(f"game{i}", size=13, result="W+R") for i in range(51)] + [
        book_entry("draw", source="two", title="Étude du kō", result="0", favorite=True),
        book_entry("again", source="two", title="Étude du kō · samedi", resume=resume),
        book_entry("intro", source="ai", me=1, initiation=True, favorite=True),
    ]
    page, errors = start(browser, 320, 568, lang="en", record=None, strict=True, commands={
        "library_list": {"ok": rows}, "library_read": {"ok": "(;SZ[9];B[aa];W[bb];B[cc])"},
        "library_write": [{"err": {"code": "library_io"}}, {"ok": None}], "library_checkpoint": {"ok": None}})
    page.locator(".doors button").nth(2).tap()
    records = page.locator(".lib-row")
    expect(records).to_have_count(50)
    page.add_style_tag(content=":root{font-size:21px!important}")
    query = page.get_by_role("searchbox", name="Search by opponent or title")
    query.fill("starter")
    expect(records).to_contain_text("Starter")
    query.fill("etude du ko")
    expect(records).to_have_count(2)
    page.get_by_role("radio", name="Two players").tap()
    page.get_by_role("combobox", name="Board size").select_option("9")
    status = page.get_by_role("combobox", name="Game status")
    status.select_option("finished")
    expect(records).to_contain_text("Draw")
    status.select_option("unfinished")
    expect(records).to_contain_text("Resume game")
    mark = page.locator(".lib-favorite")
    mark.tap()
    expect(page.locator(".lib-panel [role=alert]")).to_be_visible()
    expect(mark).to_have_attribute("aria-pressed", "false")
    mark.tap()
    expect(mark).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Favorites", exact=True).tap()
    expect(records).to_have_count(1)
    expect(records).to_contain_text("samedi")
    fits(page, ".sheet, .lib-panel, .lib-options, .lib-item, .lib-row")
    assert page.locator(".lib-favorite, .lib-delete, .lib-options > *, .lib-panel .seg button").evaluate_all(
        "els => els.every(el=>el.offsetWidth >= 44 && el.offsetHeight >= 44)")
    query.fill("nowhere")
    expect(records).to_have_count(0)
    page.get_by_role("button", name="Reset filters").tap()
    expect(records).to_have_count(50)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='library_read')")
    query.fill("samedi")
    expect(mark).to_have_attribute("aria-pressed", "true")
    records.tap()
    expect(page.locator(".sheet")).to_have_count(0)
    expect(page.locator(".tl input[type=range]")).to_have_value("2")
    stones = board(page)
    assert stones[0][0] == 1 and stones[1][1] == -1 and stones[2][2] == 0
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def phone_replay(browser):
    # At move 12 the game switches phase. At 20 the estimate changes most.
    coords = ("ee cf dg cd gd dc cg gf fg he gg hd gc hg hh hc gb ih be bd eb db gh hb ha fe ed ge "
              "if ec fd bf bg ag df de ah af fb bh").split()
    source = "(;SZ[9]KM[7.5]RU[Chinese]" + "".join(
        (";C[Observation]" if i == 11 else "") + f";{'BW'[i % 2]}[{p}]" for i, p in enumerate(coords)) + ";AB[aa])"
    page, errors = start(browser, 320, 568, record=source, strict=True)
    original = board(page)
    track = page.locator(".tl input[type=range]")
    phases = page.locator(".phase-nav button")
    expect(phases).to_have_count(3)
    expect(page.locator(".lead-graph, .course-peaks")).to_have_count(0)
    phases.nth(1).tap()
    expect(track).to_have_value("13")
    assert board(page)[3][7] == -1
    phases.last.tap()
    expect(track).to_have_value("36")
    expect(track).to_have_attribute("max", "42")
    track.press("End")
    assert board(page) == original
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)
    page, errors = start(browser, 320, 568, strict=True)
    expect(page.locator(".phase-nav button")).to_have_count(1)
    finish(page, errors)

    leads = [-1] * 20 + [5] * 21
    replies = [{"ok": {"rootInfo": {"winrate": .5, "scoreLead": x, "visits": 100},
                       "moveInfos": [{"move": "J1", "order": 0, "pv": ["J1", "C1"]}]}}
               for x in leads + [-1, 5]]
    page, errors = start(browser, 320, 568, record=source, network=True, strict=True, commands={
        "library_read": {"ok": source}, "library_write": {"ok": None}, "library_sidecar_write": {"ok": None},
        "library_sidecar_read": {"ok": None}, "engine_analyze": replies})
    original = board(page)
    page.get_by_role("button", name="Revoir la partie", exact=True).last.tap()
    course = page.locator(".review-course")
    track = course.get_by_role("slider", name="Avance estimée au fil des coups")
    expect(track).to_have_count(1)
    expect(course.locator(".lead-numbers")).to_have_text("Sans estimation")
    expect(course.locator(".lead-dot")).to_have_count(0)
    expect(course.locator(".mv-num-toggle")).to_have_count(0)
    first = course.get_by_role("button", name="Début", exact=True)
    last = course.get_by_role("button", name="Fin", exact=True)
    first.tap()
    expect(track).to_have_value("0")
    expect(first).to_be_disabled()
    last.tap()
    expect(track).to_have_value("42")
    expect(last).to_be_disabled()
    assert board(page) == original
    course.locator(".phase-nav button").nth(1).tap()
    expect(track).to_have_value("13")
    course.locator(".course-peaks button").filter(has_text="Milieu").tap()
    expect(track).to_have_value("21")
    expect(course.locator(".lead-numbers")).to_contain_text("Noir +5")
    # A touch on the actual graph changes the cursor without placing a stone.
    track.scroll_into_view_if_needed()
    box = track.bounding_box()
    track.tap(position={"x": box["width"] * .25, "y": box["height"] * .45})
    assert 9 <= int(track.input_value()) <= 12
    box = track.bounding_box()
    y = box["y"] + box["height"] / 2
    page.mouse.move(box["x"] + box["width"] * .25, y)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] * .75, y, steps=6)
    page.mouse.up()
    assert 30 <= int(track.input_value()) <= 33
    expect(track).to_have_attribute("max", "42")
    expect(page.locator(".board-wrap canvas")).to_be_in_viewport(ratio=.99)
    page.add_style_tag(content=":root{font-size:21px!important}")
    fits(page, ".card, .body, .review-course, .lead-title, .tl, .phase-nav, .course-peaks, .course-lessons")
    # At 320 px a counter aligned to the right can cover End without causing horizontal overflow.
    assert course.locator(".tl").evaluate("""bar => {
        const n = bar.querySelector('.mv').getBoundingClientRect()
        return [...bar.querySelectorAll('button.chev, .course-compare')].every(button => {
            const b = button.getBoundingClientRect()
            return b.width >= 44 && b.height >= 44 &&
              (b.right <= n.left || b.left >= n.right || b.bottom <= n.top || b.top >= n.bottom)
        })
    }""")
    track.press("End")
    assert board(page) == original
    finish(page, errors)


def phone_saved_estimates(browser):
    # Read an older partial analysis without installing a model. No trace or
    # change in advantage may be inferred across the two missing samples.
    source = "(;SZ[9]RU[Japanese]RE[B+R];B[ee];W[cf];B[dg];W[cd];B[gd];W[dc])"
    rows = [book_entry("saved", result="B+R", title="Recorded", review={"moments": 0})]
    page, errors = start(browser, 320, 568, lang="en", record=None, strict=True, commands={
        "library_list": {"ok": rows}, "library_read": {"ok": source},
        "library_sidecar_read": {"ok": {"leads": [1, 1, None, -5, None, 2, 2], "moments": []}}})
    page.locator(".doors button").nth(2).tap()
    page.locator(".lib-row").tap()
    page.locator(".coach-recap").tap()
    replay = page.locator(".touch-replay")
    track = replay.get_by_role("slider", name="Estimated lead by move")
    expect(track).to_have_count(1)
    expect(replay.locator(".lead-sample")).to_have_count(1)
    expect(replay.locator(".course-peaks")).to_have_count(0)
    line = replay.locator(".lead-graph path").last.get_attribute("d")
    assert line.count("M") == 3 and line.count("L") == 2
    expect(replay.locator(".phase-nav button")).to_have_count(1)
    replay.locator(".phase-nav button").tap()
    expect(track).to_have_value("1")
    track.press("ArrowRight")
    expect(track).to_have_value("2")
    expect(replay.locator(".lead-dot")).to_have_count(0)
    track.press("ArrowRight")
    expect(replay.locator(".lead-numbers")).to_contain_text("White +5")
    expect(page.locator(".board-wrap canvas")).to_be_in_viewport(ratio=.99)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze' || c.cmd==='network_download')")
    finish(page, errors)


if __name__ == "__main__":
    with sync_playwright() as p:
        engine = p.webkit if "--webkit" in sys.argv else p.chromium
        args = [] if engine == p.webkit else ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
        with engine.launch(args=args) as browser:
            for journey in [lessons, guided_game, phone_models, phone_library, phone_replay, phone_saved_estimates, compare, fallback, context_loss, workshop]:
                if "--only" in sys.argv and journey.__name__ != sys.argv[sys.argv.index("--only") + 1]:
                    continue
                journey(browser)
                print(engine.name, journey.__name__, "passed", flush=True)
