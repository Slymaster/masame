"""Exercise the normal Masame UI. Run against a Vite dev server with Python Playwright."""
import json
import sys
from playwright.sync_api import expect, sync_playwright


def start(page, url, settings, commands):
    page.add_init_script("if (!localStorage.getItem('baduk.settings')) {"
                         "localStorage.setItem('baduk.settings'," + json.dumps(json.dumps(settings)) + ");"
                         "sessionStorage.setItem('baduk.devMock'," + json.dumps(json.dumps({"commands": commands})) + ");}")
    page.goto(url)


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def wheel_study(browser, url, mode):
    record = "(;FF[4]GM[1]SZ[9];B[aa](;W[bb];B[cc]C[main tip])(;W[hh]C[second line];B[ii]C[second tip]))"
    page = browser.new_page(viewport={"width": 1100, "height": 760}, reduced_motion="reduce")
    start(page, url, {"renderer": mode, "opponent": "human"},
          {"take_opened": {"ok": {"name": "branches.sgf", "text": record}}})
    history = page.get_by_role("slider", name="History")
    expect(page.get_by_text("main tip", exact=True)).to_be_visible()
    button(page, "Variation 1/2").click()
    expect(history).to_have_value("2")
    expect(page.get_by_text("second line", exact=True)).to_be_visible()
    canvas = page.locator("canvas")
    expect(canvas).to_have_attribute("data-r", mode)
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=60000)
        x, y = page.evaluate("window.__badukView.debug.project(4,4)")
        page.mouse.move(x, y)
    else:
        canvas.hover()
    page.mouse.wheel(0, 100)
    expect(page.get_by_text("second tip", exact=True)).to_be_visible()
    page.mouse.wheel(0, -100)
    expect(page.get_by_text("second line", exact=True)).to_be_visible()
    page.mouse.wheel(0, -100)
    expect(history).to_have_value("1")
    # Stepping back past the fork must keep the chosen continuation.
    page.mouse.wheel(0, 100)
    expect(page.get_by_text("second line", exact=True)).to_be_visible()
    history.hover()
    page.mouse.wheel(0, 100)
    page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    expect(history).to_have_value("2")
    page.close()
    print(f"SGF variation navigation in {mode}: passed", flush=True)


def latest_record(page, practice):
    return page.evaluate("""practice => window.__badukMock.calls
        .filter(c => c.cmd === 'library_checkpoint' && c.args.sgf && !!c.args.entry?.endgamePractice === practice)
        .map(c => ({...c.args, id:c.args.entry.id})).at(-1)""", practice)


def click_black(page, x, y):
    canvas = page.locator("canvas")
    point = canvas.evaluate("""async (c,[x,y]) => {
        const {geom}=await import('/src/board/BoardView.ts');
        const g=geom(c.clientWidth,9,true,devicePixelRatio);
        return {x:g.P[x], y:g.P[y]};
    }""", [x, y])
    canvas.click(position=point)


