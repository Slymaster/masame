"""Panel placement and painted 2D boards across live Studio camera changes.

Start Vite, then run from v1.1:
uv run --with playwright python -B tests/theme_camera_ui.py http://127.0.0.1:1476
Use --webkit for WebKit desktop and iPhone emulation, or --software to force
Chromium's SwiftShader instead of Metal on macOS.
"""

import sys

from interface_ui import board, expect, finish, launch, sync_playwright


THEMES = ("celadon", "indigo", "washi", "laque", "brume", "prune")


def layout(page, mobile, left, reader):
    stage = page.locator(".stage")
    if left:
        expect(stage).to_have_attribute("data-panel-left", "true")
    else:
        expect(stage).not_to_have_attribute("data-panel-left", "true")
    # On a wide screen Indigo splits the reader across a CSS grid. The parent
    # uses display:contents, so measure the actual study controls in all themes.
    panel = page.locator(".card")
    if reader:
        panel = page.locator(".reader-page" if mobile else ".reader-study")
    expect(panel).to_be_visible()
    # The reader and the main card use different board frames. Give ResizeObserver
    # time to fit the canvas before comparing their on-screen coordinates.
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))")
    pane = panel.bounding_box()
    canvas = page.locator(".board-wrap > canvas").bounding_box()
    if mobile:
        assert canvas["y"] + canvas["height"] <= pane["y"] + 1, (canvas, pane)
    elif left:
        assert pane["x"] + pane["width"] <= canvas["x"] + 1, (pane, canvas)
    else:
        assert canvas["x"] + canvas["width"] <= pane["x"] + 1, (canvas, pane)


def choose(page, theme, mobile, left, large=False):
    page.locator(".theme-open").click()
    page.locator(f"[data-choice={theme}]").click()
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    layout(page, mobile, left, reader=True)
    if not mobile:
        expect(page.locator(".stage.reading13.large-print")).to_have_count(1 if large else 0)
    page.locator(".reader-full").click()
    layout(page, mobile, left, reader=False)


def check_theme(page, theme, mode, position):
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    page.wait_for_function("""([theme, mode]) => {
        const settings = JSON.parse(localStorage.getItem('baduk.settings'))
        return settings.theme === theme && settings.themeBoard && settings.renderer === mode
    }""", arg=[theme, mode])
    assert board(page) == position, (theme, mode, "game changed")


def painted_board(page, theme, position):
    check_theme(page, theme, "2d", position)
    # Two themes use wood and stone sets instead of one of the four drawn surfaces.
    surface = None if theme in ("celadon", "laque") else theme
    wood, stones = ("katsura", "yunzi") if theme == "laque" else ("kaya", "japonaise")
    page.evaluate("document.fonts.ready")
    page.wait_for_function("""([surface, wood, stones]) => {
        const c = document.querySelector('.board-wrap > canvas[data-r="2d"]')
        const v = window.__badukView
        return c && v?.canvas === c && v.S && !v.raf && v.woodKey &&
            v.woodId === wood && v.set === stones &&
            (window.__badukState.surface ?? null) === surface &&
            v.woodKey.endsWith('|' + wood + '|' + (surface ?? '')) &&
            c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 255
    }""", arg=[surface, wood, stones])
    # Compare the actual pixels, including stones. Do not store any screenshots.
    return page.locator(".board-wrap > canvas").evaluate("""async c => {
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        const digest = await crypto.subtle.digest('SHA-256', data)
        return [c.width, c.height, ...new Uint8Array(digest)].join(',')
    }""")


def round_trip(page, mobile, theme, position):
    page.locator(".mobile-look" if mobile else ".open-atelier").click()
    camera = page.locator("#atelier .camera-line")
    flat = camera.get_by_role("radio", name="2D", exact=True)
    fixed = camera.get_by_role("radio", name="3D fixe", exact=True)
    expect(flat).to_be_checked()
    page.wait_for_function("window.__badukState.frameOnly")
    before = painted_board(page, theme, position)
    fixed.click()
    expect(fixed).to_be_checked()
    # A preference update alone is insufficient. Require a visible frame produced
    # by the active WebGL renderer, not the old canvas or an automatic fallback.
    page.wait_for_function("""() => {
        const c = document.querySelector('.board-wrap > canvas[data-r="3d"][data-ready="true"]')
        const v = window.__badukView
        return c && c.style.opacity === '1' && v?.renderer?.domElement === c &&
            !v.renderer.getContext().isContextLost() && v.options.camera === 'study'
    }""", timeout=90000)
    check_theme(page, theme, "3d", position)
    flat.click()
    expect(flat).to_be_checked()
    after = painted_board(page, theme, position)
    assert before == after, (theme, "painted 2D board changed", before, after)
    page.locator(".studio-back .close").click()
    expect(camera).to_have_count(0)
    check_theme(page, theme, "2d", position)
    return after


def check(browser, mobile):
    page, errors = launch(browser, lang="fr", network=False, mobile=mobile)
    page.set_default_timeout(30000)
    if not mobile:
        page.set_viewport_size({"width": 1300, "height": 832})
    page.wait_for_load_state("networkidle")
    position = board(page)
    if not mobile:
        # The shared launch fixture starts at 150%. Exercise both that layout
        # and the normal 100% reading layouts, including Indigo and Laque.
        for theme in THEMES:
            choose(page, theme, mobile, left=False, large=True)
        settings = page.locator(".doors button").last
        settings.click()
        zoom = page.locator(".sheet").get_by_role("radio", name="100%", exact=True)
        zoom.click()
        expect(zoom).to_be_checked()
        page.keyboard.press("Escape")
        for theme in THEMES:
            choose(page, theme, mobile, left=False)
        print("desktop: study and full panels on the right at 150% and 100% passed", flush=True)
        settings.click()
        side = page.locator(".panel-position [role=radio]")
        expect(side.last).to_be_checked()
        side.first.click()
        expect(side.first).to_be_checked()
        page.keyboard.press("Escape")
        layout(page, mobile, left=True, reader=False)
        print("desktop: explicit left selection passed", flush=True)

    images = set()
    for theme in THEMES:
        choose(page, theme, mobile, left=not mobile)
        images.add(round_trip(page, mobile, theme, position))
        layout(page, mobile, left=not mobile, reader=False)
        print(mobile or "desktop", theme, "2D → WebGL → 2D passed", flush=True)
    assert len(images) == len(THEMES), "different themes produced identical gobans"

    page.reload()
    page.wait_for_function("window.__badukState?.signMap.some(row => row.some(Boolean))")
    layout(page, mobile, left=not mobile, reader=True)
    painted_board(page, THEMES[-1], position)
    page.locator(".reader-full").click()
    layout(page, mobile, left=not mobile, reader=False)
    if not mobile:
        page.locator(".doors button").last.click()
        expect(page.locator(".panel-position [role=radio]").first).to_be_checked()
    finish(page, errors)
    print(mobile or "desktop", "six distinct gobans and reload passed", flush=True)


if __name__ == "__main__":
    with sync_playwright() as p:
        driver = p.webkit if "--webkit" in sys.argv else p.chromium
        args = []
        if driver == p.chromium:
            # Keep the page compositor separate from WebGL during texture uploads.
            args = ["--disable-gpu-compositing", "--disable-gpu-rasterization"]
            if sys.platform == "darwin" and "--software" not in sys.argv:
                args += ["--enable-gpu", "--use-angle=metal"]
            else:
                args += ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
        with driver.launch(args=args) as browser:
            for mobile in (False, "iphone" if driver == p.webkit else "android"):
                check(browser, mobile)
