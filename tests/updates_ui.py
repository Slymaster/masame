"""Desktop update journeys with an isolated browser and the development Tauri bridge."""
import json
import sys

from playwright.sync_api import expect, sync_playwright

URL = next((v for v in sys.argv[1:] if v.startswith("http")), "http://127.0.0.1:1420")


def open_settings(browser, checks, installs=None, automatic=False, lang="en", cancel=None):
    page = browser.new_page(viewport={"width": 1024, "height": 680}, reduced_motion="reduce")
    page.set_default_timeout(5000)
    settings = {"renderer": "2d", "opponent": "human", "autoUpdate": automatic, "lang": lang, "langChosen": True}
    commands = {"plugin:app|version": {"ok": "1.0.0"}, "update_check": checks,
                "update_install": installs or {"ok": None}, "open_link": {"ok": None},
                "library_current_read": {"ok": None}, "library_list": {"ok": []},
                "networks_state": {"ok": {"active": None, "installed": []}}, "engine_status": {"ok": {"state": "idle"}}}
    commands["update_cancel"] = cancel or {"ok": False}
    page.add_init_script("localStorage.setItem('baduk.settings'," + json.dumps(json.dumps(settings)) + ");"
                         "sessionStorage.setItem('baduk.devMock'," + json.dumps(json.dumps({"commands": commands})) + ");")
    page.goto(URL)
    page.locator(".doors button").last.click()
    panel = page.get_by_role("region", name="Mises à jour" if lang == "fr" else "Updates")
    expect(panel).to_contain_text("Masame 1.0.0")
    return page, panel


def calls(page, cmd):
    return page.evaluate("cmd => window.__badukMock.calls.filter(c => c.cmd === cmd).map(c => c.args)", cmd)


