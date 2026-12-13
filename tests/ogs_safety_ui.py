"""OGS copy, reload and fair-play controls. Run against local Vite, optionally with --webkit.

Uses a fresh browser context, mocked native commands and an intercepted game-status
response. All non-local requests are blocked, including external WebSockets.
"""
import json
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

URL = next((v for v in sys.argv[1:] if v.startswith("http")), "http://127.0.0.1:1420")
assert urlsplit(URL).hostname in ("localhost", "127.0.0.1", "::1")


def exercise(browser, marker):
    page = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="reduce")
    errors, unexpected, checks = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    status = {"id": 44, "ended": None}

    def intercept(route):
        target = urlsplit(route.request.url)
        if target.netloc == urlsplit(URL).netloc:
            route.continue_()
        elif target.netloc == "online-go.com" and target.path == "/api/v1/games/44":
            checks.append(route.request.method)
            route.fulfill(json=status, headers={"Access-Control-Allow-Origin": "*"})
        else:
            unexpected.append(target.hostname)
            route.abort()

    page.route("**/*", intercept)
    page.add_init_script("""const NativeSocket = window.WebSocket;
        window.WebSocket = class extends NativeSocket {
            constructor(url, protocols) {
                if (new URL(url).host !== location.host) throw Error('External socket denied');
                super(url, protocols);
            }
        }""")
    # An edited result must not unlock a managed live record. An unknown
    # source must not lead to a guessed server id or an outbound lookup.
    record = f"(;FF[4]GM[1]SZ[9]RU[Japanese]XMOGSLIVE[{marker}]RE[B+R];B[aa];W[bb];B[cc])"
    analysis = {"rootInfo": {"winrate": .5, "scoreLead": 0, "visits": 100},
                "moveInfos": [{"move": "D4", "order": 0, "visits": 100, "scoreLead": 0, "pv": ["D4"]}]}
    commands = {
        "take_opened": {"ok": {"name": "copy.sgf", "text": record}},
        "networks_state": {"ok": {"active": "test-net", "human": "human", "installed": []}},
        "engine_status": {"ok": {"state": "ready"}},
        "ogs_token": {"err": {"code": "ogs_login_required"}},
        "engine_analyze": {"ok": analysis, "delay": 450},
        "library_list": {"ok": []}, "library_current_read": {"ok": None},
    }
    settings = {"renderer": "2d", "opponent": "human", "autoUpdate": False}
    page.add_init_script("localStorage.setItem('baduk.settings'," + json.dumps(json.dumps(settings)) + ");"
                         "sessionStorage.setItem('baduk.devMock'," + json.dumps(json.dumps({"commands": commands})) + ");")
    page.goto(URL)
    history = page.get_by_role("slider", name="History")
    check = page.get_by_role("button", name="Check with OGS", exact=True)
    territory = page.get_by_role("button", name="Light and shadow", exact=True)
    reviews = page.get_by_role("button", name="Review the game", exact=True)

    def locked():
        expect(history).to_have_value("3")
        expect(page.locator(".note")).to_contain_text("OGS game copy")
        expect(territory).to_be_disabled()
        expect(reviews).to_have_count(0)
        expect(page.locator(".review-course")).to_have_count(0)
        page.get_by_role("button", name="Share", exact=True).click()
        expect(page.locator("#share-sgf")).to_contain_text("keeps its origin")
        expect(page.locator("#share-setup")).to_have_count(0)
        page.keyboard.press("Escape")
        expect(page.locator(".share-board")).to_have_count(0)
        expect(page.locator(".workspaces button").nth(2)).to_be_disabled()
        page.wait_for_function("""window.__badukMock.calls.filter(c => c.cmd==='ogs_assistance').at(-1)?.args.blocked === true""")
        page.locator(".find-trigger").click()
        finder = page.locator(".quick-find")
        for text in ("C4", "1", "notes", "captures", "passes", "compare two moves", "study the position", "liberties", "first steps"):
            finder.get_by_role("combobox").fill(text)
            expect(finder.get_by_role("option")).to_have_count(0)
            expect(finder.locator(".lib-diagram")).to_have_count(0)
        page.keyboard.press("Escape")
        expect(finder).to_have_count(0)
        page.keyboard.press("t")
        page.keyboard.down("a")
        page.keyboard.press("Alt+2")
        assert not page.evaluate("window.__badukState.inspectable || window.__badukState.diagram?.group")
        page.keyboard.press("Alt+3")
        page.evaluate("""() => ['territory','review','memory','exercises','position','count'].forEach(
            name => window.__badukMock.emit('menu', name))""")
        page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        page.keyboard.up("a")
        expect(page.locator(".folio, .ct, .count-example")).to_have_count(0)
        expect(page.locator(".note")).to_contain_text("OGS game copy")
        expect(history).to_have_value("3")
        assert not page.evaluate("""() => {
            const calls=window.__badukMock.calls, gate=calls.findLastIndex(c=>c.cmd==='ogs_assistance');
            return calls.slice(gate+1).some(c=>c.cmd==='engine_analyze')
        }""")

    locked()
    page.reload()
    locked()
    assert checks == []
    if marker == "?":
        expect(check).to_have_count(0)
    else:
        check.click()
        expect(page.locator(".note")).to_contain_text("still in progress")
        expect(territory).to_be_disabled()
        status["ended"] = "2026-10-01T12:00:00Z"
        check.click()
        expect(territory).to_be_enabled()
        expect(reviews.first).to_be_visible()
        assert checks == ["GET", "GET"]
        # Load the protected copy while an unrelated candidate request is in flight.
        # The old reply must not draw a hint, update the cache or launch a deeper pass.
        page.keyboard.down("a")
        page.wait_for_function("window.__badukMock.calls.some(c => c.cmd==='engine_analyze')")
        page.evaluate("window.__badukMock.emit('files-opened', null)")
        expect(territory).to_be_disabled()
        page.wait_for_timeout(550)
        page.keyboard.up("a")
        locked()
        assert page.evaluate("window.__badukMock.calls.filter(c => c.cmd==='engine_analyze').length") == 1
    assert not unexpected and not errors, (unexpected, errors)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.webkit.launch() if "--webkit" in sys.argv else p.chromium.launch()
        for marker in ("?", "44"):
            exercise(browser, marker)
        browser.close()
        print("OGS copy, reopen, verification, keyboard, native menu and stale reply checks passed")
