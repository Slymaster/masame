"""Desktop UI regressions with isolated storage and scripted engine replies. Optional --3d requires WebGL."""
import json
import sys

from playwright.sync_api import expect, sync_playwright
from workspaces_ui import point

URL = next((v for v in sys.argv[1:] if v.startswith("http")), "http://127.0.0.1:1420")
RECORD = "(;FF[4]GM[1]SZ[9]RU[Chinese];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])"
BRANCHES = "(;SZ[9];B[ab];W[bb](;B[cc])(;B[gg];C[notes];W[aa](;B[dc])(;B[ff];W[hh]))(;B[dd]))"


def launch(browser, record=RECORD, lang="en", mode="2d", commands=None, mobile=False, network=True, platform=None, strict=False, touch=False):
    profile = {"lang": lang, "langChosen": True, "renderer": mode, "camera": "study",
               "coords": True, "opponent": "human" if network else "ai", "autoUpdate": False, "opponentHand": False}
    calls = {"take_opened": {"ok": {"name": "example.sgf", "text": record} if record else None},
             "networks_state": {"ok": {"active": "test-net" if network else None, "human": None, "installed": []}},
             "engine_status": {"ok": {"state": "ready" if network else "idle"}},
             "library_current_read": {"ok": None}, "library_list": {"ok": []},
             "plugin:app|version": {"ok": "1.0.0"}, **(commands or {})}
    ua = ("Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
          if mobile == "android" else "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")
    device = {"is_mobile": True, "has_touch": True, "user_agent": ua} if mobile else {"has_touch": True} if touch else {}
    width, height = (390, 844) if mobile else (1440, 900) if mode == "3d" else (900, 640)
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce", **device)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    if strict:
        page.on("console", lambda e: errors.append("console.error") if e.type == "error" else None)
    if platform:
        page.add_init_script("Object.defineProperty(navigator, 'platform', {value:" + json.dumps(platform) + "})")
    page.add_init_script("""(([settings, commands]) => {
      if (!localStorage.getItem('baduk.settings')) {
        localStorage.setItem('baduk.settings', JSON.stringify(settings))
        localStorage.setItem('masame.workspace', JSON.stringify({v:1,contrast:false,still:false,zoom:settings.renderer==='3d'?100:150}))
      }
      sessionStorage.setItem('baduk.devMock', JSON.stringify({commands}))
    })(""" + json.dumps([profile, calls]) + ")")
    page.set_default_timeout(8000)
    page.goto(URL, timeout=60000)
    page.wait_for_function("window.__badukState && document.querySelector('.doors')")
    if record:
        page.wait_for_function("window.__badukState.signMap.some(row => row.some(Boolean))")
    page.evaluate("document.fonts.ready")
    return page, errors


def finish(page, errors):
    page.close()
    assert not errors, errors


def board(page):
    return page.evaluate("window.__badukState.signMap")


def fits(page, selector):
    spill = page.locator(selector).evaluate_all("els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)")
    assert not spill, spill