def endgame(browser, url):
    # Start at move 15. With a consistently losing engine, White resigns on
    # its third turn. The same engine should keep playing in the practice copy.
    moves = "".join(f";B[{c}b];W[{c}h]" for c in "abcdefg") + ";B[hb]"
    seed = {"id": "ai-original", "date": 1000, "source": "ai", "size": 9, "komi": 6.5, "handicap": 0,
            "black": {"name": "Player", "rank": "9k"}, "white": {"name": "Test Bot", "rank": "8k"}, "me": 1}
    resume = {"id": seed["id"], "cursor": 15, "bot": {"sign": -1, "rank": "8k"}, "clock": None, "handicap": 0}
    record = "(;GM[1]FF[4]SZ[9]KM[6.5]PB[Player]PW[Test Bot]RU[Japanese]" + moves + ")"
    analysis = {"rootInfo": {"winrate": 0.999, "scoreLead": 20},
                "moveInfos": [{"move": "pass", "order": 0, "pv": ["pass"]}],
                "humanPolicy": [0] * 45 + [1] * 18 + [0] * 19}
    raw = {"library_list": [seed], "library_current_read": resume, "library_read": record,
           "library_write": None, "library_checkpoint": None, "library_current_write": None, "engine_analyze": analysis,
           "library_sidecar_write": None, "library_sidecar_read": None, "engine_status": {"state": "ready"},
           "networks_state": {"active": "net", "human": "human", "installed": [{"complete": True, "name": "human"}]}}
    commands = {name: {"ok": value} for name, value in raw.items()}
    settings = {"renderer": "2d", "opponent": "ai", "aiRank": "8k", "delay": False, "autoUpdate": False,
                "botResign": True, "botResignMigrated": True, "coords": True}
    page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="reduce")
    start(page, url, settings, commands)
    history = page.get_by_role("slider", name="History")
    expect(history).to_have_value("16")
    click_black(page, 0, 3)
    expect(history).to_have_value("18")
    click_black(page, 1, 3)
    action = button(page, "Continue for practice")
    expect(action).to_be_visible()
    page.wait_for_function("""window.__badukMock.calls.some(c => c.cmd === 'library_checkpoint'
        && c.args.entry.id === 'ai-original' && c.args.entry?.result === 'B+R' && c.args.sgf)""")
    original = latest_record(page, False)
    assert original["id"] == seed["id"] and original["entry"]["result"] == "B+R"
    assert "RE[B+R]" in original["sgf"]
    action.click()
    expect(history).to_have_value("20")
    for x, expected in [(2, "22"), (3, "24")]:
        click_black(page, x, 3)
        expect(history).to_have_value(expected)
    page.wait_for_function("""window.__badukMock.calls.some(c => c.cmd === 'library_checkpoint'
        && c.args.current?.bot?.endgamePractice && c.args.current.cursor === 24 && c.args.current.id === c.args.entry.id)""")
    saved = latest_record(page, True)
    assert saved["id"] != original["id"] and "RE[B+R]" not in saved["sgf"]
    assert saved["entry"]["white"]["rank"] == "8k"
    assert latest_record(page, False)["sgf"] == original["sgf"]
    page.locator("canvas").hover()
    page.mouse.wheel(0, -100)
    page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    expect(history).to_have_value("24")
    # Give the dev bridge the captured native writes, as on an app restart.
    commands["library_list"]["ok"] = [original["entry"], saved["entry"]]
    commands["library_read"]["ok"] = saved["sgf"]
    commands["library_current_read"]["ok"] = saved["entry"]["resume"]
    page.evaluate("spec => sessionStorage.setItem('baduk.devMock', JSON.stringify({commands:spec}))", commands)
    page.reload()
    expect(history).to_have_value("24")
    reading = """() => [JSON.parse(localStorage.getItem('baduk.settings')).aiRank,
        localStorage.getItem('masame.rank'), localStorage.getItem('masame.today')]"""
    before = page.evaluate(reading)
    button(page, "Pass").click()
    button(page, "Accept score").click()
    page.wait_for_function("""window.__badukMock.calls.some(c => c.cmd === 'library_checkpoint'
        && c.args.entry?.endgamePractice && c.args.entry.result)""")
    finished = latest_record(page, True)
    assert finished["id"] == saved["id"] and finished["entry"]["result"] != "B+R"
    assert latest_record(page, False) is None and page.evaluate(reading) == before
    # Open the untouched original through My games after completing practice.
    commands["library_list"]["ok"] = [finished["entry"], original["entry"]]
    commands["library_read"]["ok"] = original["sgf"]
    commands["library_current_read"]["ok"] = None
    page.evaluate("spec => sessionStorage.setItem('baduk.devMock', JSON.stringify({commands:spec}))", commands)
    page.reload()
    page.locator(".door").filter(has_text="My games").click()
    page.locator(".lib-row").filter(has_text="B+R").click()
    expect(action).to_be_visible()
    expect(history).to_have_value("19")
    page.close()
    print("Bot resignation, independent practice, resume, score and original result: passed", flush=True)


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        endgame(browser, url)
        for mode in ("2d", "3d"):
            wheel_study(browser, url, mode)
        browser.close()
