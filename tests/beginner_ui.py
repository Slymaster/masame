"""Offline beginner, local scoring and UI language checks against Vite with isolated storage."""
import sys
from playwright.sync_api import expect, sync_playwright
from interface_ui import board, finish, fits, launch
from workspaces_ui import point


def stone(page, x, y, mobile):
    if not mobile:
        point(page, x, y)
        return
    canvas = page.locator('canvas')
    cells = canvas.evaluate("""async c => {
        const {geom}=await import('/src/board/BoardView.ts')
        return geom(c.clientWidth,window.__badukState.signMap.length,true,devicePixelRatio).P
    }""")
    for _ in range(2):
        canvas.tap(position={'x': cells[x], 'y': cells[y]})


def beginner(browser, lang, mobile, mode='2d'):
    page, errors = launch(browser, lang=lang, network=False, mobile=mobile, strict=True, mode=mode)
    page.set_default_timeout(20000)
    if mode == '3d':
        page.wait_for_function("""document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1'""", timeout=90000)
    if mobile:
        page.set_viewport_size({'width': 320, 'height': 568})
    original = board(page)
    page.locator('.doors button').nth(1).click()
    page.locator('.begin-study').click()
    expect(page.locator('.first-steps h2')).to_have_text({'es': 'Tu primera piedra', 'pt': 'Sua primeira pedra', 'fr': 'La première pierre', 'en': 'Your first stone'}[lang])
    page.wait_for_function('window.__badukState.signMap.length === 9 && window.__badukState.marks?.length === 1')
    stone(page, 3, 5, mobile)
    expect(page.locator('.lesson-group li')).to_have_count(4)
    page.locator('.acts .ink-action' if mobile else '.first-steps .ink-action').click()
    expect(page.locator('.first-steps h2')).to_have_text({'es':'Libertades', 'pt':'Liberdades', 'fr':'Les libertés', 'en':'Liberties'}[lang])
    page.locator('.acts .act').first.click()
    assert board(page) == original
    page.locator('.doors button').nth(1).click()
    page.locator('.deck-row').filter(has_text='5 × 5').click()
    panel = page.locator('.capture-lesson')
    expect(panel).to_be_visible()
    assert len(board(page)) == 5
    start = page.locator('canvas').bounding_box()
    for turn in range(14):
        panel.locator('button[aria-pressed]').click()
        page.wait_for_function('window.__badukState.marks?.length===1')
        x, y = page.evaluate('window.__badukState.marks[0].v')
        stone(page, x, y, mobile)
        page.wait_for_function('!window.__badukState.marks?.length')
        fits(page, '.first-steps, .lesson-group, .lesson-nav, .lesson-text, .door')
        if mobile:
            assert page.locator('canvas').bounding_box() == start
        if panel.locator('.ink-action').count():
            break
    expect(panel.locator('.ink-action')).to_be_visible()
    assert page.evaluate('window.__badukState.captures.black') > 0
    panel.locator('.folio-row button').last.click()
    expect(panel.locator('[aria-pressed]')).to_be_visible()
    page.locator('.acts .act').first.click()
    assert board(page) == original
    assert page.evaluate("localStorage.getItem('masame.firstSteps')") == '1'
    assert not page.evaluate("window.__badukMock.calls.some(c=>['engine_analyze','library_write','network_download'].includes(c.cmd))")
    finish(page, errors)


def rules_and_languages(browser, mobile):
    page, errors = launch(browser, record=None, network=False, strict=True, mobile=mobile)
    page.set_default_timeout(20000)
    for language, code, door in [('简体中文','zh-CN','学习'), ('Português','pt-BR','Aprender'), ('Español','es-419','Aprender')]:
        page.locator('.doors button').last.click()
        page.get_by_role('radio', name=language).click()
        expect(page.locator('html')).to_have_attribute('lang', code)
        fits(page, '.sheet, .language-picker, .language-picker button, .door')
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang', code)
        expect(page.locator('.doors button').nth(1)).to_contain_text(door)
    page.locator('.doors button').first.click()
    page.get_by_role('radio', name='9×9', exact=True).click()
    page.locator('.sheet .opts > .seg').nth(1).locator('button').first.click()
    rules = page.locator('.rule-options')
    expect(rules.locator('output')).to_have_text('6,5')
    rules.get_by_role('radio', name='AGA').click()
    expect(rules.locator('output')).to_have_text('7,5')
    rules.locator('.step button').first.click()
    expect(rules.locator('output')).to_have_text('7')
    rules.get_by_role('radio', name='Chinas').click()
    expect(rules.locator('output')).to_have_text('7')
    rules.locator('.link').click()
    expect(rules.locator('output')).to_have_text('7,5')
    page.get_by_role('button', name='Empezar', exact=True).click()
    expect(page.locator('.meta > span')).to_contain_text('7,5')
    expect(page.locator('.meta > span')).to_contain_text('chinas')
    stone(page, 2, 5, mobile)
    stone(page, 6, 3, mobile)
    for _ in range(2):
        page.locator('.acts button').first.click()
    expect(page.locator('.pc.b .sub')).to_contain_text('1 piedra')
    expect(page.locator('.pc.w .state')).to_contain_text('8,5')
    page.locator('.acts .accent').first.click()
    expect(page.locator('.pc.w .sub')).to_contain_text('8,5')
    assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")
    finish(page, errors)


if __name__ == '__main__':
    with sync_playwright() as p:
        driver = p.webkit if '--webkit' in sys.argv else p.chromium
        with driver.launch(args=[] if driver == p.webkit else ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']) as browser:
            if '--3d' in sys.argv:
                beginner(browser, 'fr', False, '3d')
            else:
                for lang, mobile in [('fr', False), ('en', True), ('es', False), ('pt', True)]:
                    beginner(browser, lang, mobile)
                    print(driver.name, lang, 'beginner passed', flush=True)
                for mobile in [False, True]:
                    rules_and_languages(browser, mobile)
                    print(driver.name, 'mobile' if mobile else 'desktop', 'languages and scoring passed', flush=True)