def exercise(browser):
    # No silent check when opted out. An interrupted check and a failed installation stay in the app.
    good = {"ok": {"version": "1.1.0", "install": True, "systemPackage": None}}
    page, panel = open_settings(browser, [{"err": {"code": "update_check"}}, good],
                                [{"err": {"code": "update_failed"}}, {"ok": None, "delay": 5000}])
    assert not calls(page, "update_check")
    panel.get_by_text("Check for updates", exact=True).click()
    panel.get_by_text("Try again").click()
    expect(panel).to_contain_text("Masame 1.1.0 is available")
    assert len(calls(page, "update_check")) == 2 and not calls(page, "update_install")
    button = panel.get_by_text("Install and restart")
    button.click()
    expect(panel).to_contain_text("Couldn’t install")
    button.click()
    dialog = page.get_by_role("dialog", name="Updating Masame")
    bar = dialog.get_by_role("progressbar")
    stop = dialog.get_by_role("button", name="Cancel download")
    expect(stop).to_be_disabled()
    page.keyboard.press("Escape")
    assert not calls(page, "update_cancel")
    expect(dialog).to_be_visible()
    expect(dialog.locator(".seal svg")).to_be_visible()
    expect(bar).to_be_visible()
    assert bar.get_attribute("aria-valuenow") is None
    page.evaluate("window.__badukMock.emit('update-progress', {received: 5000000, total: 10000000})")
    expect(stop).to_be_enabled()
    expect(dialog).to_contain_text("5 MB / 10 MB")
    expect(bar).to_have_attribute("aria-valuenow", "50")
    assert abs(bar.evaluate("e=>e.firstElementChild.getBoundingClientRect().width/e.getBoundingClientRect().width") - 0.5) < 0.01
    page.evaluate("window.__badukMock.emit('update-progress', {received: 10000000, total: 10000000})")
    expect(bar).to_have_attribute("aria-valuenow", "100")
    expect(dialog.locator("[aria-current=step]")).to_contain_text("Download")
    page.evaluate("window.__badukMock.emit('update-verifying')")
    expect(dialog).to_contain_text("Verifying the signature")
    expect(dialog.locator("[aria-current=step]")).to_contain_text("Verify")
    expect(stop).to_have_count(0)
    page.keyboard.press("Escape")
    expect(dialog).to_be_visible()
    page.evaluate("window.__badukMock.emit('update-installing')")
    expect(dialog).to_contain_text("Installing the update")
    expect(dialog.locator("[aria-current=step]")).to_contain_text("Install")
    page.keyboard.press("Escape")
    expect(dialog).to_be_visible()
    assert not calls(page, "update_cancel")
    expect(button).to_have_count(0)
    assert len(calls(page, "update_install")) == 2 and not calls(page, "open_link")
    page.close()

    # Keep the installer pending until the native command confirms the outcome.
    page, panel = open_settings(browser, good, cancel=[{"ok": False}, {"ok": True}])
    page.evaluate("""() => {
        const bridge = window.__TAURI_INTERNALS__, invoke = bridge.invoke
        bridge.invoke = async (cmd, args) => {
            const result = await invoke(cmd, args)
            return cmd === 'update_install'
              ? new Promise((_, reject) => { window.cancelled = () => reject({code: 'update_cancelled'}) })
              : result
        }
    }""")
    panel.get_by_text("Check for updates", exact=True).click()
    install = panel.get_by_text("Install and restart")
    install.click()
    dialog = page.get_by_role("dialog", name="Updating Masame")
    expect(dialog).to_be_visible()
    page.wait_for_function("!!window.cancelled")
    page.evaluate("window.__badukMock.emit('update-progress', {received: 0, total: null})")
    stop = dialog.get_by_role("button", name="Cancel download")
    stop.click()
    expect(dialog.get_by_role("alert")).to_contain_text("could not confirm")
    expect(stop).to_be_enabled()
    page.keyboard.press("Escape")
    expect(dialog).to_contain_text("Cancelling")
    expect(stop).to_be_disabled()
    page.keyboard.press("Escape")
    page.wait_for_function("window.__badukMock.calls.filter(c => c.cmd === 'update_cancel').length >= 2")
    assert len(calls(page, "update_cancel")) == 2
    page.evaluate("window.cancelled()")
    expect(dialog).to_have_count(0)
    expect(panel).to_contain_text("Installation cancelled")
    expect(install).to_be_focused()
    expect(panel.get_by_text("GitHub", exact=False)).to_have_count(0)
    page.evaluate("window.__badukMock.emit('update-installing')")
    expect(dialog).to_have_count(0)
    page.keyboard.press("Enter")
    expect(dialog).to_be_visible()
    page.wait_for_function("window.__badukMock.calls.filter(c => c.cmd === 'update_install').length === 2")
    assert len(calls(page, "update_install")) == 2 and not calls(page, "open_link")
    page.close()

    for ext in ("deb", "rpm"):
        page, panel = open_settings(browser, {"ok": {**good["ok"], "systemPackage": ext}},
                                    [{"err": {"code": "update_cancelled"}}, {"ok": None, "delay": 5000}],
                                    automatic=True, lang="fr")
        expect(panel).to_contain_text("paquet ." + ext)
        assert len(calls(page, "update_check")) == 1 and not calls(page, "update_install")
        button = panel.get_by_text("Installer et redémarrer")
        button.click()
        expect(panel).to_contain_text("Installation annulée")
        expect(panel.get_by_text("GitHub", exact=False)).to_have_count(0)
        button.click()
        expect(page.get_by_role("dialog", name="Mise à jour de Masame").get_by_role("progressbar")).to_be_visible()
        page.wait_for_function("window.__badukMock.calls.filter(c => c.cmd === 'update_install').length === 2")
        assert len(calls(page, "update_install")) == 2 and not calls(page, "open_link")
        page.close()

    page, panel = open_settings(browser, [{"ok": {"version": "1.1.0", "install": False}}, {"ok": None}])
    panel.get_by_text("Check for updates", exact=True).click()
    expect(panel).to_contain_text("No signed update")
    expect(panel.get_by_text("Install and restart")).to_have_count(0)
    assert not calls(page, "open_link")
    panel.get_by_text("Download manually on GitHub", exact=False).click()
    page.wait_for_function("window.__badukMock.calls.some(c => c.cmd === 'open_link')")
    assert calls(page, "open_link") == [{"which": "releases"}]
    panel.get_by_text("Check for updates", exact=True).click()
    expect(panel).to_contain_text("Masame 1.0.0 is up to date")
    assert not calls(page, "update_install")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        engine = pw.webkit if "--webkit" in sys.argv else pw.chromium
        with engine.launch() as browser:
            exercise(browser)
        print(engine.name, "desktop update journeys passed")
