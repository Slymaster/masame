"""Exercise the daily joseki flow in a fresh Chromium profile.

With the Vite dev server running, run: python tests/joseki_ritual_ui.py [URL]
Requires Python Playwright and its Chromium browser.
"""

import sys

from playwright.sync_api import expect, sync_playwright


def click_vertex(page, x, y):
    # Use the canvas renderer's grid geometry so clicks survive viewport changes.
    canvas = page.locator("canvas").first
    point = canvas.evaluate("""async (canvas, [x, y]) => {
        const { geom } = await import('/src/board/BoardView.ts');
        const grid = geom(canvas.clientWidth, 19, true, devicePixelRatio);
        return { x: grid.P[x], y: grid.P[y] };
    }""", [x, y])
    canvas.click(position=point)


def grades(page):
    return page.evaluate("""() => ({
        cards: JSON.parse(localStorage.getItem('masame.joseki')).cards,
        events: JSON.parse(localStorage.getItem('masame.journal')).events.filter(e => e.k === 'joseki')
    })""")


def run(url):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 950})
        # Two due positions from the bundled book. With symmetry 2 the first
        # has one accepted move (Q3 instead of Q17); the second has only tenuki.
        page.add_init_script("""(() => {
            const now = new Date();
            const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
            const previous = { s: 1, d: 4, reps: 1, lapses: 0, last: +now - 86400000 };
            localStorage.setItem('baduk.settings', JSON.stringify({
                lang: 'fr', langChosen: true, renderer: '2d', myRank: '10k', coords: true
            }));
            localStorage.setItem('masame.joseki', JSON.stringify({ v: 1, day, fresh: 10, cards: {
                '2zqeufijk9mld': { ...previous, due: 1 },
                '1ou10p3mtxb5d': { ...previous, due: 2 }
            } }));
        })()""")
        page.goto(url)
        page.get_by_text("Apprendre", exact=True).click()
        today = page.get_by_role("region", name="Aujourd’hui")
        expect(today).to_contain_text("2 à faire")
        page.evaluate("Math.random = () => 0.3")
        today.get_by_role("button", name="Commencer").click()
        trainer = page.get_by_role("region", name="Joseki", exact=True)
        expect(trainer.get_by_role("button", name="Tenuki")).to_be_enabled()
        click_vertex(page, 9, 9)
        expect(trainer.get_by_text("Joue Q3.", exact=True)).to_be_visible()
        first = grades(page)
        assert first["cards"]["2zqeufijk9mld"]["lapses"] == 1
        assert len(first["events"]) == 1 and not first["events"][0]["ok"]

        # The same wrong intersection is playable again after the retry. The
        # correction and persisted grade must match even across repeated tries.
        trainer.get_by_role("button", name="Réessayer").click()
        click_vertex(page, 9, 9)
        expect(trainer.get_by_text("Joue Q3.", exact=True)).to_be_visible()
        assert grades(page) == first
        trainer.get_by_role("button", name="Réessayer").click()
        click_vertex(page, 15, 16)  # Q3
        expect(page.get_by_text("Juste.", exact=True)).to_be_visible()
        assert grades(page) == first

        # Re-enter Today so the second due card starts even when the first
        # line has additional moves available after the corrected answer.
        page.get_by_role("button", name="Retour à la partie").click()
        page.get_by_text("Apprendre", exact=True).click()
        expect(today).to_contain_text("1 à faire")
        today.get_by_role("button", name="Continuer").click()
        click_vertex(page, 9, 9)
        expect(trainer.get_by_text("Joue ailleurs (tenuki).", exact=True)).to_be_visible()
        second = grades(page)
        assert second["cards"]["1ou10p3mtxb5d"]["lapses"] == 1
        assert len(second["events"]) == 2 and not second["events"][-1]["ok"]
        trainer.get_by_role("button", name="Réessayer").click()
        trainer.get_by_role("button", name="Tenuki").click()
        expect(page.get_by_text("Le tenuki a été joué ailleurs sur le goban.", exact=False)).to_be_visible()
        assert grades(page) == second
        page.get_by_role("button", name="Retour à la partie").click()
        page.get_by_text("Apprendre", exact=True).click()
        expect(today).to_contain_text("Le rituel du jour est accompli.")
        browser.close()


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173")
