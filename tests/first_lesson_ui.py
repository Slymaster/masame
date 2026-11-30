"""Run with Python Playwright and a Masame Vite dev server as the URL argument."""
import json
import re
import sys

from playwright.sync_api import expect, sync_playwright


UI = {
    "fr": ["Apprendre", "Essayer la première leçon", "Passer", "Première leçon",
           "Quitter la leçon", "Explorer cette position", "Retour à la partie"],
    "en": ["Learn", "Try the first lesson", "Skip", "First lesson",
           "Leave the lesson", "Explore from here", "Back to the game"],
}


def vertex(page, v, mode, touch):
    canvas = page.locator("canvas")
    expect(canvas).to_have_attribute("data-r", mode)
    point = canvas.evaluate("""async (canvas, [x, y]) => {
        if (canvas.dataset.r === '3d') {
            const [cx, cy] = window.__badukView.debug.project(x, y);
            return {x: cx, y: cy};
        }
        const {geom} = await import('/src/board/BoardView.ts');
        const grid = geom(canvas.clientWidth, window.__badukState.signMap.length, true, devicePixelRatio);
        return {x: grid.P[x], y: grid.P[y]};
    }""", v)
    if touch:
        canvas.tap(position=point)
        canvas.tap(position=point)
    else:
        canvas.click(position=point)


def run_case(context, url, lang, mode, touch):
    learn, start, skip, first, exit_lesson, explore, back = UI[lang]
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    settings = dict(lang=lang, langChosen=True, renderer=mode, coords=True, opponent="human")
    page.add_init_script("if (!localStorage.getItem('baduk.settings')) localStorage.setItem("
                         "'baduk.settings', JSON.stringify(" + json.dumps(settings) + "));")
    page.goto(url)
    page.wait_for_function("window.__badukView && window.__badukState")
    if mode == "3d":
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=60000)
    vertex(page, [9, 9], mode, touch)
    page.wait_for_function("window.__badukState.signMap[9][9] === 1")
    initial = page.evaluate("window.__badukState.signMap")
    progress = """['masame.joseki','masame.fuseki','masame.journal'].map(k => localStorage.getItem(k))"""
    before = page.evaluate(progress)

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    def open_book(book):
        page.get_by_role("button", name=re.compile("^" + learn)).click()
        page.locator("button.deck-row").filter(has=page.get_by_text(book, exact=True)).click()

    for book in ["Joseki", "Fuseki"]:
        open_book(book)
        if book == "Joseki":
            button(start).click()
        else:
            button(skip).click()
            expect(button(start)).to_have_count(0)
            button(first).click()
        button(exit_lesson).click()
        button(first).click()
        expected_color = 1 if book == "Joseki" else -1
        assert page.evaluate("window.__badukState.toPlay") == expected_color
        original_position = page.evaluate("window.__badukState.signMap")
        vertex(page, [9, 9], mode, touch)
        page.wait_for_function("window.__badukState.marks?.[0]?.label === 'A'")
        assert page.evaluate("window.__badukState.signMap") == original_position
        hint = page.evaluate("window.__badukState.marks[0].v")
        coord = "ABCDEFGHJKLMNOPQRST"[hint[0]] + str(19 - hint[1])
        expect(page.locator(".board-wrap .note")).to_contain_text(coord)
        vertex(page, hint, mode, touch)
        expect(button(explore)).to_be_visible()
        assert page.evaluate("([x,y]) => window.__badukState.signMap[y][x]", hint) == expected_color
        solved = page.evaluate("window.__badukState.signMap")
        button(explore).click()
        assert page.evaluate("window.__badukState.signMap") == solved
        button(back).click()
        assert page.evaluate("window.__badukState.signMap") == initial
        assert page.evaluate(progress) == before
    page.reload()
    for book in ["Joseki", "Fuseki"]:
        open_book(book)
        expect(button(first)).to_be_visible()
        expect(button(start)).to_have_count(0)
        button(back).click()
    assert not errors, errors
    page.close()
    print(f"{lang} {mode} {'touch' if touch else 'mouse'}: passed", flush=True)


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        for mode, touch in [("2d", False), ("2d", True), ("3d", False)]:
            for lang in ["fr", "en"]:
                device = p.devices["Pixel 7"] if touch else {"viewport": {"width": 1100, "height": 780}}
                context = browser.new_context(**device, reduced_motion="reduce")
                run_case(context, url, lang, mode, touch)
                context.close()
        browser.close()
