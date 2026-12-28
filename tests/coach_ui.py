"""Offline local opponent, review and spaced practice on isolated profiles."""
import sys
from playwright.sync_api import expect, sync_playwright
from beginner_ui import stone
from interface_ui import board, finish, fits, launch

EXAMPLE = "(;SZ[9]RU[Japanese]KM[6.5]AB[cc]AW[bc][cb][cd]PL[B]RE[W+6.5];B[hh]C[original](;W[dc])(;W[eg]))"


def no_engine(page):
    assert not page.evaluate("""window.__badukMock.calls.some(c =>
        ['engine_analyze', 'network_download'].includes(c.cmd))""")


def review(browser, mobile=False, mode="2d"):
    page, errors = launch(browser, lang="fr", record=EXAMPLE, network=False, mobile=mobile, strict=True, mode=mode)
    page.set_default_timeout(20000)
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=90000)
    if mobile:
        page.set_viewport_size({"width": 320, "height": 568})
    initial = board(page)
    page.locator(".coach-recap").click()
    pane = page.locator(".coach-review")
    expect(pane).to_be_visible()
    pane.get_by_role("button", name="Noir", exact=True).click()
    expect(pane.get_by_text("À défendre", exact=False).first).to_be_visible()
    assert board(page)[2][2] == 1
    pane.get_by_text("Coup joué", exact=True).click()
    pane.get_by_text("Voir la prise", exact=False).click()
    assert board(page)[2][2] == 0
    pane.get_by_text("Voir une défense", exact=True).click()
    expect(pane).to_contain_text("1 → 3")
    assert board(page)[2][3] == 1
    fits(page, ".coach-review, .coach-steps, .coach-detail")
    page.locator(".acts button").last.click()
    assert board(page) == initial
    page.locator(".coach-recap").click()
    page.locator(".acts button").last.click()
    stored = "JSON.parse(localStorage.getItem('masame.coach'))"
    assert page.evaluate(stored + ".attempts.length") == 0
    assert page.evaluate(stored + ".positions.length") == 1
    page.locator(".doors button").nth(1).click()
    page.locator(".coach-train").click()
    pane.get_by_text("Indice", exact=True).click()
    pane.get_by_text("Masquer l’indice", exact=True).click()
    stone(page, 3, 2, mobile)
    expect(pane).to_contain_text("1 → 3")
    assert page.evaluate(stored + ".attempts.map(a=>[a.assisted,a.success])") == [[True, True]]
    pane.get_by_role("button", name="Réessayer").click()
    stone(page, 3, 2, mobile)
    assert page.evaluate(stored + ".attempts.length") == 1
    page.locator(".acts button").last.click()
    assert board(page) == initial
    no_engine(page)
    finish(page, errors)


def restored(browser, mobile=False, counting=False):
    cursor = 1 if counting else 0
    current = {"id": "ai-coach", "cursor": cursor, "line": [], "handicap": 0, "clock": None,
               "bot": {"rank": "", "sign": -1, "initiation": True}}
    entry = {"source": "ai", "date": 1000, "id": current["id"], "size": 9, "komi": 6.5, "handicap": 0, "me": 1,
             "black": {"name": "", "rank": ""}, "white": {"name": "Initiation", "rank": ""},
             "resume": current, "initiation": True}
    sgf = ("(;SZ[9]AB[ea:ei]AW[fa:fi]PL[B];B[])" if counting else
           "(;SZ[9]AB[cc]AW[bc][cb][cd]PL[B])")
    commands = {"library_current_read": {"ok": current}, "library_list": {"ok": [entry]},
                "library_read": {"ok": sgf}, "library_checkpoint": {"ok": None}}
    page, errors = launch(browser, lang="fr", record=None, network=counting, mobile=mobile, commands=commands, strict=True)
    page.set_default_timeout(15000)
    page.wait_for_function("window.__badukState.signMap.length === 9 && window.__badukState.signMap.some(row=>row.some(Boolean))")
    if counting:
        page.wait_for_function("!!window.__badukState.counting")
        page.locator(".acts .accent").first.click()
        page.wait_for_function("""window.__badukMock.calls.some(c=>c.cmd==='library_checkpoint' &&
          !c.args.current && !!c.args.entry.result && c.args.entry.initiation && !c.args.entry.white.rank)""")
        checkpoint = page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='library_checkpoint').at(-1).args")
        sgf = checkpoint["sgf"]
        assert sgf.count(";W[]") == 1 and "BR[" not in sgf and "WR[" not in sgf
        page.locator(".coach-recap").click()
        expect(page.locator(".coach-outcome")).to_be_visible()
        outcome = page.locator(".coach-outcome").inner_text()
        assert "RE[" + checkpoint["entry"]["result"] + "]" in sgf
        expect(page.locator(".coach-review")).to_contain_text("Approfondir avec KataGo")
        no_engine(page)
        finish(page, errors)
        # Reopen the actual checkpoint on a new, model-free installation.
        page, errors = launch(browser, lang="fr", record=None, network=False, mobile=mobile, strict=True,
                              commands={"library_list": {"ok": [checkpoint["entry"]]}, "library_read": {"ok": sgf}})
        page.locator(".doors button").nth(2).click()
        page.locator(".lib-row").click()
        if mobile:
            expect(page.locator(".acts .coach-recap")).to_be_in_viewport(ratio=0.99)
        page.locator(".coach-recap").click()
        expect(page.locator(".coach-outcome")).to_have_text(outcome)
        expect(page.locator(".coach-review")).not_to_contain_text("Approfondir avec KataGo")
    else:
        page.wait_for_function("window.__badukState.chain?.length===1")
        select = page.locator(".coach-options select")
        select.select_option("intermediate")
        stone(page, 7, 7, mobile)
        expect(page.locator('[data-act="retry"]')).to_be_visible()
        page.locator('[data-act="retry"]').click()
        assert board(page)[7][7] == 0
        select.select_option("advanced")
        page.wait_for_function("!window.__badukState.chain?.length")
        if mobile:
            # A native top inset leaves less room than a mobile browser viewport.
            page.set_viewport_size({"width": 402, "height": 874})
            page.add_style_tag(content=":root{--safe-t:62px;--safe-b:34px}")
            assert page.locator(".body > .tl").evaluate("""el => {
                const tl = el.getBoundingClientRect(), body = el.parentElement.getBoundingClientRect()
                return tl.top >= body.top - 1 && tl.bottom <= body.bottom + 1 && tl.height >= 44
            }""")
        select.select_option("off")
        page.reload()
        expect(select).to_have_value("off")
        stone(page, 7, 7, mobile)
        page.wait_for_function("window.__badukState.signMap[2][2]===0")
        expect(page.locator('[data-act="retry"]')).to_have_count(0)
    no_engine(page)
    finish(page, errors)


if __name__ == "__main__":
    with sync_playwright() as pw:
        driver = pw.webkit if "--webkit" in sys.argv else pw.chromium
        with driver.launch(args=[] if driver == pw.webkit else ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]) as browser:
            if "--3d" in sys.argv:
                review(browser, mode="3d")
                print("3D recap passed")
            else:
                for mobile in [False, "android" if driver == pw.chromium else "ios"]:
                    review(browser, mobile)
                    restored(browser, mobile)
                    restored(browser, mobile, True)
                    print(driver.name, mobile or "desktop", "coach, recap, exercise and resume passed", flush=True)
