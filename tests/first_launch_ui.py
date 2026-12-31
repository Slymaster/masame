"""Fresh offline install, without a seeded settings object or downloaded engine.

uv run --with playwright python -B tests/first_launch_ui.py http://127.0.0.1:1476
Add --screenshot PATH to capture the untouched desktop board before play.
"""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, url, mobile=None, screenshot=None):
    device = {}
    if mobile:
        ua = ("Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
              if mobile == "android" else "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")
        device = {"is_mobile": True, "has_touch": True, "user_agent": ua}
    page = browser.new_page(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900},
                            reduced_motion="reduce", service_workers="block", **device)
    page.set_default_timeout(20000)
    errors, outbound = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def assets(route):
        target = urlsplit(route.request.url)
        if target.netloc == urlsplit(url).netloc:
            return route.continue_()
        outbound.append(route.request.resource_type)
        route.abort()

    page.route("**/*", assets)
    # Only the local development server is reachable. The host responds with an
    # empty library, no engine and a failed desktop update check.
    commands = {
        "profile_pending": {"ok": None}, "profile_before_coach": {"ok": None}, "profile_daily": {"ok": None},
        "library_current_read": {"ok": None}, "library_list": {"ok": []},
        "networks_state": {"ok": {"active": None, "human": None, "installed": []}},
        "engine_status": {"ok": {"state": "idle"}}, "plugin:app|version": {"ok": "1.3.0"},
        "update_check": {"err": {"code": "offline"}},
    }
    page.add_init_script("""(commands => {
        window.hadProfile = !!localStorage.getItem('baduk.settings')
        sessionStorage.setItem('baduk.devMock', JSON.stringify({commands}))
        window.remoteSockets = 0
        window.WebSocket = class extends WebSocket {
            constructor(url, protocols) {
                if (new URL(url, location.href).host !== location.host) {
                    window.remoteSockets++
                    throw Error('External socket blocked')
                }
                super(url, protocols)
            }
        }
    })(""" + json.dumps(commands) + ")")

    def no_service_access():
        # ogs_assistance only sets a local engine guard in Rust.
        assert not page.evaluate("""window.__badukMock.calls
            .filter(({cmd}) => /^(kgs_|pandanet_|ogs_|engine_start|engine_analyze|networks_download)/.test(cmd)
                && cmd !== 'ogs_assistance').map(({cmd}) => cmd)""")
        assert not page.evaluate("window.remoteSockets")
        assert not outbound, outbound
        assert not errors, errors

    def ready():
        page.wait_for_load_state("networkidle")
        page.wait_for_function("""() => {
            const v = window.__badukView, s = window.__badukState
            const c = document.querySelector('.board-wrap > canvas[data-r="2d"]')
            return c && v?.canvas === c && v.woodKey && v.set === 'japonaise' && v.woodId === 'kaya'
                && s?.interactive && !s.surface && s.signMap.length === 19 && localStorage.getItem('baduk.settings')
        }""")
        expect(page.locator("html")).to_have_attribute("data-theme", "auto")
        expect(page.locator("html")).to_have_attribute("data-skin", "washi")
        expect(page.locator(".stage")).not_to_have_attribute("data-panel-left", "true")
        expect(page.locator(".sheet, dialog[open], input[type=password], .reader-page")).to_have_count(0)
        expect(page.locator(".card")).to_be_visible()
        prefs = page.evaluate("JSON.parse(localStorage.getItem('baduk.settings'))")
        assert prefs["opponent"] == "human" and prefs["renderer"] == "2d" and not prefs["themeBoard"]
        no_service_access()

    page.goto(url)
    ready()
    assert not page.evaluate("window.hadProfile")
    assert not page.evaluate("window.__badukState.signMap.flat().some(Boolean)")
    canvas = page.locator(".board-wrap > canvas")
    rect, card = canvas.bounding_box(), page.locator(".card").bounding_box()
    if mobile:
        expect(page.locator(".phone-start .first-route").first).to_be_visible()
        assert rect["y"] + rect["height"] <= card["y"] + 1
    else:
        expect(page.locator(".play-setup > button")).to_have_count(3)
        assert rect["x"] + rect["width"] <= card["x"] + 1
        if screenshot:
            screenshot.parent.mkdir(parents=True, exist_ok=True)
            page.evaluate("document.fonts.ready")
            page.screenshot(path=screenshot)
    # The native touch interaction first previews, then confirms the intersection.
    for x, y, sign in [(15, 3, 1), (3, 15, -1)]:
        at = page.evaluate("""([x, y]) => {
            const { P } = window.__badukView.g
            return {x: P[x], y: P[y]}
        }""", [x, y])
        if mobile:
            canvas.tap(position=at)
            canvas.tap(position=at)
        else:
            canvas.click(position=at)
        page.wait_for_function("""([x, y, sign]) => window.__badukState.signMap[y][x] === sign
            && window.__badukState.toPlay === -sign""", arg=[x, y, sign])
    no_service_access()
    page.reload()
    ready()
    assert page.evaluate("window.hadProfile")
    page.close()
    print(browser.browser_type.name, mobile or "desktop", "offline local game, two moves and restart passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:1420")
    parser.add_argument("--screenshot", type=Path)
    args = parser.parse_args()
    with sync_playwright() as p:
        with p.chromium.launch() as chromium:
            check(chromium, args.url, screenshot=args.screenshot)
            check(chromium, args.url, "android")
        with p.webkit.launch() as webkit:
            check(webkit, args.url, "iphone")
