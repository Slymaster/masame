"""Masame 1.3 themes and study tools. Run alongside the Vite dev server.

uv run --with playwright python tests/version13_ui.py http://127.0.0.1:1420
"""
from pathlib import Path

from interface_ui import expect, launch, sync_playwright

CLASSIC = Path(__file__).resolve().parents[1] / "public/assets/classics/ear-reddening-1846.sgf"


def check(browser, mobile):
    record = CLASSIC.read_text()
    second = record.replace(";B[ja]", ";B[ja]C[Seconde voix]", 1)
    assert second != record
    page, errors = launch(browser, record=record, lang="fr", mobile=mobile, network=False, commands={
        "plugin:dialog|open": {"ok": "compare.sgf"},
        "plugin:fs|read_file": {"ok": list(second.encode())},
    })
    page.set_default_timeout(20000)
    if not mobile:
        page.set_viewport_size({"width": 1300, "height": 832})
    page.evaluate("localStorage.setItem('masame.workspace',JSON.stringify({v:1,zoom:100,contrast:false,still:true}))")
    page.reload()
    page.wait_for_function("window.__badukState?.signMap.some(row => row.some(Boolean))")
    track = page.locator(".tl input[type=range]").first

    def seek():
        track.evaluate("""el => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,127)
          el.dispatchEvent(new Event('input',{bubbles:true}))
        }""")
        expect(track).to_have_value("127")

    def mode(key):
        page.locator(f"[data-study13={key}]").click()

    seek()
    position = page.evaluate("window.__badukState.signMap")
    fonts = set()
    for key in ["celadon", "washi", "laque", "brume", "prune", "indigo"]:
        page.locator(".theme-open").click()
        page.locator(f"[data-choice={key}]").click()
        page.wait_for_function("key => document.documentElement.dataset.theme === key", arg=key)
        reader = page.locator(".reader-page")
        expect(reader).to_be_visible()
        page.evaluate("document.fonts.ready")
        fonts.add(reader.evaluate("el => getComputedStyle(el).fontFamily"))
        assert reader.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), key
        expect(track).to_have_value("127")
        assert page.evaluate("window.__badukState.signMap") == position
    assert len(fonts) == 6
    page.locator(".theme-ledger button").first.click()
    expect(track).to_have_value("122")
    seek()

    mode("local")
    expect(page.locator(".s13-detour")).to_be_visible()
    page.keyboard.press("ArrowRight")
    expect(track).to_have_value("136")
    page.keyboard.press("ArrowLeft")
    expect(track).to_have_value("127")
    page.keyboard.press("Shift+ArrowRight")
    page.wait_for_function("window.__badukState.frame?.[0]===8")
    page.locator(".board-wrap>canvas").click()
    page.wait_for_function("window.__badukState.frame?.[0]===7 && window.__badukState.frame?.[1]===7")
    assert page.evaluate("window.__badukState.signMap") == position

    mode("layer")
    page.keyboard.press("ArrowRight")
    expect(track).to_have_value("128")
    page.wait_for_function("window.__badukState.differences?.length>0")
    mode("shape")
    page.locator(".s13-corners button").first.click()
    page.get_by_role("button", name="Cette ligne", exact=True).click()
    page.locator(".s13-hit").first.click()
    expect(page.locator(".s13-reveal")).to_be_visible()
    mode("voices")
    page.get_by_role("button", name="Ouvrir le SGF B").click()
    expect(page.locator(".s13-pair")).to_contain_text("Seconde voix")
    page.locator(".s13-done").click()
    page.locator(".reader-full").click()
    expect(page.locator(".card")).to_be_visible()
    if not mobile:
        page.locator(".workspaces button").nth(1).click()
        mode("local")
        page.wait_for_function("window.__badukState.frame?.length===4")
        page.keyboard.press("Escape")
        expect(page.locator(".folio")).to_be_visible()
        page.keyboard.press("Escape")
    page.reload()
    page.wait_for_function("document.documentElement.dataset.theme==='indigo' && window.__badukState?.surface==='indigo'")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for driver, mobile in [(p.chromium, False), (p.webkit, True), (p.chromium, "android")]:
            with driver.launch() as browser:
                check(browser, mobile)
                print(driver.name, mobile, "passed", flush=True)