def compare(browser):
    def reply(lead, visits):
        return {"ok": {"rootInfo": {"winrate": 0.5, "visits": visits, "scoreLead": lead},
                       "moveInfos": [{"move": "H8", "order": 0, "pv": ["H8"]}]}}
    answers = [{"err": {"code": "engine_stopped"}}, reply(-0.4, 100), reply(3.5, 100), reply(-0.56, 400), reply(3.56, 400)]
    page, errors = launch(browser, commands={"engine_analyze": answers})
    original = board(page)
    analyze = page.locator(".workspaces button").nth(2)
    analyze.click()
    point(page, 3, 4)
    analyze.click()
    page.keyboard.press("Alt+3")
    expect(page.locator(".candidate").first).to_contain_text("D5")
    point(page, 4, 3)
    page.get_by_role("button", name="Try again", exact=True).click()
    expect(page.locator(".verdict")).to_contain_text("KataGo favours B by about 4.1 points")
    page.get_by_text("Inspect evidence", exact=True).click()
    table = page.locator(".folio details .compare-values")
    expect(table.locator("tbody tr").last).to_contain_text("-0.56")
    expect(table.locator("tbody tr").last).to_contain_text("+3.56")
    expect(table.locator("tfoot td")).to_have_text("+4.12")
    fits(page, ".folio details, .folio details td")
    page.locator(".compare-together").click()
    dialog = page.locator("dialog.parallel")
    expect(dialog.locator(".seal svg")).to_be_visible()
    expect(dialog.locator("canvas")).to_have_count(2)
    expect(dialog.locator("footer label")).to_contain_text("(3)")  # includes the capture on D4
    for width, height in [(820, 606), (900, 640), (1280, 720), (2560, 1080)]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => {
          const [a,b] = document.querySelectorAll('dialog canvas')
          return a.clientWidth>250 && a.clientWidth===b.clientWidth && b.getBoundingClientRect().right<=innerWidth &&
            a.getBoundingClientRect().bottom <= innerHeight && a.clientWidth <= a.parentElement.clientWidth+1
        }""")
        fits(page, "dialog, dialog header, dialog footer, dialog figure")
    page.mouse.move(1, 1)
    dialog.locator(".parallel-boards").focus()
    page.keyboard.press("ArrowLeft")
    for text in ["D5", "A · Black · 4 liberties", "B · empty"]:
        expect(dialog.locator("output")).to_contain_text(text)
    page.keyboard.press("ArrowDown")
    expect(dialog.locator("output")).to_contain_text("B · White")
    page.keyboard.press("Enter")
    reading = dialog.locator("figure .chain-reading")
    expect(reading.first).to_contain_text("Group captured")
    expect(reading.last).to_contain_text("1 liberty")
    expect(reading.last).to_contain_text("Atari")
    dialog.get_by_role("checkbox").uncheck()
    dialog.get_by_role("radio", name="Possible reply").click()
    expect(dialog.locator("figcaption").first).to_contain_text("H8")
    expect(reading.first).to_contain_text("Group captured")
    expect(dialog.locator("output")).to_contain_text("At the start · White · 1 liberty")
    dialog.get_by_role("radio", name="Start").click()
    expect(reading.first).to_contain_text("Atari")
    expect(reading.last).to_contain_text("Atari")
    expect(dialog.get_by_role("checkbox")).to_be_disabled()
    page.keyboard.press("Escape")
    expect(dialog.locator(".parallel-boards")).to_be_focused()
    expect(dialog.get_by_role("button", name="Follow D4")).to_be_visible()
    page.keyboard.press("Alt+1")
    page.keyboard.press("p")
    expect(dialog).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".compare-together")).to_be_focused()
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='engine_analyze').length") == 5
    page.get_by_role("button", name="Change A").click()
    expect(page.locator(".candidate").last).to_contain_text("E6")
    expect(page.locator(".candidate").first).not_to_contain_text("D5")
    page.locator(".workspaces button").first.click()
    assert board(page) == original
    finish(page, errors)


def offline(browser):
    # A local read must be just as useful when the engine is absent. No score or reply may be invented.
    page, errors = launch(browser, lang="fr", network=False)
    initial = board(page)
    expect(page.locator(".card .cta")).to_have_count(0)
    page.locator(".workspaces button").nth(2).click()
    point(page, 3, 4)
    point(page, 4, 3)
    expect(page.locator(".compare-values tbody tr")).to_have_count(2)
    expect(page.locator(".verdict")).to_have_count(0)
    page.locator(".compare-together").click()
    dialog = page.locator("dialog.parallel")
    expect(dialog.get_by_role("radio")).to_have_count(2)
    dialog.locator(".parallel-boards").focus()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowDown")
    expect(dialog.locator("output")).to_contain_text("A · vide")
    expect(dialog.locator("output")).to_contain_text("B · Blanc · 1 liberté")
    page.keyboard.press("Escape")
    page.locator(".explore-actions button").first.click()
    expect(page.locator(".tl input[type=range]")).to_have_value("7")
    page.locator(".workspaces button").first.click()
    assert board(page) == initial
    expect(page.locator(".card .cta")).to_have_count(0)
    page.locator(".doors button").first.click()
    expect(page.locator(".sheet .cta")).to_be_visible()
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def study_return(browser):
    page, errors = launch(browser, network=False, lang="fr")
    initial = board(page)
    tabs = page.locator(".workspaces button")
    timeline = page.locator(".folio .tl input[type=range]")
    jump = page.get_by_role("button", name="Revenir au point de départ · Coup 6")
    tabs.nth(2).click()
    expect(jump).to_have_count(0)
    point(page, 3, 4)
    point(page, 4, 3)
    page.locator(".explore-actions button").first.click()
    expect(timeline).to_have_value("7")
    captured = board(page)
    assert captured[5][3] == 0
    note = page.locator(".folio textarea")
    note.fill("D5 prend la pierre en D4.")
    note.press("Escape")
    tabs.first.click()
    assert board(page) == initial
    tabs.nth(2).click()
    assert board(page) == captured
    fits(page, ".folio, .study-turn, .to-start")
    jump.press("Enter")
    expect(timeline).to_be_focused()
    expect(timeline).to_have_value("6")
    expect(jump).to_have_count(0)
    assert board(page) == initial
    tabs.nth(1).click()
    timeline.press("ArrowRight")
    expect(note).to_have_value("D5 prend la pierre en D4.")
    expect(jump).to_be_visible()
    assert board(page) == captured
    page.reload()
    expect(tabs.nth(1)).to_be_visible()
    page.wait_for_function("window.__badukState.signMap.some(row => row.some(Boolean))")
    tabs.nth(1).click()
    expect(note).to_have_value("D5 prend la pierre en D4.")
    jump.click()
    assert board(page) == initial
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def study(browser):
    page, errors = launch(browser, record=BRANCHES, lang="fr")
    original = board(page)
    page.locator(".workspaces button").nth(1).click()
    rows = page.locator(".vm-row")
    expect(rows).to_have_count(3)
    rows.first.locator("button").first.press("ArrowDown")
    expect(rows.nth(1).locator("button").first).to_be_focused()
    assert board(page) == original
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    expect(page.locator(".folio textarea")).to_have_value("notes")
    expect(page.locator(".vm-cell [aria-current]")).to_be_focused()
    slider = page.locator(".tl input[type=range]")
    expect(slider).to_have_value("4")
    jump = page.locator("button.mv.jump")
    jump.click()
    field = page.locator(".jump-field")
    field.fill("4")
    field.press("Enter")
    expect(jump).to_be_focused()
    expect(slider).to_have_value("5")  # move 4, with a comment-only node
    expect(rows).to_have_count(2)
    rows.last.locator("button").last.click()
    expect(slider).to_have_value("7")
    slider.press("ArrowLeft")
    expect(slider).to_have_value("6")
    jump.click()
    field.fill("1")
    field.press("Escape")
    expect(slider).to_have_value("6")
    fits(page, ".folio, .variation-map, .vm-row, .card, .body")
    page.locator(".vm-main").click()
    page.locator(".workspaces button").first.click()
    assert board(page) == original
    finish(page, errors)


def seed_draft(page):
    study = "(;GM[1]FF[4]SZ[13]GN[La pierre isolée];B[dd];W[dc]TR[dd]C[Premier commentaire])"
    snap = {"sgf": study, "cursor": 2, "path": [0, 0]}
    raw = json.dumps(dict(v=1, source=snap, work=snap))
    page.evaluate("raw=>localStorage.setItem('masame.studyDraft',raw)", raw)
    return raw


def draft_comparison(browser):
    page, errors = launch(browser, lang="fr", network=False, strict=True, commands={
        "plugin:dialog|message": [{"ok": "Annuler"}, {"ok": "Remplacer le brouillon"}],
        "plugin:dialog|save": {"ok": "draft.sgf"}, "plugin:fs|write_text_file": {"ok": None}})
    original, raw = board(page), seed_draft(page)
    read = "localStorage.getItem('masame.studyDraft')"
    tabs = page.locator(".workspaces button")
    timeline = page.locator(".folio .tl input[type=range]")
    tabs.nth(2).click()
    expect(page.locator(".draft-kept")).to_be_visible()
    expect(timeline).to_have_value("6")
    timeline.press("ArrowLeft")
    expect(timeline).to_have_value("5")
    page.locator(".to-start").click()
    expect(timeline).to_have_value("6")
    point(page, 3, 4)
    point(page, 4, 3)
    page.locator(".compare-together").click()
    expect(page.locator("dialog.parallel canvas")).to_have_count(2)
    page.keyboard.press("Escape")
    # Exploring A supplies a candidate for the new study, never consent to discard the old one.
    page.locator(".explore-actions button").first.click()
    preview = page.locator(".draft-position")
    expect(preview.locator(".lib-diagram image")).to_have_count(1)
    expect(preview).to_contain_text("13×13")
    expect(preview).to_contain_text("La pierre isolée")
    expect(preview).to_contain_text("Premier commentaire")
    fits(page, ".folio, .draft-position, .change-study, .acts")
    assert preview.evaluate("""el => {
        const body = el.closest('.body')
        return body.scrollHeight <= body.clientHeight + 1
    }""")
    assert page.evaluate(read) == raw
    page.locator(".change-study").click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:dialog|message')")
    expect(preview).to_be_visible()
    assert page.evaluate(read) == raw
    page.get_by_role("button", name="Exporter le brouillon", exact=True).click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:fs|write_text_file')")
    text = page.evaluate("new TextDecoder().decode(window.__badukMock.calls.find(c=>c.cmd==='plugin:fs|write_text_file').args)")
    assert "SZ[13]" in text and "TR[dd]" in text and "Premier commentaire" in text
    page.get_by_role("button", name="Reprendre le brouillon", exact=True).click()
    expect(page.locator(".folio textarea")).to_have_value("Premier commentaire")
    assert len(board(page)) == 13 and page.evaluate(read) == raw
    tabs.first.click()
    assert board(page) == original
    tabs.nth(1).click()
    expect(preview).to_be_visible()
    page.locator(".change-study").click()
    expect(timeline).to_have_value("6")
    assert "SZ[9]" in json.loads(page.evaluate(read))["work"]["sgf"]
    assert board(page) == original
    finish(page, errors)


def deny_draft_writes(page):
    page.evaluate("""() => {
        const original = Storage.prototype.setItem
        window.allowDraft = () => { Storage.prototype.setItem = original }
        Storage.prototype.setItem = function(k, v) {
            if (k === 'masame.studyDraft') throw new DOMException('No space', 'QuotaExceededError')
            return original.call(this, k, v)
        }
    }""")


def draft_recovery(browser):
    page, errors = launch(browser, lang="fr", network=False, strict=True, commands={
        "plugin:dialog|save": {"ok": "study.sgf"}, "plugin:fs|write_text_file": {"ok": None}})
    page.set_viewport_size({"width": 820, "height": 606})
    tabs = page.locator(".workspaces button")
    tabs.nth(1).click()
    field = page.locator(".folio textarea")
    field.fill("D5 ou E6 ?")
    deny_draft_writes(page)
    note = "En D5, Noir prend la pierre blanche en D4."
    field.fill(note)
    alert = page.get_by_role("alert")
    retry = alert.get_by_role("button")
    export = page.get_by_role("button", name="Exporter le SGF", exact=True)
    expect(alert).to_have_count(1)
    expect(alert).to_contain_text("Brouillon non enregistré")
    expect(field).to_be_focused()
    for element in [field, retry, export]:
        expect(element).to_be_in_viewport(ratio=0.95)
    fits(page, ".card, .draft-warning, .acts, .body")
    retry.click()
    expect(alert).to_contain_text("Échec")
    export.click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:fs|write_text_file')")
    assert note in page.evaluate("new TextDecoder().decode(window.__badukMock.calls.find(c=>c.cmd==='plugin:fs|write_text_file').args)")
    # A separate SGF export is not confirmation of a local save.
    expect(alert).to_be_visible()
    tabs.first.click()
    expect(page.locator(".draft-warning")).to_have_count(0)
    expect(alert).to_be_visible()
    tabs.nth(1).click()
    expect(field).to_have_value(note)
    page.evaluate("window.allowDraft()")
    retry.press("Enter")
    expect(alert).to_have_count(0)
    expect(export).to_be_focused()
    assert note in page.evaluate("JSON.parse(localStorage.getItem('masame.studyDraft')).work.sgf")
    finish(page, errors)


def draft_quota(browser):
    # A refused replacement must not get requeued on Retry, a profile operation or quit.
    page, errors = launch(browser, lang="fr", network=False, strict=True, commands={
        "plugin:dialog|message": {"ok": "Remplacer le brouillon"}})
    raw = seed_draft(page)
    study = page.locator(".workspaces button").nth(1)
    preview = page.locator(".draft-position")
    study.click()
    expect(preview).to_contain_text("La pierre isolée")
    deny_draft_writes(page)
    page.locator(".change-study").click()
    expect(page.locator(".note")).to_contain_text("Brouillon conservé")
    expect(preview).to_contain_text("Premier commentaire")
    expect(page.get_by_role("alert")).to_have_count(0)
    page.evaluate("window.allowDraft()")
    page.reload()
    page.wait_for_function("window.__badukState?.signMap.some(row => row.some(Boolean))")
    study.click()
    expect(preview).to_contain_text("La pierre isolée")
    expect(preview).to_contain_text("13×13")
    assert page.evaluate("localStorage.getItem('masame.studyDraft')") == raw
    page.get_by_role("button", name="Reprendre le brouillon", exact=True).click()
    expect(page.locator(".folio textarea")).to_have_value("Premier commentaire")
    finish(page, errors)


def branch_reader(browser, mode="2d"):
    record = RECORD[:-1] + "C[Depuis le coup 6](;B[de])(;B[ed];W[de]TR[df]))"
    page, errors = launch(browser, lang="fr", record=record, mode=mode, network=False, strict=True, touch=True)
    if mode == "3d":
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)
    else:
        page.set_viewport_size({"width": 820, "height": 606})
    tabs = page.locator(".workspaces button")
    tabs.nth(1).click()
    original = board(page)
    read = "localStorage.getItem('masame.studyDraft')"
    before = page.evaluate(read)
    show = page.locator(".vm-pair")
    dialog = page.locator("dialog.branch-reader")
    slider = page.locator(".folio input[type=range]")
    show.tap()
    expect(dialog).to_be_visible()
    expect(dialog.locator(".br-back")).to_be_focused()
    expect(dialog.locator("figcaption strong")).to_have_text(["Coup 7 · Noir en D5 · Fin", "Coup 7 · Noir en E6"])
    expect(dialog.locator(".br-foot p").first).to_contain_text("1 prise")
    expect(dialog.locator("label")).to_contain_text("Différences (3)")
    expect(dialog.locator("canvas")).to_have_count(2)
    page.wait_for_function("""()=>[...document.querySelectorAll('.branch-reader canvas')].every(c=>
        c.width>200 && c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]===255)""")
    def geometry():
        return dialog.locator("canvas").evaluate_all("""els=>els.map(e=>{
          const r=e.getBoundingClientRect()
          return [r.x,r.y,r.width,r.height]
        })""")

    boxes = geometry()
    assert boxes[0][2] == boxes[1][2] and boxes[0][2] > 275
    rings = dialog.locator("input[type=checkbox]")
    rings.uncheck()
    page.keyboard.press("ArrowLeft")
    expect(dialog.locator(".br-back")).to_be_disabled()
    expect(rings).to_be_disabled()
    expect(dialog.locator("label")).to_contain_text("(0)")
    expect(dialog.locator(".br-foot p")).to_have_text(["Suite · Noir en D5", "Suite · Noir en E6"])
    assert geometry() == boxes
    page.keyboard.press("ArrowRight")
    expect(rings).not_to_be_checked()
    rings.check()
    dialog.locator(".br-next").tap()
    expect(dialog.locator(".br-next")).to_be_disabled()
    expect(dialog.locator(".br-foot p").last).to_have_text("2 pierres · 3 libertés")
    expect(dialog.locator("figcaption strong").last).to_contain_text("Coup 8 · Blanc en D5")
    assert geometry() == boxes
    fits(page, ".branch-reader, .br-step, .parallel-boards, .parallel-boards figure, .br-foot")
    assert dialog.evaluate("el=>el.scrollHeight<=el.clientHeight+1")
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    expect(show).to_be_focused()
    expect(slider).to_have_value("7")
    assert board(page) == original and page.evaluate(read) == before
    # Select the second path from its start, then read and open its last position.
    show.press("Enter")
    expect(dialog).to_be_visible()
    dialog.locator(".br-back").click()
    dialog.locator(".br-foot .follow-action").last.click()
    expect(slider).to_have_value("6")
    expect(page.locator(".vm-anchor")).to_be_focused()
    expect(page.locator(".vm-row[data-chosen]")).to_contain_text("E6")
    assert board(page)[5][3] == -1 and board(page)[4][3] == 0
    first = json.loads(page.evaluate(read))["work"]
    show.click()
    dialog.locator(".br-next").click()
    dialog.locator(".br-foot .follow-action").last.click()
    expect(slider).to_have_value("8")
    expect(page.locator(".vm-cell [aria-current]")).to_be_focused()
    assert board(page)[5][3] == board(page)[4][3] == -1 and board(page)[3][4] == 1
    assert page.evaluate("window.__badukState.diagram.points[0].shape") == "TR"
    last = json.loads(page.evaluate(read))["work"]
    assert first["sgf"] == last["sgf"] and last["path"] == first["path"] and last["cursor"] == 8
    tabs.first.click()
    assert original == board(page)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def branch_reader_3d(browser):
    branch_reader(browser, "3d")


def read_annotation(browser):
    comment = "先手\n\n" + "lecture " * 80 + "Fin du commentaire."
    record = RECORD[:-1] + "C[Avant le choix](;B[de]C[La prise])(;B[ed]N[Le choix de Blanc]C[" + comment + "];W[de]TR[df]))"
    page, errors = launch(browser, lang="fr", record=record, network=False, touch=True, strict=True)
    page.set_viewport_size({"width": 820, "height": 606})
    page.locator(".workspaces button").nth(1).click()
    page.locator(".folio textarea").fill("Ma note")
    draft = page.evaluate("localStorage.getItem('masame.studyDraft')")
    assert json.loads(draft)["work"]["cursor"] == 7
    original = board(page)
    page.locator(".vm-pair").tap()
    d = page.locator("dialog.branch-reader")
    text = d.locator(".br-text")
    right = d.locator("figure").last.locator(".br-read")
    left = d.locator("figure").first.locator(".br-read")
    canvas = d.locator("canvas")

    def boxes():
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        return canvas.evaluate_all("cs=>cs.map(c=>c.getBoundingClientRect().toJSON())")

    expect(d).to_be_visible()
    expect(canvas).to_have_count(2)
    geometry = boxes()
    right.tap()
    expect(text).to_be_focused()
    expect(text.locator("h3")).to_have_text("Le choix de Blanc")
    assert text.locator("p").text_content() == comment
    expect(d.locator("canvas:visible")).to_have_count(1)
    expect(canvas.last).to_be_visible()
    expect(d.locator("label")).not_to_be_visible()
    expect(d.locator(".br-byline")).to_contain_text("2/2 · Coup 7")
    assert "Fin du commentaire" not in d.locator("output").text_content()
    fits(page, ".branch-reader, .br-page, .br-text, .br-foot")
    assert boxes() == geometry
    assert text.evaluate("el=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0}")
    page.keyboard.press("ArrowRight")
    expect(text).to_contain_text("Aucune note")
    assert text.evaluate("el=>el.scrollTop") == 0
    expect(d.locator("figure").last.locator(".br-foot p")).to_have_text("D5 · 2 pierres · 3 libertés")
    page.keyboard.press("Escape")
    expect(d.locator(".br-back")).to_be_focused()
    expect(d.locator("canvas:visible")).to_have_count(2)
    expect(d.locator("label")).to_contain_text("(3)")
    left.press("Enter")
    expect(text).to_have_text("Ma note")
    expect(d.locator(".br-next")).to_be_disabled()
    expect(canvas.first).to_be_visible()
    assert boxes() == geometry
    # On the shorter variation one step back must actually change the position.
    page.keyboard.press("ArrowLeft")
    expect(text).to_have_text("Avant le choix")
    page.keyboard.press("Shift+ArrowRight")
    expect(text).to_have_text("Ma note")
    d.locator(".br-page button").click()
    expect(left).to_be_focused()
    expect(d.locator(".br-step output")).to_contain_text("Étape 1")
    right.press("Enter")
    expect(text).to_be_focused()
    page.keyboard.press("Escape")
    expect(right).to_be_focused()
    page.keyboard.press("Home")
    expect(d.locator(".br-back")).to_be_focused()
    page.keyboard.press("ArrowRight")
    expect(right).to_be_visible()
    right.click()
    d.get_by_role("button", name="Fermer la note").click()
    expect(right).to_be_focused()
    for _ in range(4):
        right.click()
        expect(text).to_be_focused()
        page.keyboard.press("Escape")
        expect(right).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.locator(".vm-pair")).to_be_focused()
    assert board(page) == original and page.evaluate("localStorage.getItem('masame.studyDraft')") == draft
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def choose_variation(browser):
    record = (RECORD[:-1] + "(;B[ed]N[La sortie];W[de]C[Trois libertés];B[dd])" +
              "(;B[ed]N[Regarder ailleurs];W[gc]N[Le détour]C[À côté de F7];B[de]C[Prise];W[dd];B[ce]C[Épilogue])" +
              "(;B[]N[小さい])" * 98 + "(;B[de]C[Prendre maintenant])(;B[ce])(;B[ee]))")
    for lang in ("fr", "en"):
        page, errors = launch(browser, record=record, lang=lang, network=False, touch=True, strict=True)
        page.set_viewport_size({"width": 820, "height": 606})
        page.locator(".workspaces button").nth(1).click()
        note = page.locator(".folio textarea")
        note.fill("Conserver")
        original = board(page)
        draft = page.evaluate("localStorage.getItem('masame.studyDraft')")
        find = page.locator(".vm-pages .choose-variation")
        find.tap()
        chooser = page.locator("dialog.variation-chooser")
        field = chooser.get_by_role("combobox")
        expect(field).to_be_focused()
        field.press("PageDown")
        expect(chooser.locator(".vc-count")).to_have_text("13–24 / 103")
        expect(chooser.locator("[aria-selected=true] .vc-num")).to_have_text("13")
        field.press("PageUp")
        field.press("ArrowDown")
        field.press("ArrowRight")
        expect(chooser.locator("figcaption")).to_contain_text("G7")
        expect(chooser.locator("[aria-selected=true] .vc-label")).to_have_text("Le détour")
        field.fill("a cote")
        expect(chooser.get_by_role("option")).to_have_count(1)
        expect(chooser.locator(".vc-num")).to_have_text("2")
        field.press("ArrowLeft")
        expect(chooser.locator("figcaption")).to_contain_text("G7")
        field.fill("e6")
        expect(chooser.get_by_role("option")).to_have_count(2)
        chooser.get_by_role("option").last.tap()
        chooser.get_by_role("option").first.hover()
        expect(chooser.locator("[aria-selected=true] .vc-num")).to_have_text("2")
        chooser.locator("figcaption button").last.click()
        expect(chooser.locator("figcaption")).to_contain_text("G7")
        fits(page, ".variation-chooser, .vc-page, .vc-options, .vc-preview, .vc-field, .vc-count, .vc-line")
        page.keyboard.press("Escape")
        expect(find).to_be_focused()
        assert board(page) == original and page.evaluate("localStorage.getItem('masame.studyDraft')") == draft

        page.locator(".vm-pair").click()
        dialog = page.locator(".branch-reader")
        right = dialog.locator(".choose-variation").last
        right.click()
        field.fill("#1")
        expect(chooser.locator(".vc-empty")).to_contain_text("autre goban" if lang == "fr" else "other board")
        field.fill("G7")
        field.press("Enter")
        expect(right).to_be_focused()
        expect(dialog.locator(".br-step output")).to_contain_text("Étape 2" if lang == "fr" else "Step 2")
        expect(dialog.locator(".br-foot p").last).to_contain_text("À côté de F7")
        dialog.locator(".br-read").last.click()
        right.press("Enter")
        expect(chooser.locator("figcaption")).to_contain_text("G7")
        field.fill("epilogue")
        expect(chooser.locator("figcaption")).to_contain_text("C5")
        field.press("Escape")
        expect(right).to_be_focused()
        expect(dialog.locator(".br-text")).to_contain_text("À côté de F7")
        page.keyboard.press("Escape")
        page.keyboard.press("Escape")
        expect(page.locator(".vm-pair")).to_be_focused()
        assert board(page) == original and page.evaluate("localStorage.getItem('masame.studyDraft')") == draft

        find.press("Enter")
        field.fill("#101")
        field.press("Enter")
        expect(page.locator(".vm-pages span")).to_have_text("101–103 / 103")
        expect(page.locator(".vm-cell button[aria-current]")).to_be_focused()
        expect(note).to_have_value("Prendre maintenant")
        find.click()
        field.fill("detour")
        chooser.locator(".follow-action").click()
        expect(page.locator(".vm-cell button[aria-current]")).to_have_text("G7")
        expect(note).to_have_value("À côté de F7")
        assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
        finish(page, errors)


def sibling_reader(browser):
    record = "(;SZ[9];B[ee](;W[dc]C[Left];B[])(;W[dc]C[Right];C[A note];B[gg](;W[dd])(;W[hh]))(;W[];AE[ee]AB[cd]PL[W]))"
    page, errors = launch(browser, record=record, strict=True)
    page.locator(".workspaces button").nth(1).click()
    note = page.locator(".folio textarea")
    note.fill("Keep this")
    before = page.evaluate("localStorage.getItem('masame.studyDraft')")
    show = page.locator(".vm-pair")
    show.click()
    dialog = page.locator(".branch-reader")
    expect(dialog.locator(".br-foot p")).to_have_text(["Left", "Right"])
    expect(dialog.locator("input")).to_be_disabled()
    page.keyboard.press("ArrowRight")
    expect(dialog.locator(".br-foot p")).to_have_text(["Keep this", "A note"])
    expect(dialog.locator("figcaption strong").first).to_contain_text("Move 3")
    expect(dialog.locator("figcaption strong").last).to_contain_text("Move 2")
    page.keyboard.press("ArrowRight")
    expect(dialog.locator(".br-next")).to_be_disabled()
    expect(dialog.locator("figcaption strong").last).to_contain_text("2 branches")
    page.keyboard.press("Home")
    expect(dialog.locator(".br-step output")).to_contain_text("Start")
    page.keyboard.press("Shift+ArrowRight")
    expect(dialog.locator(".br-step output")).to_contain_text("Step 3")
    dialog.get_by_role("button", name="Next variation · right").click()
    expect(dialog.locator(".br-switch b")).to_have_text(["1", "3"])
    expect(dialog.locator(".br-step output")).to_contain_text("Step 1")
    page.keyboard.press("ArrowRight")
    expect(dialog.locator("figcaption strong").last).to_contain_text("Setup")
    expect(dialog.locator("label")).to_contain_text("Differences (3)")
    dialog.locator("header > button").click()
    expect(show).to_be_focused()
    assert page.evaluate("localStorage.getItem('masame.studyDraft')") == before
    expect(note).to_have_value("Keep this")
    show.click()
    dialog.locator(".br-foot .follow-action").last.click()
    expect(note).to_have_value("Right")
    page.keyboard.press("Control+z")
    expect(note).to_have_value("")
    page.keyboard.press("Control+Shift+z")
    expect(note).to_have_value("Right")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def study_chain(browser, mode="2d"):
    fr = mode == "2d"
    record = RECORD[:-1] + "TR[df]LB[de:A]C[D4])"
    page, errors = launch(browser, lang="fr" if fr else "en", record=record, mode=mode, network=False, strict=True, touch=True)
    if not fr:
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)
    tabs = page.locator(".workspaces button")
    tabs.nth(1).click()
    slider = page.locator(".folio input[type=range]")
    canvas = page.locator("canvas")
    group = page.locator(".study-chain")
    changes = group.locator(".sc-steps button")
    original = board(page)
    draft = page.evaluate("localStorage.getItem('masame.studyDraft')")
    point(page, 3, 5)
    expect(group.locator('[role=status]')).to_contain_text("Blanc · D4" if fr else "White · D4")
    expect(group).to_contain_text("Atari")
    expect(group).to_contain_text("1 liberté" if fr else "1 liberty")
    expect(group).to_contain_text("D5")
    expect(changes.locator("b")).to_have_text(["3", "2", "1"])
    assert board(page) == original
    assert page.evaluate("localStorage.getItem('masame.studyDraft')") == draft
    assert page.evaluate("window.__badukState.diagram.group.liberties") == [[3, 4]]
    assert page.evaluate("window.__badukState.diagram.points.length") == 2
    page.locator(".markup-visibility").click()
    page.wait_for_function("window.__badukState.diagram.points.length===0 && window.__badukState.diagram.group.stones.length===1")
    # Count green overlay pixels on the actual 2D or projected 3D postcard, not just in the model.
    def painted():
        return page.evaluate("""async()=>{
          const img = await createImageBitmap(await window.__badukView.snapshot())
          const c=document.createElement('canvas')
          c.width=c.height=512
          const ctx=c.getContext('2d')
          ctx.drawImage(img,0,0,512,512)
          img.close()
          const rgba=ctx.getImageData(0,0,512,512).data
          let count=0
          for(let i=0;i<rgba.length;i+=4) if(rgba[i+1]>rgba[i]*1.8 && rgba[i+1]>58 && rgba[i+2]>42) count++
          return count
        }""")
    colored = painted()
    page.keyboard.press("Escape")
    expect(group).to_have_count(0)
    expect(slider).to_have_value("6")
    assert painted() + 10 < colored
    canvas.focus()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(group).to_contain_text("Atari")
    expect(page.locator(".board-cursor")).to_contain_text("Groupe suivi" if fr else "Selected group")
    page.keyboard.press("ArrowUp")
    expect(page.locator(".board-cursor")).to_contain_text("Liberté" if fr else "Liberty")
    page.keyboard.press("Escape")
    expect(group).to_have_count(0)
    expect(canvas).to_be_focused()
    expect(slider).to_have_value("6")
    point(page, 3, 5)
    changes.first.click()
    expect(slider).to_have_value("2")
    expect(changes.first).to_have_attribute("aria-current", "step")
    expect(group).to_contain_text("3 libertés" if fr else "3 liberties")
    page.keyboard.press("Home")
    expect(slider).to_have_value("0")
    expect(group).to_contain_text("Avant la pose" if fr else "Before placement")
    group.locator(".sc-jump").click()
    expect(slider).to_have_value("2")
    page.locator(".to-start").click()
    point(page, 3, 4)
    expect(group).to_contain_text("Prise au coup 7" if fr else "Captured on move 7")
    expect(changes.locator("b")).to_have_text(["3", "2", "1", "×"])
    assert not page.evaluate("window.__badukState.diagram?.group")
    fits(page, ".study-chain, .sc-steps, .sc-steps button, .sc-title")
    # Hit the button without scrolling it into view. WebKit 26 returns unzoomed
    # DOMRects, so take the actual viewport coordinates from the browser.
    jump = group.locator(".sc-jump").bounding_box()
    page.mouse.click(jump["x"] + jump["width"] / 2, jump["y"] + jump["height"] / 2)
    expect(slider).to_have_value("6")
    assert board(page) == original
    point(page, 4, 3)
    point(page, 3, 4)
    expect(group).to_contain_text("2 pierres" if fr else "2 stones")
    expect(group).to_contain_text("D6 · C5 · E5")
    expect(changes.locator("b")).to_have_text(["3", "2", "1", "3"])
    work = page.evaluate("JSON.parse(localStorage.getItem('masame.studyDraft')).work.sgf")
    assert work.count("LB[") == work.count("TR[") == 1 and "SL[" not in work
    page.locator(".markup-toggle").click()
    expect(group).to_have_count(0)
    page.keyboard.press("Escape")
    point(page, 3, 5)
    expect(group).to_contain_text("D4")
    tabs.first.click()
    assert board(page) == original
    assert not page.evaluate("window.__badukState.inspectable || window.__badukState.diagram?.group")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def study_chain_3d(browser):
    study_chain(browser, "3d")


def study_chain_after_passes(browser):
    page, errors = launch(browser, record=RECORD[:-1] + ";B[];W[])", network=False, strict=True, touch=True)
    page.locator(".workspaces button").nth(1).click()
    slider = page.locator(".folio input[type=range]")
    expect(slider).to_have_value("8")
    canvas = page.locator("canvas")
    xy = canvas.evaluate("""async c=>{
        const {geom}=await import('/src/board/BoardView.ts')
        const g=geom(c.clientWidth,9,true,devicePixelRatio)
        return {x:g.P[3],y:g.P[5]}
    }""")
    canvas.tap(position=xy)
    group = page.locator(".study-chain")
    expect(group).to_contain_text("Atari")
    canvas.tap(position=xy)
    expect(group).to_have_count(0)
    canvas.focus()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(group).to_contain_text("1 liberty")
    page.keyboard.press("ArrowUp")
    page.keyboard.press("Enter")
    expect(slider).to_have_value("8")
    assert board(page)[5][3] == -1
    finish(page, errors)


def study_marks(browser):
    record = RECORD[:-1] + "SQ[fc]C[À étudier])"
    page, errors = launch(browser, record=record, lang="fr", network=False, strict=True, touch=True)
    original = board(page)
    tabs = page.locator(".workspaces button")
    toggle = page.locator(".markup-toggle")
    tools = page.locator(".markup-options button")
    slider = page.locator(".folio input[type=range]")
    canvas = page.locator("canvas")
    page.wait_for_function("window.__badukState.diagram?.points[0]?.shape==='SQ' && !window.__badukState.last")
    tabs.nth(1).click()
    toggle.click()
    expect(tools).to_have_count(8)
    expect(tools.first).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".folio-row button").last).to_be_disabled()
    point(page, 3, 5)  # White is already on D4. A symbol here must not attempt a move.
    page.wait_for_function("window.__badukState.diagram.points.some(p=>p.shape==='TR' && String(p.at)==='3,5')")
    tools.nth(4).click()
    canvas.focus()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("Enter")
    expect(page.locator(".board-cursor")).to_contain_text("D5 · vide · A")
    point(page, 4, 3)
    field = page.locator(".markup-help input")
    expect(field).to_have_attribute("placeholder", "C")
    field.fill("a:b")
    expect(field).to_have_attribute("aria-invalid", "true")
    point(page, 6, 6)
    expect(field).to_have_value("a:b")
    field.fill("星")
    # An actual touch on a stone adds a mark immediately, with no second tap.
    xy = canvas.evaluate("""async c=>{
        const {geom}=await import('/src/board/BoardView.ts')
        const g=geom(c.clientWidth,9,true,devicePixelRatio)
        return {x:g.P[6],y:g.P[6]}
    }""")
    canvas.tap(position=xy)
    page.wait_for_function("window.__badukState.diagram.points.some(p=>p.label==='星' && p.at[0]===6)")
    tools.nth(5).click()
    point(page, 3, 5)
    expect(page.locator(".markup-help")).to_contain_text("D4")
    page.keyboard.press("Escape")
    expect(tools.nth(5)).to_have_attribute("aria-pressed", "true")
    assert not page.evaluate("window.__badukState.diagram.anchor")
    point(page, 3, 5)
    point(page, 3, 4)
    page.wait_for_function("window.__badukState.diagram.links.length===1")
    page.keyboard.press("Control+z")
    page.wait_for_function("window.__badukState.diagram.links.length===0")
    page.keyboard.press("Control+Shift+z")
    page.wait_for_function("window.__badukState.diagram.links.length===1")
    fits(page, ".folio, .study-heading, .markup-options, .markup-help")
    page.keyboard.press("p")
    expect(slider).to_have_value("6")
    assert original == board(page)
    work = page.evaluate("JSON.parse(localStorage.getItem('masame.studyDraft')).work.sgf")
    for fragment in ["SQ[fc]", "C[À étudier]", "TR[df]", "LB[de:A][ed:B][gg:星]", "AR[df:de]"]:
        assert fragment in work, fragment
    point(page, 0, 0)
    slider.press("ArrowLeft")
    page.wait_for_function("!window.__badukState.diagram")
    page.keyboard.press("Escape")
    expect(toggle).to_have_attribute("aria-expanded", "false")
    page.locator(".find-trigger").click()
    entry = page.locator(".quick-find input")
    entry.fill("repères")
    expect(page.locator(".quick-find [role=option]")).to_have_count(1)
    expect(page.locator(".lib-diagram image")).to_have_count(1)
    entry.press("Enter")
    expect(slider).to_have_value("6")
    assert original == board(page)
    # The visibility and markup controls stay on one line at compact panel widths.
    assert page.locator(".markup-actions").evaluate("""el => {
        const [eye, draw] = Array.from(el.children, e => e.getBoundingClientRect())
        return Math.abs(eye.y - draw.y) < 1 && eye.right <= draw.left
    }""")
    page.get_by_role("button", name="Masquer les repères").click()
    page.wait_for_function("!window.__badukState.diagram && window.__badukState.last")
    page.get_by_role("button", name="Afficher les repères").click()
    page.wait_for_function("window.__badukState.diagram?.links.length===1 && !window.__badukState.last")
    assert page.evaluate("JSON.parse(localStorage.getItem('masame.studyDraft')).work.sgf") == work
    page.reload()
    page.wait_for_function("window.__badukState?.diagram?.points.length===1")
    tabs.nth(1).click()
    page.wait_for_function("window.__badukState.diagram?.links.length===1")
    toggle.click()
    tools.last.click()
    point(page, 3, 5)
    page.wait_for_function("window.__badukState.diagram.links.length===0 && window.__badukState.diagram.points.length===4")
    assert original == board(page)
    tabs.first.click()
    page.wait_for_function("window.__badukState.diagram?.points.length===1 && !window.__badukState.drawing")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def study_marks_3d(browser):
    page, errors = launch(browser, mode="3d", network=False, strict=True)
    page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)
    original = board(page)
    tabs = page.locator(".workspaces button")
    tabs.nth(1).click()
    toggle = page.locator(".markup-toggle")
    expect(toggle).to_have_text("Markup")

    def ink_pixels():
        return page.evaluate("""async()=>{
            const view=window.__badukView, image=new Image()
            const url=URL.createObjectURL(await view.snapshot())
            try {
              image.src=url
              await image.decode()
              const c=document.createElement('canvas')
              c.width=c.height=480
              const x=c.getContext('2d')
              x.drawImage(image,0,0,480,480)
              const pix=x.getImageData(0,0,480,480).data
              let count=0
              for(let i=0;i<pix.length;i+=4) {
                if(pix[i]>118 && pix[i]>pix[i+1]*2.4 && pix[i+1]<76 && pix[i+2]<79) count++
              }
              return count
            } finally { URL.revokeObjectURL(url) }
        }""")

    before = ink_pixels()
    toggle.click()
    point(page, 3, 5)
    page.get_by_role("button", name="Arrow", exact=True).click()
    point(page, 3, 5)
    point(page, 3, 4)
    page.wait_for_function("window.__badukState.diagram?.links.length===1")
    assert ink_pixels() > before + 20
    page.locator(".camera-line .seg button").last.click()
    page.wait_for_function("window.__badukView.options.camera==='contemplation'")
    assert board(page) == original
    expect(toggle).to_have_text("Done")
    toggle.click()
    assert ink_pixels() > 20
    tabs.nth(2).click()
    page.wait_for_function("!window.__badukState.diagram && !window.__badukView.ink")
    assert board(page) == original
    finish(page, errors)


def fullscreen(browser):
    for platform in ("Win32", "Linux x86_64", "MacIntel"):
        page, errors = launch(browser, platform=platform, strict=True)
        initial = board(page)
        settings = page.locator(".doors button").last
        switch = page.get_by_role("switch", name="Full screen")
        page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:window|set_theme' && c.args.value==='light')")
        if platform == "MacIntel":
            settings.click()
            expect(switch).to_have_count(0)  # managed by the native menu
        else:
            page.keyboard.press("F11")
            settings.click()
            expect(switch).to_be_checked()
            page.keyboard.press("Escape")
            expect(page.locator(".sheet")).to_have_count(0)
            assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='plugin:window|set_fullscreen').length") == 1
            page.keyboard.press("Escape")
            page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:window|set_fullscreen' && c.args.value===false)")
            settings.click()
            expect(switch).not_to_be_checked()
        page.keyboard.press("Escape")
        assert board(page) == initial
        finish(page, errors)


def panels(browser):
    page, errors = launch(browser)
    doors = page.locator(".doors button")
    doors.first.click()
    prints = page.locator(".board-print")
    expect(prints).to_have_count(3)
    assert prints.evaluate_all("els => els.map(el => el.querySelectorAll('circle').length)") == [5, 5, 9]
    page.get_by_role("radio", name="9×9", exact=True).press("Home")
    expect(page.get_by_role("radio", name="9×9", exact=True)).to_be_checked()
    fits(page, ".sheet, .sheet .seg")
    page.keyboard.press("Escape")
    doors.nth(1).click()
    sheet = page.locator(".sheet")
    sheet.evaluate("el=>el.scrollTop=el.scrollHeight")
    tabs = sheet.locator("header .seg button")
    expect(tabs.last).to_be_in_viewport()
    tabs.last.click()
    expect(sheet.locator(".progress").first).to_be_visible()
    assert sheet.evaluate("el=>el.scrollTop") == 0
    tabs.last.press("Home")
    expect(sheet.locator(".first-route")).to_be_visible()
    page.keyboard.press("Escape")
    expect(doors.nth(1)).to_be_focused()
    finish(page, errors)


def panel_position(browser, mode="2d"):
    page, errors = launch(browser, mode=mode, lang="fr" if mode == "2d" else "en", strict=True)
    if mode == "3d":
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)
        page.locator(".camera-line .seg button").last.click()
        page.wait_for_function("window.__badukView.options.camera==='contemplation'")
        page.mouse.move(455, 334)
        page.mouse.down(button="right")
        page.mouse.move(497, 340, steps=4)
        page.mouse.up(button="right")
        page.wait_for_function("window.__badukView.cameraPose().yaw!==0")
        orbit = page.evaluate("window.__badukView.cameraPose()")
    initial = board(page)
    page.evaluate("window.initialView=window.__badukView; void 0")
    stage = page.locator(".stage")
    settings = page.locator(".doors button").last
    choices = page.locator(".panel-position [role=radio]")
    sheet = page.locator(".sheet")
    start = page.locator(".card").bounding_box()
    page.locator(".find-trigger").click()
    field = page.locator(".quick-find input")
    field.fill("panneau à gauche" if mode == "2d" else "left panel")
    field.press("Enter")
    expect(choices.last).to_be_checked()
    expect(choices.last).to_be_focused()
    expect(choices.last).to_be_in_viewport()
    choices.last.press("ArrowLeft")
    expect(choices.first).to_be_checked()
    expect(choices.first).to_be_focused()
    # Stay under the pointer until Settings closes.
    assert sheet.bounding_box()["x"] > 100
    fits(page, ".sheet, .panel-position, .panel-position .seg")
    page.keyboard.press("Escape")
    expect(stage).to_have_attribute("data-panel-left", "true")
    assert page.evaluate("window.initialView===window.__badukView")
    assert board(page) == initial
    bounds = page.locator(".card").bounding_box()
    assert abs(bounds["x"] + start["x"] + start["width"] - page.viewport_size["width"]) < 2
    panel_end = bounds["x"] + bounds["width"]
    if mode == "3d":
        assert page.evaluate("window.__badukView.cameraPose()") == orbit
        page.wait_for_function("edge=>window.__badukView.debug.project(0,0)[0]>edge", arg=panel_end)
    else:
        assert page.locator("canvas").bounding_box()["x"] > panel_end
    page.locator(".open-atelier").click()
    dock = sheet.bounding_box()
    assert dock["x"] == 0
    expected_width = 430 if mode == "3d" else 900 * .48  # 150% on a 900 px window
    assert abs(dock["width"] - expected_width) <= 1, dock
    assert dock["width"] <= page.locator(".board-wrap").bounding_box()["x"]
    page.keyboard.press("Escape")
    page.locator(".panel-toggle").click()
    expect(page.locator(".card.off")).to_be_visible()
    assert page.locator(".card").bounding_box()["x"] < 80
    page.locator(".panel-toggle").click()
    page.keyboard.press("q")
    expect(page.locator(".stage.silent")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".card")).to_be_visible()
    assert board(page) == initial
    page.keyboard.press("Alt+2")
    page.locator(".markup-toggle").wait_for()
    # Let the ResizeObserver deliver the smaller frame after the full-window view.
    page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
    # D5 captures D4. A visually flipped board, stale projection, or stale hit testing fails here.
    point(page, 3, 4)
    page.wait_for_function("window.__badukState.signMap[4][3]===1 && window.__badukState.signMap[5][3]===0")
    if mode == "2d":
        page.reload()
        page.wait_for_function("window.__badukState && document.querySelector('.workspaces')")
        expect(stage).to_have_attribute("data-panel-left", "true")
        for w, h in [(820, 606), (2560, 1080), (3440, 1440), (900, 640)]:
            page.set_viewport_size({"width": w, "height": h})
            page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
            fits(page, ".desktop, .card, .workspaces")
            # WebKit 26 reports getBoundingClientRect in the zoomed element's
            # own units. Compare the panel and canvas in Playwright viewport pixels.
            pane = page.locator(".card").bounding_box()
            canvas = page.locator("canvas").bounding_box()
            gap = canvas["x"] - pane["x"] - pane["width"]
            centre = canvas["x"] + canvas["width"] / 2
            note = page.locator(".board-wrap > .note").evaluate(
                "el=>{const box=el.getBoundingClientRect(); return box.left+box.width/2}")
            assert pane["x"] > 0 and gap > 10 and abs(centre-note)<2, (w, gap, centre, note)
            if w >= 2560:
                assert abs(centre-w/2) <= 2 and gap < 100, (w, gap, centre)
    settings.click()
    assert sheet.bounding_box()["x"] == 0
    expect(choices.first).to_be_checked()
    choices.last.click()
    page.keyboard.press("Escape")
    expect(stage).not_to_have_attribute("data-panel-left", "true")
    expect(settings).to_be_focused()
    assert abs(page.locator(".card").bounding_box()["x"] - start["x"]) < 2
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def panel_position_3d(browser):
    panel_position(browser, "3d")


def practice_home(browser):
    for has_net in [False, True]:
        page, errors = launch(browser, network=has_net, strict=True)
        old = board(page)
        page.keyboard.press("d")
        sheet = page.get_by_role("dialog", name="Learn", exact=True)
        expect(sheet.locator(".td-rail .cur")).to_contain_text("Joseki")
        expect(sheet.locator(".td-rail .done")).to_have_count(0)
        expect(sheet.locator(".td .btn")).to_have_text("Start")
        if has_net:
            expect(sheet.locator(".td-rail .empty")).to_have_text("–ExercisesNothing to review")
            expect(sheet.locator(".activity-list")).to_contain_text("After a review")
        fits(page, ".activity-list, .activity-list button, .practice-time, .td-rail li")
        sheet.get_by_role("radio", name="10 min").click()
        expect(sheet.locator(".td")).to_have_count(0)
        expect(sheet.get_by_role("button", name="Count on 9 × 9")).to_be_enabled()
        sheet.get_by_role("radio", name="Progress", exact=True).click()
        expect(sheet.locator(".journal-start")).to_be_visible()
        expect(sheet.locator(".practice-log")).to_have_count(0)
        sheet.get_by_role("button", name="Choose an exercise").click()
        entry = sheet.locator(".deck-row").first
        expect(entry).to_be_focused()
        expect(entry).to_be_in_viewport(ratio=0.98)
        sheet.locator(".deck-row").filter(has_text="Life and death").click()
        cta = page.locator(".ex .btn.accent")
        expect(cta).to_have_text("My games" if has_net else "Networks…")
        destination = page.get_by_role("dialog", name="My games" if has_net else "Networks", exact=True)
        cta.click()
        expect(destination).to_be_visible()
        page.keyboard.press("Escape")
        expect(cta).to_be_focused()
        page.keyboard.press("Escape")
        assert board(page) == old
        assert page.evaluate("localStorage.getItem('masame.journal')") is None
        assert not page.evaluate("window.__badukMock.calls.some(c => c.cmd === 'engine_analyze' || c.cmd === 'networks_download')")
        finish(page, errors)


def practice_month(browser):
    page, errors = launch(browser, lang="fr", network=False, strict=True)
    # A month of training without a single game still has content. Both failed attempts are on the same day.
    page.evaluate("""() => localStorage.setItem('masame.journal', JSON.stringify({v:1, events:[
        {k:'exercise',ok:false,t:Date.now()},{k:'exercise',ok:false,t:Date.now()},
        {k:'joseki',id:'future',ok:true,t:Date.now()+3600000}]}))""")
    page.keyboard.press("d")
    page.get_by_role("radio", name="Progrès", exact=True).click()
    expect(page.locator(".practice-log tbody tr")).to_have_count(1)
    expect(page.locator(".letter p")).to_have_text(["Ton journal compte 1 jour de pratique."])
    expect(page.locator(".journal-start")).to_have_count(0)
    page.locator(".practice-help summary").click()
    expect(page.locator(".practice-help .progress")).to_have_count(3)
    expect(page.locator(".practice-help .progress").first).to_be_visible()
    finish(page, errors)


def practice_log(browser):
    for lang in ("fr", "en"):
        page, errors = launch(browser, lang=lang)
        original = board(page)
        raw = page.evaluate("""() => {
          const events = [
            {t:+new Date(2024, 10, 4, 18), k:'classic', ok:false},
            {t:+new Date(2024, 11, 30, 14), k:'tsumego', ok:true},
            {t:+new Date(2024, 11, 30, 15), k:'tsumego', ok:false},
            {t:+new Date(2024, 11, 30, 17), k:'ritual', ok:true},
            {t:+new Date(2025, 0, 1, 16), k:'count', ok:true}
          ]
          const raw = JSON.stringify({v:1,events})
          localStorage.setItem('masame.journal', raw)
          return raw
        }""")
        page.locator(".doors button").nth(1).click()
        page.locator(".sheet header .seg button").last.click()
        log = page.locator(".practice-log")
        expect(log).to_contain_text("2 jours" if lang == "fr" else "2 days")
        expect(log.locator("h3")).to_contain_text("2024")
        expect(log.locator("h3")).to_contain_text("2025")
        expect(log.locator("tbody tr")).to_have_count(2)
        days = log.locator(".week-days button")
        expect(days).to_have_count(2)
        days.first.press("Enter")
        expect(days.first).to_have_attribute("aria-pressed", "true")
        expect(log.locator("tbody tr")).to_have_count(1)
        expect(log.locator("tbody tr")).to_contain_text("1 sur 2" if lang == "fr" else "1 of 2")
        expect(log.locator(".week-summary p")).to_have_count(1)
        log.locator(".week-heading button").press("Enter")
        expect(days.first).to_be_focused()
        expect(log.locator("tbody tr")).to_have_count(2)
        days.last.click()
        expect(log.locator(".week-summary p")).to_have_count(0)
        older, newer = log.locator(".week-range button").all()
        older.press("Enter")
        expect(older).to_have_attribute("aria-disabled", "true")
        expect(log.locator("tbody")).to_contain_text("0 sur 1" if lang == "fr" else "0 of 1")
        expect(log.locator("[aria-pressed=true]")).to_have_count(0)
        newer.click()
        expect(log.locator("tbody tr")).to_have_count(2)
        fits(page, ".practice-log, .week-days, .week-range, .week-summary, .sheet")
        page.keyboard.press("Escape")
        assert board(page) == original
        assert page.evaluate("localStorage.getItem('masame.journal')") == raw
        finish(page, errors)


def workshop(browser):
    page, errors = launch(browser, lang="fr")
    original = board(page)
    settings = page.locator(".doors button").last
    settings.click()
    tabs = page.locator(".sheet header .seg button")
    tabs.first.press("End")
    expect(page.locator(".shortcut-list")).to_be_visible()
    tabs.last.press("Home")
    page.locator(".studio-entry").click()
    page.wait_for_function("window.__badukState.frameOnly && !window.__badukState.interactive")
    page.locator(".gallery [aria-checked=true]").first.press("ArrowRight")
    expect(page.locator(".gallery [aria-checked=true]")).to_be_focused()
    expect(page.locator(".studio-back")).to_have_css("background-color", "rgba(0, 0, 0, 0)")
    page.get_by_role("radio", name="Mes ateliers").click()
    field = page.locator("#preset-name")
    field.fill("Jardin")
    field.press("Enter")
    expect(page.locator(".recall-look")).to_contain_text("Jardin")
    field.fill(" jardin ")
    expect(page.locator(".preset-form button")).to_be_disabled()
    page.locator(".look-actions button").first.click()
    expect(field).to_be_focused()
    field.fill("Pluie")
    field.press("Enter")
    expect(page.locator(".recall-look")).to_contain_text("Pluie")
    page.locator(".look-actions button").nth(1).click()
    page.locator(".confirm-look .accent").click()
    page.locator(".look-actions button").last.click()
    page.locator(".confirm-look .link").click()
    expect(page.locator(".recall-look")).to_have_count(1)
    fits(page, ".sheet, .atelier, .saved-looks, .preset-form, .saved-look")
    page.keyboard.press("Escape")
    expect(page.locator(".studio-entry")).to_be_focused()
    page.locator(".sheet .close").press("Shift+Tab")
    expect(page.locator(".sheet :focus")).to_have_count(1)
    page.keyboard.press("Tab")
    expect(page.locator(".sheet .close")).to_be_focused()
    page.keyboard.press("Escape")
    expect(settings).to_be_focused()
    assert board(page) == original
    page.reload()
    page.locator(".open-atelier").click()
    page.get_by_role("radio", name="Mes ateliers").click()
    expect(page.locator(".recall-look")).to_contain_text("Pluie")
    page.locator(".look-actions button").last.click()
    page.locator(".confirm-look .accent").click()
    expect(page.locator(".recall-look")).to_have_count(0)
    finish(page, errors)



def library(browser):
    def entry(i, name, size):
        return {"id": f"game{i}", "source": "file", "date": 1700000000000-i, "me": 0, "size": size,
                "komi": 6.5, "handicap": 0, "black": {"name": name, "rank": ""}, "white": {"name": "W", "rank": ""}}
    rows = [{**entry(1, "Aya", 19), "review": {"moments": 0}, "result": "W+R"},
            {**entry(2, "Aya", 9), "favorite": True}, entry(3, "Noé", 13)]
    page, errors = launch(browser, record=None, network=False, commands={
        "library_list": {"ok": rows}, "library_write": [{"err": {"code": "io"}}, {"ok": None}]})
    page.locator(".doors button").nth(2).click()
    marks = page.locator(".lib-favorite")
    expect(marks).to_have_count(3)
    marks.first.click()
    expect(page.locator(".lib-panel [role=alert]")).to_be_visible()
    expect(marks.first).to_have_attribute("aria-pressed", "false")
    marks.first.click()
    expect(marks.first).to_have_attribute("aria-pressed", "true")
    page.locator(".lib-options button").click()
    expect(marks).to_have_count(2)
    page.get_by_role("combobox", name="Board size").select_option("19")
    page.get_by_role("combobox", name="Game status").select_option("reviewed")
    page.get_by_role("searchbox").fill("AYA")
    expect(marks).to_have_count(1)
    expect(page.locator(".lib-row")).to_contain_text("Aya")
    fits(page, ".sheet, .lib-options, .lib-row")
    page.get_by_role("button", name="Reset filters").click()
    expect(marks).to_have_count(3)
    expect(page.get_by_role("searchbox")).to_be_focused()
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='library_read')")
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='library_write').every(c=>c.args.sgf===null)")
    finish(page, errors)


def keep_file(browser):
    page, errors = launch(browser, record=BRANCHES.replace("SZ[9]", "SZ[9]GN[Branches]"), lang="fr", network=False, commands={
        "library_write": [{"err": {"code": "io"}}, {"ok": None}]})
    original = board(page)
    expect(page.locator(".card .cta")).to_have_count(0)
    page.locator(".doors button").nth(2).click()
    keep = page.get_by_role("button", name="Garder ce SGF")
    expect(keep).to_be_visible()
    expect(page.locator(".lib-current .lib-title")).to_have_text("Branches")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='library_write')")
    keep.click()
    expect(page.locator(".lib-panel [role=alert]")).to_be_visible()
    expect(page.locator(".lib-row")).to_have_count(0)
    keep.click()
    expect(page.locator(".lib-row")).to_have_count(1)
    expect(page.locator(".lib-row")).to_be_focused()
    expect(page.locator(".lib-panel [role=alert]")).to_have_count(0)
    expect(keep).to_have_count(0)
    writes = page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='library_write').map(c=>c.args)")
    assert len(writes) == 2 and writes[0]["id"] == writes[1]["id"]
    assert writes[-1]["entry"]["title"] == "Branches"
    expect(page.locator(".lib-row .lib-title")).to_have_text("Branches")
    assert "C[notes]" in writes[-1]["sgf"] and "W[hh]" in writes[-1]["sgf"]
    page.keyboard.press("Escape")
    assert board(page) == original
    page.locator(".doors button").nth(2).click()
    expect(keep).to_have_count(0)
    expect(page.locator(".lib-row")).to_have_count(1)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)
    # A position with setup stones but no moves is also a document, never a welcome screen.
    for source in ["", "PC[https://online-go.com/game/7474]"]:
        page, errors = launch(browser, record=f"(;SZ[9]AB[dd]{source})", network=False)
        expect(page.locator(".card .cta")).to_have_count(0)
        page.locator(".doors button").nth(2).click()
        expect(page.get_by_role("button", name="Keep this SGF")).to_have_count(0 if source else 1)
        finish(page, errors)


def book_entry(key, **values):
    return {"id": key, "source": "file", "date": 1700000000000, "me": 0, "size": 9, "komi": 6.5, "handicap": 0,
            "black": {"name": "", "rank": ""}, "white": {"name": "", "rank": ""}, **values}


def browse_library(browser):
    # Legacy index, no title. A commented variation, a capture, a pass and a trailing comment.
    source = RECORD[:-1].replace("RU[Chinese]", "GN[Étude du kō]KM[7.5]") + ";C[Choix](;B[de];W[];C[Fin])(;B[ed]))"
    rows = [book_entry("old", favorite=True), book_entry("next", title="Lire les libertés", size=13)]
    page, errors = launch(browser, record=BRANCHES, network=False, lang="fr", strict=True, commands={
        "library_list": {"ok": rows}, "library_read": {"ok": source}})
    original = board(page)
    page.locator(".doors button").nth(2).click()
    search = page.get_by_role("searchbox", name="Chercher un adversaire ou un titre")
    search.fill("libertes")
    expect(page.locator(".lib-row")).to_have_count(1)
    expect(page.locator(".lib-row .lib-title")).to_have_text("Lire les libertés")
    search.fill("")
    first = page.locator(".lib-peek").first
    first.hover()
    assert not page.evaluate("window.__badukMock.calls.some(c => c.cmd === 'library_read')")
    first.click()
    preview = page.locator(".lib-preview")
    expect(preview).to_have_count(1)
    slider = preview.get_by_role("slider", name="Ligne principale")
    expect(slider).to_be_focused()
    expect(slider).to_have_value("8")
    expect(preview).to_contain_text("Blanc passe")
    expect(preview).to_contain_text("7,5")
    expect(page.locator(".lib-row").first).to_contain_text("Étude du kō")
    # The zoomed sheet must reveal the board without losing it behind its sticky header.
    assert preview.evaluate("""el => {
      const rect = el.getBoundingClientRect(), head = el.closest('.sheet').querySelector('header').getBoundingClientRect()
      return rect.top >= head.bottom - 1 && rect.bottom <= innerHeight + 1
    }""")
    fits(page, ".sheet, .lib-item, .lib-row, .lib-preview, .lib-details")
    page.keyboard.press("ArrowLeft")
    expect(slider).to_have_value("7")
    expect(preview).to_contain_text("Noir en D5")
    expect(preview.locator('[data-point="D5"][data-color="1"]')).to_have_count(1)
    expect(preview.locator('[data-point="D4"]')).to_have_count(0)
    page.keyboard.press("ArrowLeft")
    expect(slider).to_have_value("6")
    expect(preview.locator('[data-point="D4"][data-color="-1"]')).to_have_count(1)
    expect(preview.locator('[data-point="D5"]')).to_have_count(0)
    page.keyboard.press("Home")
    expect(slider).to_have_value("0")
    expect(preview.locator("[data-point]")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(preview).to_have_count(0)
    expect(first).to_be_focused()
    assert board(page) == original
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='library_read').length") == 1
    assert not page.evaluate("""window.__badukMock.calls.some(c => ['library_write','library_checkpoint',
      'library_current_write','library_sidecar_write','engine_analyze','network_install'].includes(c.cmd))""")
    page.keyboard.press("Escape")
    expect(page.locator(".sheet")).to_have_count(0)
    page.locator(".doors button").nth(2).click()
    search.fill("etude du ko")
    expect(page.locator(".lib-peek")).to_have_count(1)
    first.click()
    expect(slider).to_be_focused()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowLeft")
    preview.get_by_role("button", name="Ouvrir ici").click()
    expect(page.locator(".sheet")).to_have_count(0)
    # Six real moves and the attached SGF comment. The board cursor counts every node.
    expect(page.locator(".card .tl input[type=range]")).to_have_value("7")
    expect(page.locator(".record-notes .cmt")).to_have_text("Choix")
    expect(page.locator(".record-notes .lib-title")).to_have_text("Étude du kō")
    assert board(page)[5][3] == -1 and board(page)[4][3] == 0
    page.keyboard.press("ArrowRight")
    page.wait_for_function("window.__badukState.signMap[4][3] === 1 && !window.__badukState.signMap[5][3]")
    finish(page, errors)


def read_notes(browser):
    note = "A long passage " * 40
    sgf = ("(;SZ[9]GN[The third line]C[Root];B[dd]N[Connection]C[Cut here];C[Same move];W[gg]"
           "(;B[ea]C[" + note + "Ending])(;B[hd]C[Second branch]))")
    page, errors = launch(browser, record=sgf, network=False, strict=True)
    section = page.get_by_role("region", name="SGF notes")
    expect(section.locator(".lib-title")).to_have_text("The third line")
    text = section.locator(".cmt")
    expect(text).not_to_contain_text("Ending")
    section.get_by_role("button", name="Read more").click()
    expect(text).to_contain_text("Ending")
    expect(section).not_to_contain_text("Second branch")
    previous = section.get_by_role("button", name="Previous note")
    previous.click()
    expect(section).to_contain_text("Note 3 / 4")
    expect(text).to_have_text("Same move")
    assert board(page)[3][3] == 1 and board(page)[6][6] == 0
    previous.press("ArrowLeft")
    expect(text).to_have_text("Cut here")
    expect(section).to_contain_text("Connection")
    expect(page.locator(".tl input")).to_have_value("1")
    previous.press("ArrowLeft")
    expect(text).to_have_text("Root")
    expect(previous).to_have_attribute("aria-disabled", "true")
    previous.press("ArrowRight")
    expect(section).to_contain_text("Note 2 / 4")
    page.keyboard.press("End")
    expect(text).not_to_contain_text("Ending")
    page.locator(".vars button").first.click()
    expect(text).to_have_text("Second branch")
    assert text.evaluate("el => el.getBoundingClientRect().bottom <= el.closest('.body').getBoundingClientRect().bottom + 1")
    fits(page, ".card, .record-notes, .record-byline, .record-steps, .record-text")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze' || c.cmd==='library_write')")
    finish(page, errors)


def preview_guards(browser):
    rows = [book_entry("broken"), book_entry("live"), book_entry("ogs-12", source="ogs", ogsId=12, result="?"),
            book_entry("two", source="two")]
    replies = [{"err": {"code": "library_io"}}, {"ok": "(;SZ[9]AB[aa]AW[dd])"},
               {"ok": "(;SZ[9]XMOGSLIVE[12]RE[W+R];B[ab])"}, {"ok": RECORD}]
    page, errors = launch(browser, network=False, strict=True, commands={
        "library_list": {"ok": rows}, "library_read": replies})
    page.locator(".doors button").nth(2).click()
    peeks, panel = page.locator(".lib-peek"), page.locator(".lib-preview")
    expect(peeks).to_have_count(3)
    peeks.first.click()
    expect(panel).to_contain_text("Could not read")
    panel.get_by_role("button", name="Try again").click()
    expect(panel.locator('[data-point="A9"]')).to_have_count(1)
    expect(panel.locator("[data-point]")).to_have_count(2)
    expect(panel.get_by_role("slider")).to_have_count(0)
    peeks.nth(1).click()
    expect(panel).to_contain_text("unavailable")
    expect(panel.locator("svg")).to_have_count(0)
    expect(panel.locator("button")).to_have_count(0)
    peeks.last.click()
    expect(panel.get_by_role("button", name="Resume game")).to_be_visible()
    expect(panel.get_by_role("button", name="Open here")).to_have_count(0)
    page.get_by_role("searchbox").fill("new query")
    expect(panel).to_have_count(0)
    page.get_by_role("searchbox").fill("")
    expect(panel).to_have_count(0)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze' || c.cmd==='library_write')")
    finish(page, errors)
    # A protected document on the main board never offers a secondary preview.
    page, errors = launch(browser, record=RECORD.replace("SZ[9]", "SZ[9]XMOGSLIVE[12]"), network=False,
                          commands={"library_list": {"ok": rows}})
    page.locator(".doors button").nth(2).click()
    expect(page.locator(".lib-row")).to_have_count(4)
    expect(page.locator(".lib-peek")).to_have_count(0)
    finish(page, errors)


def switch_preview(browser):
    rows = [book_entry("slow"), book_entry("fast", title="Go")]
    page, errors = launch(browser, network=False, strict=True, commands={
        "library_list": {"ok": rows}, "library_read": [
            {"ok": "(;GN[Closed copy]SZ[9];B[dd])", "delay": 700}, {"ok": "(;SZ[9]AB[ee]AW[aa])"}]})
    page.locator(".doors button").nth(2).click()
    page.locator(".lib-peek").first.click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='library_read')")
    page.locator(".lib-peek").last.click()
    expect(page.locator(".lib-preview")).to_have_count(1)
    expect(page.locator('.lib-diagram [data-point="E5"]')).to_have_count(1)
    expect(page.locator(".lib-row").first).not_to_contain_text("Closed copy")
    expect(page.locator(".lib-komi")).to_have_count(0)  # the file states no komi
    page.locator(".sheet .close").click()
    expect(page.locator(".sheet")).to_have_count(0)
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='library_write')")
    finish(page, errors)
    page, errors = launch(browser, network=False, mobile=True, commands={"library_list": {"ok": rows}})
    page.locator(".doors button").nth(2).tap()
    expect(page.locator(".lib-row")).to_have_count(2)
    expect(page.locator(".lib-peek, .record-notes")).to_have_count(0)
    expect(page.locator(".lib-row .lib-title")).to_have_text("Go")
    page.get_by_role("searchbox", name="Search by opponent or title").fill("go")
    expect(page.locator(".lib-row")).to_have_count(1)
    finish(page, errors)


def book_caption(browser):
    # The open SGF is 9x9 under Chinese rules. Neither value belongs to the opening books.
    page, errors = launch(browser, record=RECORD.replace("RU[", "KM[7.5]RU["), network=False, strict=True)
    original = board(page)
    caption = page.locator(".meta > span").first
    expect(caption).to_have_text("9×9 · komi 7.5 · Chinese rules")
    for book in ["Joseki", "Fuseki"]:
        page.keyboard.press("d")
        page.locator(".deck-row").filter(has=page.get_by_text(book, exact=True)).click()
        page.wait_for_function("window.__badukState.signMap.length===19")
        expect(caption).to_have_text("19×19 · komi 6.5 · Japanese rules")
        page.get_by_role("button", name="Try the first lesson").click()
        expect(caption).to_have_text("19×19 · komi 6.5 · Japanese rules")
        page.keyboard.press("Escape")
        expect(caption).to_have_text("9×9 · komi 7.5 · Chinese rules")
        assert board(page) == original
    finish(page, errors)


def guided_counts(browser, mode="2d"):
    page, errors = launch(browser, mode=mode, network=False, lang="fr", strict=True)
    original = board(page)
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=60000)
    stored = """['masame.journal','masame.counting','masame.today'].map(k => localStorage.getItem(k))"""
    before = page.evaluate(stored)
    page.keyboard.press("d")
    page.locator(".deck-row").filter(has=page.get_by_text("Compter", exact=True)).click()
    panel = page.locator(".count-example")
    action = page.locator(".count-action")
    expect(panel.locator("h2")).to_have_text("Les points neutres")
    territory = "window.__badukState.counting.territory.flat()"
    count = lambda: page.evaluate(territory + ".filter(Boolean).length")
    empty = board(page)
    assert count() == 0 and len(empty) == 9
    point(page, 0, 0)
    expect(panel.get_by_role("status")).to_have_text("12 points pour Noir.")
    point(page, 1, 1)
    assert count() == 12 and board(page) == empty
    point(page, 4, 0)
    expect(panel.get_by_role("status")).to_contain_text("neutres")
    assert count() == 12
    point(page, 3, 0)
    expect(panel.get_by_role("status")).to_contain_text("vivante")
    # Walk the other regions using only the keyboard. The centre stays neutral.
    action.focus()
    for _ in range(3):
        page.keyboard.press("Enter")
    expect(action).to_have_text("Masquer le décompte")
    assert count() == 48
    page.keyboard.press("Enter")
    assert count() == 0
    choices = panel.locator(".count-choices button")
    fits(page, ".count-example, .count-example table, .count-choices, .count-action")
    choices.nth(1).click()
    expect(panel.locator("h2")).to_have_text("Bien vu · Égalité")
    assert count() == 48
    expect(panel.locator("h2")).to_be_focused()
    action.click()
    expect(panel.locator("h2")).to_have_text("Les prisonniers")
    choices.nth(1).click()
    expect(panel.get_by_role("status")).to_contain_text("Ton choix était Blanc +3.")
    expect(panel.locator("tfoot td")).to_have_text(["29", "28"])
    action.click()
    expect(panel.locator("h2")).to_have_text("Le komi")
    expect(page.locator(".meta > span").first).to_have_text("9×9 · komi 6,5 · règles japonaises")
    # Even with the large text preference the answers fit on the small desktop.
    assert choices.last.evaluate("""el => { const a=el.getBoundingClientRect(), b=el.closest('.body').getBoundingClientRect()
        return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 }""")
    choices.last.focus()
    page.keyboard.press("Enter")
    expect(panel.locator("h2")).to_have_text("Bien vu · Blanc +3,5")
    expect(panel.locator("tfoot td")).to_have_text(["28", "31,5"])
    action.click()
    expect(panel.locator("h2")).to_have_text("Les points neutres")
    assert count() == 0
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    assert board(page) == original and page.evaluate(stored) == before
    finish(page, errors)


def guided_counts_3d(browser):
    guided_counts(browser, mode="3d")


def share_position(browser, mode="2d"):
    collection = ("(;SZ[13]KM[7.5]RU[Chinese]PB[Sora]PW[Yuki]C[Private];B[dd];W[dc];B[cc]TR[dd])"
                  "(;SZ[9]GN[Second game];W[ee])")
    page, errors = launch(browser, mode=mode, record=collection, lang="fr", network=False, strict=True,
                          platform="Win32", commands={
        "plugin:dialog|save": [{"ok": None}, {"ok": "diagram.sgf"}, {"ok": "archive.sgf"}],
        "plugin:fs|write_text_file": {"ok": None}})
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=90000)
    original = board(page)
    share = page.get_by_role("button", name="Partager", exact=True)
    modal = page.get_by_role("dialog", name="Partager")
    diagram = modal.get_by_role("button", name="Position seule (SGF)", exact=True)
    writes = "window.__badukMock.calls.filter(c=>c.cmd==='plugin:fs|write_text_file')"
    share.click()
    expect(modal.locator(".share-board")).to_contain_text("13×13 · Trait à Blanc")
    expect(modal.locator(".share-board circle[data-point]")).to_have_count(3)
    expect(modal.locator("#share-sgf")).to_contain_text("2 parties")
    fits(page, ".share-list, .share-source, .share-list button")
    # Cancelling a native save dialog keeps the sheet, no file and no success message.
    diagram.click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:dialog|save')")
    assert page.evaluate(writes + ".length") == 0
    expect(modal.get_by_role("status")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(share).to_be_focused()
    page.keyboard.press("d")
    page.locator(".activity-list .collection button").first.click()
    expect(page.locator(".count-example")).to_be_visible()
    example = board(page)
    share.click()
    expect(modal.locator(".share-board .share-source")).to_contain_text("9×9")
    expect(modal.locator(".share-record .share-source")).to_contain_text("Partie en arrière-plan")
    expect(modal.locator(".share-record .share-source")).to_contain_text("13×13")
    expect(modal.locator(".share-board circle[data-point]")).to_have_count(sum(bool(c) for r in example for c in r))
    diagram.click()
    expect(modal.get_by_role("status")).to_have_text("Position enregistrée.")
    text = page.evaluate("new TextDecoder().decode(" + writes + "[0].args)")
    assert "SZ[9]" in text and "KM[0]" in text and "RU[japanese]" in text
    assert not any(item in text for item in ("Sora", "Yuki", "Private", "TR[", "Second game", "SZ[13]"))
    assert page.evaluate("""async text=>{
        const {loadSgf}=await import('/src/sgf.ts')
        const g=loadSgf(text)
        return g.moves.length===0 && JSON.stringify(g.board.signMap)===JSON.stringify(window.__badukState.signMap)
    }""", text)
    # The shortcut shown in this modal still saves the complete game, with its collection tail.
    page.keyboard.press("Control+s")
    expect(modal).to_have_count(0)
    page.wait_for_function(writes + ".length===2")
    full = page.evaluate("new TextDecoder().decode(" + writes + "[1].args)")
    assert all(item in full for item in ("Sora", "Yuki", "Private", "TR[dd]", "Second game", "SZ[13]"))
    assert board(page) == example
    page.locator(".acts button").first.click()
    expect(page.locator(".count-example")).to_have_count(0)
    assert board(page) == original
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def share_position_3d(browser):
    share_position(browser, mode="3d")


def share_draft(browser):
    page, errors = launch(browser, network=False, strict=True, commands={
        "plugin:dialog|save": {"ok": "draft.sgf"}, "plugin:fs|write_text_file": {"ok": None}})
    previous = seed_draft(page)
    page.locator(".workspaces button").nth(1).click()
    expect(page.locator(".saved-study")).to_be_visible()
    share = page.get_by_role("button", name="Share", exact=True)
    share.click()
    expect(page.locator(".share-board .share-source")).to_contain_text("9×9")
    expect(page.locator(".share-record .share-source")).to_contain_text("13×13")
    expect(page.locator(".share-record .lib-diagram image")).to_have_count(1)
    page.get_by_role("button", name="Export draft (SGF)").click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:fs|write_text_file')")
    text = page.evaluate("new TextDecoder().decode(window.__badukMock.calls.find(c=>c.cmd==='plugin:fs|write_text_file').args)")
    assert "SZ[13]" in text and "TR[dd]" in text and "Premier commentaire" in text
    share.click()
    page.locator(".share-record button").nth(1).click()
    expect(page.locator(".kifu-head")).to_contain_text("13×13")
    expect(page.locator(".kifu-sheet img").first).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".saved-study")).to_be_visible()
    assert page.evaluate("localStorage.getItem('masame.studyDraft')") == previous
    assert len(board(page)) == 9
    finish(page, errors)


def share_touch(browser):
    page, errors = launch(browser, mobile=True, strict=True, network=False, commands={
        "plugin:dialog|save": {"ok": "touch.sgf"}, "plugin:fs|write_text_file": {"ok": None}})
    page.set_viewport_size({"width": 320, "height": 568})
    page.add_style_tag(content=":root{--safe-t:24px!important;--safe-b:24px!important}")
    page.get_by_role("button", name="Share", exact=True).tap()
    expect(page.locator(".share-board")).to_be_visible()
    fits(page, ".sheet, .share-list, .share-list button")
    assert page.locator(".share-list button").evaluate_all("""buttons=>buttons.every(b=>{
        const r=b.getBoundingClientRect()
        return r.height>=44 && r.bottom<=document.querySelector('.doors').getBoundingClientRect().top
    })""")
    page.get_by_role("button", name="Position only (SGF)").tap()
    expect(page.locator(".share-board [role=status]")).to_have_text("Position saved.")
    page.get_by_role("button", name="Close", exact=True).tap()
    expect(page.locator(".share-board")).to_have_count(0)
    finish(page, errors)


def mobile_counts(browser):
    # The dock stays active over sheets. A row seen through a translucent bar can
    # otherwise open a different tab when tapped by coordinates or accessibility.
    for w, h, top, safe, lang in [(320, 568, 20, 0, "fr"), (393, 852, 59, 34, "en")]:
        page, errors = launch(browser, lang=lang, mobile=True, network=False, strict=True)
        page.set_viewport_size({"width": w, "height": h})
        page.add_style_tag(content=f":root{{--safe-t:{top}px!important;--safe-b:{safe}px!important}}")
        original = board(page)
        saved = """['masame.counting','masame.journal','masame.today'].map(k=>localStorage.getItem(k))"""
        before = page.evaluate(saved)
        doors = page.locator(".doors button")
        for index in (3, 2, 1):
            doors.nth(index).tap()
            expect(doors.nth(index)).to_have_attribute("aria-current", "true")
            expect(page.locator(".sheet")).to_be_visible()
            assert page.locator(".sheet").evaluate("""s=>s.getBoundingClientRect().top + s.clientHeight
              <= document.querySelector('.doors').getBoundingClientRect().top""")
        row = page.locator(".activity-list .collection button").first
        expect(row).to_contain_text("Trois positions guidées" if lang == "fr" else "Three guided positions")
        assert row.evaluate("""e=>{const r=e.getBoundingClientRect()
          return r.bottom <= document.querySelector('.doors').getBoundingClientRect().top &&
            e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
        row.tap()
        card = page.locator(".count-example")
        expect(card).to_be_visible()
        expect(page.locator(".meta .cands")).to_be_hidden()
        note = page.locator(".board-wrap > .note")
        expect(note).to_contain_text("Touche" if lang == "fr" else "Tap")
        canvas = page.locator("canvas")
        page.wait_for_function("window.__badukState.counting?.areas")
        start = canvas.bounding_box()

        def answers_fit():
            buttons = card.locator(".count-choices button")
            expect(buttons).to_have_count(3)
            assert buttons.evaluate_all("""els=>els.every(e=>{
              const r=e.getBoundingClientRect(), p=e.closest('.body').getBoundingClientRect()
              return r.height>=44 && r.bottom<=p.bottom+0.5 && r.top>=p.top-0.5 && e.scrollWidth<=e.clientWidth+1
            })""")
            assert canvas.bounding_box() == start
            return buttons

        # Test the actual 2D board by touch, including the neutral central file.
        cells = canvas.evaluate("""async c=>{
          const {geom}=await import('/src/board/BoardView.ts')
          return geom(c.clientWidth,9,true,devicePixelRatio).P
        }""")
        for x, label in [(0, "12"), (4, "neutre" if lang == "fr" else "neutral"),
                         (3, "vivante" if lang == "fr" else "living")]:
            canvas.tap(position={"x": cells[x], "y": cells[0]})
            expect(note).to_contain_text(label)
            assert note.locator(":scope > span").evaluate("e=>e.scrollHeight<=e.clientHeight+1")
        assert page.evaluate("window.__badukState.counting.territory.flat().filter(Boolean).length") == 12
        for n, choice, totals in [(0, 1, ["24", "24"]), (1, 1, ["29", "28"]),
                                  (2, 2, ["28", "31,5" if lang == "fr" else "31.5"])]:
            expect(card.locator(".lab")).to_contain_text(f"{n + 1} / 3")
            answers_fit().nth(choice).tap()
            expect(card.locator("tfoot td")).to_have_text(totals)
            assert canvas.bounding_box() == start
            if n == 1:
                expect(card.get_by_role("status")).to_contain_text("Ton choix" if lang == "fr" else "You chose")
            page.locator(".count-action").tap()
        expect(card.locator(".lab")).to_contain_text("1 / 3")
        page.locator(".acts button").first.tap()
        expect(card).to_have_count(0)
        expect(page.locator(".meta .cands")).to_be_visible()
        assert board(page) == original and page.evaluate(saved) == before
        assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
        finish(page, errors)


def mobile_personal_counts(browser):
    personal_counts(browser, mobile=True)


def personal_counts(browser, mobile=False):
    # A guided example must not displace or regrade the player's own estimate.
    game = {"id": "first", "source": "file", "date": 1700000000000, "size": 9, "me": 0, "komi": 6.5, "handicap": 0,
            "black": {"name": "B", "rank": ""}, "white": {"name": "W", "rank": ""}, "review": {"moments": 0}, "result": "W+R"}
    page, errors = launch(browser, network=False, strict=True, mobile=mobile, commands={"library_list": {"ok": [game]},
        "library_write": {"ok": None}, "library_read": {"ok": RECORD.replace("Chinese", "Japanese")},
        "library_sidecar_read": {"ok": {"leads": [None, None, None, 5]}}})
    if mobile:
        page.locator(".doors button").nth(1).tap()
    else:
        page.keyboard.press("d")
    page.locator(".deck-row").filter(has=page.get_by_text("Counting", exact=True)).click()
    expect(page.locator(".ct")).to_be_visible()
    page.get_by_role("radio", name="Black", exact=True).click()
    personal = board(page)
    page.locator(".count-open").click()
    expect(page.locator(".count-example h2")).to_have_text("Neutral points")
    page.get_by_role("button", name="Draw", exact=True).click()
    page.get_by_role("button", name="Back to my positions", exact=True).click()
    expect(page.get_by_role("radio", name="Black", exact=True)).to_be_checked()
    assert board(page) == personal
    assert page.evaluate("localStorage.getItem('masame.counting')") is None
    page.get_by_role("button", name="Answer", exact=True).click()
    page.wait_for_function("JSON.parse(localStorage.getItem('masame.counting'))?.errs.length === 1")
    assert page.evaluate("JSON.parse(localStorage.getItem('masame.counting')).errs[0].err") == 0
    assert page.evaluate("window.__badukMock.calls.filter(c => c.cmd === 'library_write').length") == 1
    finish(page, errors)


def follow_group(browser):
    page, errors = launch(browser, lang="fr", network=False, strict=True, touch=True)
    original = board(page)
    page.locator(".workspaces button").nth(2).click()
    point(page, 3, 4)
    point(page, 4, 3)
    page.locator(".compare-together").click()
    dialog = page.locator("dialog.parallel")
    area = dialog.locator(".parallel-boards")
    figures = dialog.locator("figure")
    first = figures.first.locator(".chain-reading")
    other = figures.last.locator(".chain-reading")
    start = dialog.get_by_role("radio", name="Départ")
    played = dialog.get_by_role("radio", name="Coup proposé")
    suggest = dialog.get_by_role("button", name="Suivre D4")
    expect(suggest).to_be_visible()
    canvas = dialog.locator("canvas")
    for width, height in [(900, 640), (820, 606), (2048, 1152)]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => [...document.querySelectorAll('dialog canvas')].every(c =>
          c.clientWidth===Math.floor(Math.min(c.parentElement.clientWidth,c.parentElement.clientHeight)))""")
        widths = canvas.evaluate_all("els=>els.map(e=>e.clientWidth)")
        assert widths[0] == widths[1] and widths[0] > 250
        suggest.click()
        page.mouse.move(5, 5)
        expect(area).to_have_attribute("data-following", "")
        expect(first).to_have_text("Groupe capturé")
        expect(other).to_contain_text("1 liberté")
        expect(other).to_contain_text("Atari")
        start.click()
        expect(first).to_contain_text("1 pierre")
        expect(other).to_contain_text("1 liberté")
        played.click()
        expect(first).to_have_text("Groupe capturé")
        fits(page, "dialog.parallel, .parallel-layout, .parallel-boards, dialog header, dialog footer, dialog figure, dialog figure .chain-reading")
        assert canvas.evaluate_all("els=>els.map(e=>e.clientWidth)") == widths
        dialog.get_by_role("button", name="Quitter le suivi").click()
        expect(area).to_be_focused()

    def at(target, x, y):
        return target.evaluate("""async (c,[x,y]) => {
          const {geom} = await import('/src/board/BoardView.ts')
          const g = geom(c.clientWidth,9,true,devicePixelRatio)
          return {x:g.P[x], y:g.P[y]}
        }""", [x, y])

    # Either side is selectable, even the one from which D4 has disappeared.
    canvas.first.tap(position=at(canvas.first, 3, 5))
    expect(first).to_have_text("Groupe capturé")
    canvas.last.hover(position=at(canvas.last, 3, 4))
    expect(first).to_have_text("Groupe capturé")
    canvas.last.click(position=at(canvas.last, 3, 5))
    expect(suggest).to_be_visible()
    canvas.first.click(position=at(canvas.first, 3, 4))
    expect(first).to_contain_text("4 libertés")
    expect(other).to_have_text("Intersection vide")
    expect(dialog.locator("output")).to_contain_text("Au départ · vide")
    page.keyboard.press("Escape")
    expect(area).to_be_focused()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Space")
    expect(first).to_have_text("Groupe capturé")
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    expect(page.locator(".compare-together")).to_be_focused()
    page.locator(".workspaces button").first.click()
    assert board(page) == original
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze' || c.cmd==='library_write')")
    finish(page, errors)

    # A connection joins the G4 stone to four more stones via G5. No engine is involved.
    page, errors = launch(browser, record="(;SZ[9]AW[gf][he][hd][hc][hb]AB[gd][gg]PL[W])", network=False, strict=True)
    page.locator(".workspaces button").nth(2).click()
    point(page, 5, 4)
    point(page, 6, 4)
    page.locator(".compare-together").click()
    dialog = page.locator("dialog.parallel")
    dialog.get_by_role("button", name="Follow G4").click()
    sides = dialog.locator("figure .chain-reading")
    expect(sides.first).to_contain_text("White · 1 stone")
    expect(sides.last).to_contain_text("White · 6 stones")
    expect(dialog.locator("output")).to_contain_text("At the start · White · 3 liberties")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def offline_play(browser):
    """Walk out of Play, finish one transfer in the background and resume the other."""
    presets = [dict(name=name, key=key, bytes=n, createdAt="2026-07-01T00:00:00Z", section="recommended")
               for key, name, n in [("human", "opponent", 99066230), ("balanced", "analysis", 94281753), ("light", "tiny", 38245507)]]
    empty = dict(human="opponent", active=None, installed=[], downloading=[])
    commands = {"networks_presets": {"ok": presets}, "networks_state": {"ok": empty}, "network_download": {"ok": None},
                "networks_catalog": {"ok": {"entries": presets, "error": {"code": "catalog_offline"}}}, "network_cancel": {"ok": None},
                "network_verify": [{"ok": None}, {"err": {"code": "hash_mismatch"}}], "plugin:dialog|message": [{"ok": "Cancel"}, {"ok": "Delete"}], "network_delete": {"ok": None}}
    page, errors = launch(browser, record=None, network=False, commands=commands, strict=True)
    calls = lambda cmd: page.evaluate("cmd=>window.__badukMock.calls.filter(c=>c.cmd===cmd).map(c=>c.args.name)", cmd)
    choices = page.locator(".card .play-setup")
    expect(choices.locator("button")).to_have_count(3)
    assert page.locator(".body").evaluate("n=>n.scrollHeight <= n.clientHeight + 1")
    choices.locator("button").nth(1).click()
    sheet = page.locator(".sheet")
    expect(sheet.get_by_role("radio", name="Two players")).to_be_checked()
    page.keyboard.press("Escape")
    expect(choices.locator("button").nth(1)).to_be_focused()
    assert not calls("network_download")
    choices.locator("[data-setup]").click()
    expect(sheet.get_by_role("button", name="Download · 193 MB")).to_be_visible()
    page.keyboard.press("Escape")
    expect(choices.locator("[data-setup]")).to_be_focused()
    page.locator(".doors button").first.click()
    size = sheet.get_by_role("radio", name="13×13")
    clock = sheet.get_by_role("radiogroup", name="Clock").get_by_role("radio").nth(2)
    size.click()
    clock.click()
    sheet.locator("[data-setup]").click()
    page.keyboard.press("Escape")
    expect(sheet.locator("[data-setup]")).to_be_focused()
    expect(size).to_be_checked()
    expect(clock).to_be_checked()
    page.keyboard.press("Enter")
    setup = page.locator(".offline-play")
    primary = setup.locator(":scope > .btn")
    expect(primary).to_have_text("Download · 193 MB")
    fits(page, ".sheet, .model-part, .offline-play, .model-intro")
    assert not calls("networks_catalog") and not calls("network_download")
    page.evaluate("""() => {
      const invoke = window.__TAURI_INTERNALS__.invoke
      window.__TAURI_INTERNALS__.invoke = (cmd,args) => cmd==='networks_state' && window.files ? Promise.resolve(window.files) : invoke(cmd,args)
    }""")

    def state(**changes):
        page.evaluate("s=>{window.files=s}", {**empty, **changes})

    def emit(index, status, n=0, error=None):
        page.evaluate("p=>window.__badukMock.emit('network-progress',p)", dict(
            name=presets[index]["name"], total=presets[index]["bytes"], state=status, received=n, error=error))

    primary.click()
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='network_download').length===2")
    emit(0, "downloading", 42_000_000)
    emit(1, "downloading", 75_000_000)
    expect(setup.get_by_role("progressbar", name="Opponent")).to_have_attribute("aria-valuenow", "42")
    expect(setup.get_by_role("progressbar", name="Analysis")).to_have_attribute("aria-valuenow", "79")
    expect(primary).to_be_disabled()
    setup.get_by_role("button", name="Cancel · Human").click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='network_cancel')")
    assert calls("network_cancel") == ["opponent"]
    partial = dict(name="opponent", bytes=42_000_000, complete=False, partial=True)
    state(installed=[partial], downloading=["analysis"])
    emit(0, "cancelled")
    emit(1, "verifying", 94281753)
    expect(setup.get_by_role("button", name="Cancel · Balanced")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(sheet.locator(".setup-next")).to_contain_text("Verifying")
    done = dict(name="analysis", bytes=94281753, complete=True)
    state(installed=[partial, done], active="analysis", activeKey="balanced")
    emit(1, "done", 94281753)
    sheet.locator("[data-setup]").click()
    expect(primary).to_have_text("Resume · ≈ 57 MB")
    primary.click()
    emit(0, "error", error={"code": "download_interrupted"})
    expect(setup.get_by_role("alert")).to_contain_text("Download interrupted")
    primary.click()
    emit(0, "downloading", 54_000_000)
    expect(setup.get_by_role("alert")).to_have_count(0)
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='network_download').length===4")
    assert calls("network_download") == ["analysis", "opponent", "opponent", "opponent"]
    state(installed=[done, dict(name="opponent", bytes=99066230, complete=True)], active="analysis", activeKey="balanced")
    emit(0, "done", 99066230)
    expect(primary).to_have_text("Set up game · 13×13")
    assert not calls("engine_analyze") and not calls("networks_catalog")
    page.locator(".model-options summary").click()
    expect(page.locator(".model-options .net")).to_have_count(3)
    assert not calls("networks_catalog")
    page.get_by_role("button", name="Check the online catalogue").click()
    expect(sheet.get_by_role("alert")).to_be_visible()
    assert len(calls("networks_catalog")) == 1
    row = page.locator(".model-options .net").nth(1)
    row.get_by_role("button", name="Verify").click()
    expect(row).to_contain_text("Integrity verified")
    row.get_by_role("button", name="Delete").click()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='plugin:dialog|message')")
    assert not calls("network_delete")
    row.get_by_role("button", name="Verify").click()
    expect(primary).to_have_text("Repair · 94 MB")
    expect(row).to_contain_text("does not match")
    primary.click()
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='network_download').length===5")
    assert calls("network_download")[-1] == "analysis"
    emit(1, "done", 94281753)
    expect(primary).to_have_text("Set up game · 13×13")
    primary.click()
    expect(size).to_be_checked()
    expect(size).to_be_focused()
    expect(clock).to_be_checked()
    expect(sheet.get_by_role("button", name="Start", exact=True)).to_be_enabled()
    assert not calls("engine_analyze")
    finish(page, errors)

    # The position is still the one created in the editor. No automatic activation of the balanced preset.
    custom = "kata1-" + "custom-model" * 6
    state_before = dict(empty, active=custom, installed=[dict(name=custom, complete=True, bytes=1)])
    page, errors = launch(browser, record=None, network=False, commands={**commands, "networks_state": {"ok": state_before}})
    page.locator(".doors button").first.click()
    page.get_by_role("button", name="From a position…").click()
    page.locator(".ed").get_by_role("radio", name="9×9").click()
    point(page, 2, 4)
    page.get_by_role("button", name="Play the AI from here").click()
    page.locator(".sheet [data-setup]").click()
    expect(page.locator(".offline-play")).to_contain_text(custom)
    expect(page.locator(".offline-play > .btn")).to_have_text("Download · 99 MB")
    fits(page, ".sheet, .model-part, .offline-play")
    page.keyboard.press("Escape")
    expect(page.get_by_text("The game starts from your position.")).to_be_visible()
    expect(page.locator(".sheet").get_by_role("radio", name="9×9")).to_be_disabled()
    page.locator(".sheet").get_by_role("radio", name="Two players").click()
    page.locator(".sheet").get_by_role("button", name="Start", exact=True).click()
    page.wait_for_function("!document.querySelector('.ed, .sheet') && window.__badukState.signMap.length===9")
    assert board(page)[4][2] == 1 and not calls("network_download") and not calls("networks_catalog")
    finish(page, errors)


def first_steps(browser):
    page, errors = launch(browser, record=None, network=False, lang="fr")
    start = page.locator(".first-route")
    start.click()
    lesson = page.locator(".first-steps")
    menu = lesson.locator("summary")
    latest = lambda: page.evaluate("Number(localStorage.getItem('masame.firstSteps'))")
    advance = lambda: lesson.get_by_role("button", name="Continuer", exact=True).click()
    menu.click()
    expect(lesson.locator(".lesson-index button:enabled")).to_have_count(0)
    menu.click()
    point(page, 3, 5)
    expect(lesson.locator(".lesson-group li")).to_have_count(4)
    advance()
    point(page, 2, 4)
    expect(lesson.locator(".lesson-feedback")).to_contain_text("diagonale")
    point(page, 3, 6)
    point(page, 3, 6)
    expect(lesson.locator(".lesson-feedback")).to_contain_text("déjà trouvé")
    page.get_by_role("button", name="Voir un indice").click()
    expect(lesson.locator(".lesson-group li")).to_have_count(2)
    assert latest() == 1
    point(page, 3, 4)
    advance()
    expect(lesson).to_contain_text("Capturer")
    assert page.evaluate("window.__badukState.marks.length") == 0
    point(page, 3, 4)
    expect(lesson).to_contain_text("un prisonnier")
    before = page.get_by_role("radio", name="Avant le coup")
    before.click()
    expect(lesson.locator(".lesson-group")).to_contain_text("1 liberté")
    assert page.evaluate("window.__badukState.signMap[5][3]") == -1
    before.press("ArrowRight")
    expect(lesson).to_contain_text("un prisonnier")
    assert page.evaluate("window.__badukState.signMap[5][3]") == 0
    assert latest() == 3
    for w, h in [(900, 640), (1700, 1050)]:
        page.set_viewport_size({"width": w, "height": h})
        fits(page, ".first-steps, .lesson-index, .lesson-path, .lesson-text, .first-steps .seg")
    menu.click()
    expect(lesson.locator(".lesson-index button:enabled")).to_have_count(3)
    lesson.locator(".lesson-index button").first.click()
    expect(lesson).to_contain_text("1 / 6")
    expect(menu).to_be_focused()
    page.keyboard.press("Escape")
    expect(start).to_contain_text("Reprendre · Sortir de l’atari")
    page.reload()
    start.click()
    expect(lesson.locator("h2")).to_have_text("Sortir de l’atari")
    assert latest() == 3
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def player_cards(browser):
    # On a narrow sidebar long imported names must give way to both capture counters.
    record = RECORD.replace("RU[Chinese]", "RU[Chinese]PB[" + "L" * 55 + "]PW[" + "星" * 80 + "]")
    page, errors = launch(browser, record=record, lang="fr")
    for width, height in [(900, 640), (1200, 800), (1920, 1080)]:
        page.set_viewport_size({"width": width, "height": height})
        players = page.locator(".paired .pc")
        expect(players).to_have_count(2)
        # The Linux runner has no Japanese system font. Decorative marks must not become missing-glyph boxes.
        expect(page.locator(".brand .seal svg")).to_be_visible()
        expect(players.locator("svg.wm")).to_have_count(2)
        fits(page, ".paired .pc, .paired .lbl, .paired .state")
        assert players.evaluate_all("""cards => cards.every(card => {
          const name = card.querySelector('.nm'), cap = card.querySelector('.cap').getBoundingClientRect()
          return name.clientWidth > 0 && name.scrollWidth > name.clientWidth &&
            getComputedStyle(name).textOverflow === 'ellipsis' &&
            name.getBoundingClientRect().right < cap.left && cap.right <= card.getBoundingClientRect().right
        })""")
    finish(page, errors)


def save_before_restore(browser):
    commands = {
        "profile_status": {"ok": {"previous": False, "daily": True}},
        "profile_pending": {"ok": None}, "profile_daily": {"ok": None},
        "library_checkpoint": {"ok": None}, "library_current_write": {"ok": None}, "library_write": {"ok": None},
        "plugin:dialog|save": [{"ok": None}, {"ok": "game.sgf"}],
        "plugin:fs|write_text_file": [{"err": {"code": "library_io"}}, {"ok": None}],
    }
    page, errors = launch(browser, record=None, lang="fr", commands=commands, strict=True)
    page.keyboard.press("p")
    expect(page.locator(".card .tl input[type=range]")).to_have_value("1")
    page.locator(".find-trigger").click()
    search = page.locator(".quick-find input")
    search.fill("restaurer")
    search.press("Enter")
    box = page.locator(".profile-panel")
    save = box.locator(".profile-save")
    restore = box.locator(".profile-actions button").nth(1)
    expect(box).to_contain_text("derniers coups")
    expect(restore).to_be_disabled()
    save.click()  # cancelled native save
    expect(save).to_be_focused()
    expect(restore).to_be_disabled()
    save.click()  # disk error
    expect(box.locator(".say")).to_contain_text("Échec")
    expect(restore).to_be_disabled()
    save.click()
    expect(box.locator(".say")).to_contain_text("Partie enregistrée")
    expect(restore).to_be_focused()
    expect(save).to_have_count(0)
    writes = page.evaluate("""window.__badukMock.calls.filter(c=>c.cmd==='plugin:fs|write_text_file')
                           .map(c=>new TextDecoder().decode(c.args))""")
    assert len(writes) == 2 and writes[0] == writes[1] and "B[]" in writes[1]
    assert not page.evaluate("window.__badukMock.calls.some(c=>['profile_preview','profile_apply'].includes(c.cmd))")
    expect(page.locator(".card .tl input[type=range]")).to_have_value("1")
    finish(page, errors)


def profile_comparison(browser):
    payload = {"created": 1767891000000, "digest": "qa-archive", "games": [RECORD, BRANCHES], "reviews": 1,
               "current": {"games": 2, "reviews": 0, "missing": 1}, "stores": {"masame.journal": "[]"}}
    commands = {
        "profile_status": {"ok": {"previous": True, "daily": True}},
        "profile_pending": {"ok": None}, "profile_daily": {"ok": None}, "profile_cancel": {"ok": None},
        "profile_preview": [{"ok": payload}, {"ok": payload}, {"ok": dict(payload, games=["(;SZ[90])"])},
                            {"ok": None}, {"ok": payload}],
        "profile_apply": {"err": {"code": "library_io"}, "delay": 200},
    }
    page, errors = launch(browser, lang="fr", record=None, commands=commands, strict=True)
    original = board(page)
    page.locator(".find-trigger").click()
    search = page.locator(".quick-find input")
    search.fill("restaurer")
    search.press("Enter")
    box = page.locator(".profile-panel")
    modal = page.locator("dialog.profile-modal")
    expect(box.locator("summary")).to_be_focused()
    items = box.locator(".profile-actions button")
    expect(items).to_have_count(4)
    calls = lambda name: page.evaluate("name=>window.__badukMock.calls.filter(c=>c.cmd===name).map(c=>c.args)", name)
    assert not calls("profile_preview")
    items.nth(1).click()
    expect(modal.locator("table")).to_be_visible()
    expect(modal.locator(".profile-missing")).to_contain_text("Une partie locale")
    expect(modal.locator("tbody tr").first.locator("td")).to_have_text(["2", "2"])
    expect(modal.locator("tbody tr").nth(1).locator("td")).to_have_text(["0", "1"])
    expect(modal.locator("tbody tr").last.locator("td")).to_have_text(["Non", "Non"])
    for w, h in [(780, 530), (1024, 720), (1440, 900)]:
        page.set_viewport_size({"width": w, "height": h})
        fits(page, ".profile-modal, .profile-modal table, .profile-confirm, .profile-confirm button")
        assert modal.evaluate("d=>d.getBoundingClientRect().bottom<=innerHeight")
    cancel = modal.locator(".profile-confirm button").first
    expect(cancel).to_be_focused()
    page.keyboard.press("Enter")
    expect(items.nth(1)).to_be_focused()
    assert len(calls("profile_cancel")) == 1 and not calls("profile_apply")
    items.nth(2).click()
    expect(modal.locator(".profile-date")).to_contain_text("Copie du jour")
    page.keyboard.press("Tab")
    expect(modal.locator(".profile-confirm button").last).to_be_focused()
    page.keyboard.press("Shift+Tab")
    expect(cancel).to_be_focused()
    page.keyboard.press("Escape")
    expect(items.nth(2)).to_be_focused()
    assert len(calls("profile_cancel")) == 2 and not calls("profile_apply")
    items.nth(1).click()
    expect(box.locator(".say")).to_be_visible()
    assert len(calls("profile_cancel")) == 3 and not calls("profile_apply")
    items.nth(1).click()
    expect(items.nth(1)).to_be_focused()
    expect(box.locator(".say")).to_have_count(0)
    items.nth(3).click()
    expect(modal.locator(".profile-date")).to_contain_text("Profil précédent")
    modal.locator(".profile-confirm button").last.click()
    expect(box.locator(".say")).to_be_visible()
    expect(items.nth(3)).to_be_focused()
    assert [c["source"] for c in calls("profile_preview")] == ["file", "daily", "file", "file", "previous"]
    assert [c["digest"] for c in calls("profile_apply")] == ["qa-archive"]
    assert board(page) == original
    finish(page, errors)

    # Phones retain their native dialog. A cancelled restore has no effect and
    # no desktop summary is inserted, even with the UI language set to French.
    mobile = {"created": 1767891000000, "digest": "mobile", "games": [RECORD], "reviews": 0, "stores": {}}
    page, errors = launch(browser, record=None, mobile=True, lang="fr", commands={
        **commands, "profile_preview": {"ok": mobile}, "plugin:dialog|message": {"ok": "Annuler"},
    })
    page.set_viewport_size({"width": 375, "height": 738})
    page.locator(".doors button").last.tap()
    page.locator(".profile-panel summary").tap()
    page.locator(".profile-actions button").nth(1).tap()
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='profile_cancel')")
    assert "1 partie · 0 analyse." in calls("plugin:dialog|message")[0]["message"]
    assert not calls("profile_apply")
    expect(page.locator(".profile-modal table")).to_have_count(0)
    fits(page, ".profile-panel, .profile-actions")
    finish(page, errors)


def quick_find(browser):
    game = "(;SZ[9];B[ih];C[comment];W[];AE[ih]PL[B];B[cb];W[ih];B[];W[])"
    page, errors = launch(browser, record=game, lang="fr", platform="MacIntel", network=False, strict=True)
    start = board(page)
    trigger = page.locator(".find-trigger")
    expect(trigger).to_have_attribute("aria-keyshortcuts", "Meta+K")
    trigger.click()
    modal = page.get_by_role("dialog", name="Aller à…")
    field = modal.get_by_role("combobox")
    options = modal.get_by_role("option")
    expect(field).to_be_focused()
    expect(modal).to_contain_text("0 à 6")
    fits(page, ".quick-find, .quick-box, .quick-field, .quick-find [role=option], .desk-brand")
    first = field.get_attribute("aria-activedescendant")
    field.press("ArrowUp")
    expect(options.last).to_have_attribute("aria-selected", "true")
    expect(options.last).to_be_in_viewport()
    field.press("ArrowDown")
    expect(field).to_have_attribute("aria-activedescendant", first)
    expect(options.first).to_be_in_viewport()
    field.press_sequentially("atari")
    expect(modal).to_be_visible()
    field.fill("108")
    expect(options).to_have_count(0)
    field.press("Enter")
    expect(modal).to_be_visible()
    field.fill("j2")
    expect(options).to_have_count(2)
    expect(options.first).to_contain_text("Coup 1")
    expect(options.last).to_contain_text("Coup 4")
    expect(modal.locator('.lib-diagram [data-point="J2"]')).to_have_attribute("data-color", "1")
    assert board(page) == start
    field.press("ArrowDown")
    expect(modal.locator('.lib-diagram [data-point="J2"]')).to_have_attribute("data-color", "-1")
    assert board(page) == start
    field.fill("notes")
    expect(modal.locator("figcaption")).to_have_text("comment")
    field.fill("passes")
    expect(options).to_have_count(3)
    field.fill("prises")
    expect(options).to_have_count(0)
    field.fill("J2")
    field.press("ArrowDown")
    field.press("Enter")
    expect(modal).to_have_count(0)
    expect(trigger).to_be_focused()
    expect(page.locator(".tl input[type=range]")).to_have_value("6")
    page.keyboard.press("Meta+k")
    field.fill("#3")
    options.first.click()
    expect(page.locator(".tl input[type=range]")).to_have_value("5")
    assert board(page)[7][8] == 0
    page.keyboard.press("Meta+k")
    field.fill("mise a jour")
    expect(options).to_have_count(1)
    field.press("Enter")
    expect(page.locator(".update-panel")).to_be_focused()
    assert not page.evaluate("window.__badukMock.calls.some(c=>['update_check','update_install','engine_analyze'].includes(c.cmd))")
    page.keyboard.press("Meta+k")
    expect(modal).to_have_count(0)
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    trigger.click()
    field.fill("contemplation")
    expect(options.first).to_contain_text("Caméra libre")
    field.press("Escape")
    expect(trigger).to_be_focused()
    expect(page.locator(".camera-line .seg button").first).to_have_attribute("aria-checked", "true")
    finish(page, errors)

    page, errors = launch(browser, lang="en", platform="Win32", strict=True)
    trigger = page.locator(".find-trigger")
    expect(trigger).to_have_attribute("aria-keyshortcuts", "Control+K")
    page.keyboard.press("Control+k")
    field = page.locator(".quick-find input")
    field.fill("study the position")
    field.press("Enter")
    expect(page.locator(".folio")).to_be_visible()
    page.keyboard.press("Control+k")
    field.fill("C4")
    expect(page.locator(".quick-find [role=option]")).to_have_count(1)
    field.press("Enter")
    expect(page.locator(".folio .tl input[type=range]")).to_have_value("1")
    note = page.locator(".folio textarea")
    note.fill("My note")
    note.press("Control+k")
    expect(page.locator(".quick-find")).to_have_count(0)
    expect(note).to_have_value("My note")
    trigger.click()
    page.mouse.click(8, 8)
    expect(page.locator(".quick-find")).to_have_count(0)
    expect(trigger).to_be_focused()
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


def new_and_mobile(browser):
    page, errors = launch(browser, record=None, network=False)
    page.locator(".first-route").click()
    expect(page.locator(".folio")).to_contain_text("1 / 6")
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)
    page, errors = launch(browser, record=RECORD[:-1]+";B[da];W[fh];B[bd];W[cg];B[fa];W[ee])", lang="fr", mobile=True)
    expect(page.locator(".camera-tools, .workspaces, .jump, .find-trigger")).to_have_count(0)
    for width in [390, 320]:
        page.set_viewport_size({"width": width, "height": 760})
        expect(page.locator(".mobile-replay")).to_be_visible()
        expect(page.locator(".mobile-replay [data-act=review]")).to_have_count(0)
        fits(page, ".mobile-replay, .card, .acts")
    page.locator(".doors button").last.tap()
    expect(page.locator(".studio-entry")).to_be_visible()
    expect(page.locator(".sheet header .seg, .panel-position, [data-panel-left]")).to_have_count(0)
    finish(page, errors)


def review_course(browser, mode="2d"):
    # A local line, with a comment node before move 12 and a setup after move 40.
    coords = ("ee cf dg cd gd dc cg gf fg he gg hd gc hg hh hc gb ih be bd eb db gh hb ha fe ed ge "
              "if ec fd bf bg ag df de ah af fb bh").split()
    source = "(;SZ[9]KM[7.5]RU[Chinese]" + "".join(
        (";C[Observation]" if i == 11 else "") + f";{'BW'[i % 2]}[{p}]" for i, p in enumerate(coords)) + ";AB[aa])"
    # A large move in either direction; the deep readings intentionally differ.
    leads = [-1] + [-1.5] * 11 + [5] * 23 + [-3] * 6
    replies = [{"ok": {"rootInfo": {"winrate": .5, "scoreLead": x, "visits": 100},
                       "moveInfos": [{"move": "J1", "order": 0, "pv": ["J1", "C1"]}]}}
               for x in leads + [4.75, -2.75, -2, 5]]
    data = {"library_read": {"ok": source}, "library_write": {"ok": None}, "library_sidecar_write": {"ok": None}}
    page, errors = launch(browser, record=source, mode=mode, lang="fr", strict=True, commands={
        **data, "library_sidecar_read": {"ok": None}, "engine_analyze": replies})
    if mode == "3d":
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)
    original = board(page)
    page.get_by_role("button", name="Revoir la partie", exact=True).last.click()
    course = page.locator(".review-course")
    track = course.get_by_role("slider", name="Avance estimée au fil des coups")
    peaks = course.locator(".course-peaks button")
    lessons = course.locator(".course-lessons button")
    expect(track).to_have_count(1, timeout=18000)
    expect(course.locator(".lead-numbers")).to_have_text("Sans estimation")
    expect(peaks).to_have_count(3)
    expect(lessons).to_have_count(2)
    expect(lessons.first).to_contain_text("Blanc en H6")
    expect(lessons.first).to_contain_text("−7 points")
    expect(lessons.last).to_contain_text("−7,5 points")
    page.wait_for_function("window.__badukMock.calls.some(c=>c.cmd==='library_sidecar_write' && c.args.name==='review')")
    cached = page.evaluate("window.__badukMock.calls.find(c=>c.cmd==='library_sidecar_write' && c.args.name==='review').args.json")
    requests = "window.__badukMock.calls.filter(c=>c.cmd==='engine_analyze').length"
    assert page.evaluate(requests) == len(replies)
    # Hit both notches in viewport pixels. At 150% older WebKit returned
    # their unzoomed DOMRects, so every click used to select the last one.
    band = course.locator(".band")
    band.scroll_into_view_if_needed()
    for cursor in (13, 36):
        box = band.bounding_box()
        page.mouse.click(box["x"] + cursor / 42 * box["width"], box["y"] + box["height"] / 2)
        expect(track).to_have_value(str(cursor))
    peaks.nth(1).click()
    expect(track).to_have_value("13")  # the display counts moves, the range visits the extra note
    expect(track).to_have_attribute("aria-valuetext", "Coup 12 · Blanc en H6 · Avant Blanc +1,5 · Après Noir +5")
    assert board(page)[3][7] == -1
    # A comment node counts on the slider but never receives a stone number.
    numbers = course.locator(".mv-num-toggle")
    for label, visible in [("#10", list(range(3, 13))), ("#Tous", list(range(1, 13))), ("#", [])]:
        numbers.click()
        expect(numbers).to_have_text(label)
        expect(numbers).not_to_be_focused()
        page.wait_for_function("""expected => JSON.stringify(
            window.__badukState.diagram?.numbers?.map(m => m.n) ?? []) === JSON.stringify(expected)""", arg=visible)
    page.keyboard.press("ArrowLeft")
    expect(track).to_have_value("12")
    page.keyboard.press("ArrowRight")
    expect(track).to_have_value("13")
    line = page.get_by_role("button", name="La ligne de KataGo", exact=True)
    line.click()
    expect(page.get_by_role("button", name="Masquer la ligne", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    expect(line).to_be_visible()
    expect(track).to_have_value("13")
    track.press("ArrowLeft")
    expect(track).to_have_value("12")
    expect(course.locator(".cmt")).to_have_text("Observation")
    assert board(page)[3][7] == 0
    track.press("Home")
    expect(track).to_have_value("0")
    assert not any(any(row) for row in board(page))
    b = track.bounding_box()
    page.mouse.move(b["x"]+b["width"]*.23, b["y"]+b["height"]*.5)
    page.mouse.down()
    page.mouse.move(b["x"]+b["width"]*.72, b["y"]+b["height"]*.5, steps=4)
    page.mouse.up()
    assert 29 <= int(track.input_value()) <= 32, track.input_value()
    peaks.last.click()
    expect(track).to_have_value("36")
    expect(course.locator(".lead-numbers")).to_have_text("Noir +5→Blanc +3")
    # A phase jump must bring the graph back into view, even in the smallest window.
    fits(page, ".review-course, .lead-title, .tl, .course-peaks, .course-lessons, .course-lessons button")
    assert track.evaluate("""el => {
        const a=el.getBoundingClientRect(), b=el.closest('.body').getBoundingClientRect()
        return a.top >= b.top-1 && a.bottom <= b.bottom+1
    }""")
    course.locator(".course-breakdown summary").click()
    expect(course.locator(".rv-row")).to_have_count(10)
    course.locator(".rv-row:enabled").first.click()
    course.locator(".course-key summary").click()
    expect(course.locator(".course-key p").last).to_be_visible()
    assert page.evaluate(requests) == len(replies)
    track.press("End")
    assert board(page) == original
    lessons.first.click()
    expect(page.locator(".review-course")).to_have_count(0)
    expect(page.locator(".rv .state")).to_contain_text("coup 12")
    page.get_by_role("radio", name="Coup 35", exact=True).click()
    expect(page.locator(".rv .state")).to_contain_text("coup 35")
    lesson = board(page)
    page.locator(".lesson-compare").click()
    expect(page.locator(".review-pair")).to_be_focused()
    expect(page.locator(".review-pair")).to_contain_text("J1")
    page.get_by_role("button", name="Retour à la leçon").click()
    expect(page.locator(".lesson-compare")).to_be_focused()
    expect(page.locator(".rv .state")).to_contain_text("coup 35")
    assert board(page) == lesson and page.evaluate(requests) == len(replies)
    page.keyboard.press("Escape")
    expect(track).to_have_value("42")
    assert board(page) == original
    page.keyboard.press("Escape")
    expect(course).to_have_count(0)
    finish(page, errors)
    if mode != "2d":
        return
    for mobile in (False, True):
        page, errors = launch(browser, record=source, strict=True, mobile=mobile, commands={
            **data, "library_sidecar_read": {"ok": cached}, "engine_analyze": replies[-4:]})
        page.get_by_role("button", name="Review the game", exact=True).last.click()
        if mobile:
            track = page.get_by_role("slider", name="Estimated lead by move")
            expect(track).to_have_count(1)
            page.locator(".phase-nav button").nth(1).tap()
            expect(track).to_have_value("13")
            page.locator(".course-breakdown summary").tap()
            expect(page.locator(".rv-report")).to_be_visible()
        else:
            expect(page.get_by_role("slider", name="Estimated lead by move")).to_have_count(1)
            expect(page.locator(".course-lessons button")).to_have_count(2)
            page.locator(".course-peaks button").last.click()
            expect(page.locator(".lead-numbers")).to_contain_text("White +3")
            after, raw = board(page), seed_draft(page)
            page.get_by_role("button", name="Compare alternatives before move 35").click()
            pair = page.locator(".review-pair")
            expect(pair).to_be_focused()
            expect(page.locator(".folio h2")).to_contain_text("Before move 35")
            expect(pair).to_contain_text("D4")
            expect(pair).to_contain_text("J1")
            expect(page.locator(".study-turn")).to_contain_text("Black to play")
            assert after[5][3] == 1 and board(page)[5][3] == 0
            page.locator(".folio .tl input[type=range]").press("ArrowLeft")
            expect(pair).to_have_count(0)
            page.locator(".to-start").click()
            expect(pair).to_have_count(1)
            assert page.evaluate(requests) == 0
            pair.click()
            expect(page.locator(".verdict")).to_be_visible()
            expect(page.locator(".candidate").first).to_contain_text("D4")
            expect(page.locator(".candidate").last).to_contain_text("J1")
            page.keyboard.press("Escape")
            expect(page.locator(".course-compare")).to_be_focused()
            expect(page.locator(".course-peaks button").last).to_have_attribute("aria-current", "true")
            assert board(page) == after
            assert page.evaluate("localStorage.getItem('masame.studyDraft')") == raw
        assert page.evaluate(requests) == (0 if mobile else 4)
        finish(page, errors)


def review_course_3d(browser):
    review_course(browser, "3d")


def sky(browser):
    page, errors = launch(browser, mode="3d", lang="fr", network=False, strict=True)
    stage = page.locator(".atelier")
    sun = page.get_by_role("slider", name="Heure dans l’atelier")
    source = board(page)

    def ready():
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)

    def radio(label):
        stage.get_by_role("radio", name=label, exact=True).click(timeout=20000)

    def storage():
        return page.evaluate("JSON.parse(localStorage.getItem('baduk.settings'))")

    def drag(fraction):
        sun.scroll_into_view_if_needed()
        b = sun.bounding_box()
        y = b["y"] + b["height"] / 2
        page.mouse.move(b["x"] + b["width"] * .28, y)
        page.mouse.down()
        page.mouse.move(b["x"] + b["width"] * fraction, y, steps=3)

    ready()
    page.locator(".doors button").last.click()
    page.get_by_role("radio", name="150%", exact=True).click()
    page.keyboard.press("Escape")
    page.locator(".open-atelier").click()
    assert abs(page.locator(".studio-back .sheet").bounding_box()["width"] - 645) <= 1
    radio("Ambiance")
    page.wait_for_function("!!window.__badukView.autoTimer")
    fits(page, ".sun-dial, .sky-control, .sun-dial .seg, .sky-season")
    before = storage()
    # Live feedback while dragging, no writes and no change to game or camera.
    drag(.56)
    page.wait_for_function("() => { const v = window.__badukView; return v.options.time === 'manual' && !v.autoTimer && v.options.sunMinute > 735 }")
    assert storage() == before
    page.keyboard.press("Escape")
    page.mouse.up()
    page.wait_for_function("window.__badukView.options.time === 'auto' && !!window.__badukView.autoTimer")
    assert storage() == before
    page.locator(".open-atelier").click()
    radio("Ambiance")
    drag(.68)
    page.mouse.up()
    expect(stage.get_by_role("radio", name="Heure", exact=True)).to_have_attribute("aria-checked", "true")
    assert 955 < storage()["sunMinute"] < 1050
    sun.press("End")
    expect(sun).to_have_attribute("aria-valuetext", "23:59")
    sun.press("Home")
    expect(sun).to_have_attribute("aria-valuetext", "00:00")
    sun.press("ArrowRight")
    expect(sun).to_have_attribute("aria-valuetext", "00:01")
    sun.press("PageUp")
    expect(sun).to_have_attribute("aria-valuetext", "01:01")
    sun.press("PageDown")
    expect(sun).to_have_attribute("aria-valuetext", "00:01")
    k = page.evaluate("window.__badukView.sunlight.K")
    radio("Sud")
    page.wait_for_function("window.__badukView.options.hemisphere === 'south'")
    assert storage()["hemisphere"] == "south"
    radio("Matin")
    assert page.evaluate("window.__badukView.sunlight.K") != k
    radio("Heure")
    expect(sun).to_have_attribute("aria-valuetext", "00:01")
    radio("Mes ateliers")
    page.locator("#preset-name").fill("Lecture au calme")
    page.locator("#preset-name").press("Enter")
    recall = page.locator(".recall-look")
    expect(recall).to_contain_text("00:01 · Sud")
    radio("Ambiance")
    radio("Nord")
    radio("Auto")
    page.wait_for_function("!!window.__badukView.autoTimer")
    radio("Collections")
    radio("Lanterne")
    page.wait_for_function("window.__badukView.decorOn === 'lanterne' && !window.__badukView.autoTimer", timeout=30000)
    radio("Ambiance")
    expect(sun).to_have_count(0)
    expect(stage).to_contain_text("Ce décor a sa propre lumière")
    radio("Mes ateliers")
    recall.click()
    page.wait_for_function("() => { const v = window.__badukView; return v.decorOn === 'atelier' && v.options.time === 'manual' && v.options.sunMinute === 1 && v.options.hemisphere === 'south' && !v.autoTimer }", timeout=30000)
    assert board(page) == source
    page.reload()
    ready()
    assert storage()["light"] == "manual" and storage()["sunMinute"] == 1 and storage()["hemisphere"] == "south"
    page.keyboard.press("l")
    page.wait_for_function("window.__badukView.options.time === 'auto' && !!window.__badukView.autoTimer")
    assert board(page) == source
    finish(page, errors)


def camera(browser):
    page, errors = launch(browser, mode="3d", lang="fr")

    def ready():
        page.wait_for_function("document.querySelector('canvas[data-r=\"3d\"]')?.style.opacity==='1'", timeout=90000)

    def pose():
        return page.evaluate("window.__badukView.cameraPose()")

    def turn(button):
        prev = pose()["yaw"]
        page.mouse.move(430, 320)
        page.mouse.down(button=button)
        page.mouse.move(502, 327, steps=6)
        page.mouse.up(button=button)
        page.wait_for_function("yaw => window.__badukView.cameraPose().yaw !== yaw", arg=prev)

    ready()
    original, home = board(page), pose()
    page.locator(".find-trigger").click()
    field = page.locator(".quick-find input")
    field.fill("contemplation")
    field.press("Enter")
    page.wait_for_function("window.__badukView.options.camera==='contemplation'")
    page.locator(".camera-line .seg button").nth(1).click()
    page.wait_for_function("window.__badukView.options.camera==='study'")
    page.locator(".camera-line .seg button").last.click()
    page.wait_for_function("window.__badukView.options.camera==='contemplation'")
    turn("right")
    angled = pose()
    page.keyboard.press("v")
    page.wait_for_function("window.__badukView.options.camera==='study'")
    page.keyboard.press("v")
    page.wait_for_function("window.__badukView.options.camera==='contemplation'")
    assert pose() == angled
    page.keyboard.press("q")
    page.wait_for_function("window.__badukState.frameOnly && !window.__badukState.interactive")
    turn("left")
    page.keyboard.press("Escape")
    page.locator(".open-atelier").click()
    turn("left")
    page.get_by_role("button", name="Plan large").click()
    assert pose()["zoom"] > home["zoom"]
    page.get_by_role("button", name="Tourner à droite").click()
    page.get_by_role("button", name="Rapprocher").click()
    saved = pose()
    assert saved["yaw"] and saved["zoom"] > home["zoom"]
    page.get_by_role("radio", name="Mes ateliers").click()
    page.locator("#preset-name").fill("Véranda")
    page.locator("#preset-name").press("Enter")
    expect(page.locator(".recall-look")).to_have_count(1)
    page.keyboard.press("Escape")
    page.keyboard.press("r")
    page.wait_for_function("p => JSON.stringify(window.__badukView.cameraPose()) === JSON.stringify(p)", arg=home)
    if browser.browser_type.name == "chromium":
        page.evaluate("window.formerRenderer = new WeakRef(window.__badukView.renderer); void 0")
    page.locator(".camera-line .seg button").first.click()
    # React inserts the canvas before detaching WebGL, fitting the new view and
    # drawing the wood. Wait for a painted 2D board, including under software GL.
    page.wait_for_function("""() => {
      const c = document.querySelector('canvas[data-r="2d"]')
      const v = window.__badukView
      if (!c || v?.canvas !== c || !v.S || v.raf || !v.woodKey) return false
      return c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 255
    }""", timeout=30000)
    assert board(page) == original
    page.locator(".open-atelier").click()
    page.get_by_role("radio", name="Mes ateliers").click()
    page.locator(".recall-look").click()
    ready()
    assert pose() == saved
    assert board(page) == original
    if browser.browser_type.name == "chromium":
        # Three's shared lighting texture used to retain every discarded renderer.
        client = page.context.new_cdp_session(page)
        try:
            for _ in range(4):
                client.send("HeapProfiler.collectGarbage")
                if page.evaluate("window.formerRenderer.deref() === undefined"):
                    break
                page.wait_for_timeout(200)
            else:
                raise AssertionError("Discarded WebGL renderer still reachable after returning to 3D")
        finally:
            client.detach()
    finish(page, errors)


if __name__ == "__main__":
    with sync_playwright() as p:
        driver = p.webkit if "--webkit" in sys.argv else p.chromium
        args = [] if driver == p.webkit else ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
        with driver.launch(args=args) as browser:
            journeys = [camera, panel_position_3d, sky, guided_counts_3d, share_position_3d, review_course_3d, study_marks_3d, study_chain_3d, branch_reader_3d] if "--3d" in sys.argv else [quick_find, profile_comparison, save_before_restore, compare, offline, follow_group, study, study_return, study_marks, study_chain, study_chain_after_passes, branch_reader, read_annotation, choose_variation, sibling_reader, draft_comparison, draft_quota, draft_recovery, fullscreen, panels, panel_position, practice_home, practice_month, practice_log, workshop, library, keep_file, browse_library, read_notes, review_course, preview_guards, switch_preview, book_caption, guided_counts, personal_counts, mobile_counts, mobile_personal_counts, share_position, share_draft, share_touch, offline_play, first_steps, player_cards, new_and_mobile]
            for journey in journeys:
                journey(browser)
                print(f"{driver.name} {journey.__name__} passed", flush=True)
