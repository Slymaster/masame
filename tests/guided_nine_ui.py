"""Guided 9×9, counting and the handoff to free play. Local Vite, optionally --webkit."""
import sys

from playwright.sync_api import expect, sync_playwright

from beginner_ui import stone
from interface_ui import board, finish, fits, launch


def guided_game(browser, lang, mobile):
    page, errors = launch(browser, lang=lang, record=None, network=False, mobile=mobile, strict=True,
                          commands={"library_checkpoint": {"ok": None}})
    page.set_default_timeout(15000)
    if mobile:
        page.set_viewport_size({"width": 320, "height": 568})
    original = board(page)
    page.locator(".doors button").nth(1).click()
    page.locator(".guided-open").click()
    lesson = page.locator(".guided-nine")
    expect(lesson).to_be_visible()
    expect(lesson.locator("circle[data-point]")).to_have_count(0)
    fits(page, ".sheet, .guided-nine, .guided-actions, .guided-board")

    def play(name):
        intersection = lesson.locator(f'[data-guide-point="{name}"]')
        if mobile:
            intersection.tap()
        else:
            intersection.click()

    # An early pass or an occupied point cannot advance the teaching line.
    lesson.locator(".guided-actions button").last.click()
    expect(lesson.locator(".guided-feedback")).to_be_visible()
    if mobile:
        play("E5")
    else:
        lesson.locator('[data-guide-point="E5"]').focus()
        page.keyboard.press("ArrowUp")
        expect(lesson.locator('[data-guide-point="E6"]')).to_be_focused()
        page.keyboard.press("ArrowDown")
        page.keyboard.press("Enter")
    play("E5")
    expect(lesson.locator("circle[data-point]")).to_have_count(2)
    play("E7")
    play("D6")
    lesson.locator(".guided-actions button[aria-pressed]").click()
    expect(lesson.locator(".guided-feedback")).to_have_text("E6")
    play("C3")
    expect(lesson.locator("circle[data-point=E5]")).to_have_count(0)
    expect(lesson.locator("circle[data-point=E6]")).to_have_attribute("data-color", "-1")
    lesson.locator(".guided-main").click()
    expect(lesson.locator("circle[data-point=E5]")).to_have_attribute("data-color", "1")
    for name in ["E6", "D4", "C5", "E3", "F4", "E4", "E8", "E9", "E2", "E1"]:
        play(name)
    lesson.locator(".guided-main").click()
    expect(lesson.locator(".guided-board rect")).to_have_count(57)
    lesson.get_by_role("button", name="24", exact=True).click()
    expect(lesson.locator(".guided-feedback")).to_be_visible()
    lesson.get_by_role("button", name="33", exact=True).click()
    expect(lesson.locator(".guided-score b")).to_have_text(["35", "30.5" if lang in ("en", "zh") else "30,5"])
    fits(page, ".sheet, .guided-nine, .guided-actions, .guided-score")
    assert board(page) == original
    assert not page.evaluate("""window.__badukMock.calls.some(c =>
        ['library_write', 'library_checkpoint', 'engine_analyze', 'network_download'].includes(c.cmd))""")

    # The lesson closes into an independent, untimed game with the local opponent.
    lesson.locator(".guided-main").click()
    expect(lesson).to_have_count(0)
    page.wait_for_function("window.__badukState.signMap.length === 9")
    assert not any(any(row) for row in board(page))
    expect(page.locator(".pc.w .nm")).to_have_text({
        "fr": "Initiation", "en": "Starter", "es": "Iniciación", "pt": "Iniciação", "zh": "入门对手",
    }[lang])
    stone(page, 4, 4, mobile)
    page.wait_for_function("""window.__badukMock.calls.some(c => c.cmd === 'library_checkpoint'
        && c.args.entry.initiation && c.args.current?.bot?.initiation && c.args.current.cursor === 2
        && !c.args.current.clock && !c.args.entry.white.rank)""")
    stones = [s for row in board(page) for s in row if s]
    assert sorted(stones) == [-1, 1]
    assert not page.evaluate("window.__badukMock.calls.some(c => ['engine_analyze', 'network_download'].includes(c.cmd))")
    finish(page, errors)


if __name__ == "__main__":
    with sync_playwright() as p:
        driver = p.webkit if "--webkit" in sys.argv else p.chromium
        with driver.launch() as browser:
            for language, phone in [("fr", False), ("en", "ios"), ("es", False), ("pt", "android"), ("zh", False), ("zh", "android")]:
                guided_game(browser, language, phone)
                print(driver.name, language, "guided 9×9 and free play passed", flush=True)
