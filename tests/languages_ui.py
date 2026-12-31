"""Change the interface language on the running app and check persistence.
Start Vite, then run uv run --with playwright python tests/languages_ui.py http://127.0.0.1:1473
"""
from interface_ui import expect, finish, launch, sync_playwright

LOCALES = (
    ("ko", "한국어", "언어", "KGS 사용자 이름"),
    ("ja", "日本語", "言語", "KGS ユーザー名"),
    ("it", "Italiano", "Lingua", "Nome utente KGS"),
    ("de", "Deutsch", "Sprache", "KGS-Benutzername"),
)


def check(browser, mobile):
    page, errors = launch(browser, lang="fr", network=False, mobile=mobile)
    page.set_default_timeout(45000)
    for locale, label, heading, account in LOCALES:
        page.locator(".doors .door").last.click()
        picker = page.locator(".language-picker")
        choices = picker.get_by_role("radio")
        expect(choices).to_have_count(9)
        change = picker.get_by_role("radio", name=label, exact=True)
        change.click()
        expect(change).to_be_checked()
        expect(picker.locator("span").first).to_have_text(heading)
        expect(page.locator("html")).to_have_attribute("lang", locale)
        assert picker.evaluate("p => p.scrollWidth <= p.clientWidth + 1"), (locale, mobile)
        page.wait_for_function("lang => JSON.parse(localStorage.getItem('baduk.settings')).lang === lang", arg=locale)
        page.reload()
        expect(page.locator("html")).to_have_attribute("lang", locale)
        page.locator(".doors .door").first.click()
        page.locator(".server-choices button").first.click()
        room = page.locator(".online-room")
        expect(room.get_by_label(account, exact=True)).to_be_visible()
        assert room.evaluate("e=>e.scrollWidth <= e.clientWidth + 1")
        page.reload()
        print(mobile or 'desktop', locale, 'passed', flush=True)
    finish(page, errors)


if __name__ == "__main__":
    with sync_playwright() as p:
        for driver, mobile in [(p.chromium, False), (p.webkit, "iphone"), (p.chromium, "android")]:
            with driver.launch() as browser:
                check(browser, mobile)
