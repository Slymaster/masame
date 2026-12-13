"""Exercise an isolated, local desktop WebView simulation over time. Manual run only.

Start a Vite dev server and use the Playwright environment of tests/interface_ui.py.
python tests/endurance_ui.py http://127.0.0.1:45281 new-log.jsonl [--seconds 60 --cycles 6]
The default is four hours. Output is created exclusively. No real engine or player profile.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

import interface_ui as ui

SCENES = [
    ('washitsu', 'Washitsu'),
    ('lanterne', 'Lanterne'),
    ('clair', 'Clair'),
    ('neige', 'Nuit de neige'),
    ('hanami', 'Hanami'),
    ('pluie', 'Pluie sur la véranda'),
]
FIXTURE = '(;FF[4]GM[1]SZ[9]CA[UTF-8]RU[Japanese]KM[6.5];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('url')
    ap.add_argument('output', type=Path)
    ap.add_argument('--seconds', type=int, default=14400, help='minimum duration after warmup')
    ap.add_argument('--cycles', type=int, default=48, help='number of measured rounds')
    ap.add_argument('--warmup', type=int, default=6, help='rounds for shader and texture warmup')
    ap.add_argument('--software', action='store_true', help='use SwiftShader for a software-only check')
    args = ap.parse_args()
    addr = urlsplit(args.url)
    if addr.hostname not in {'127.0.0.1', 'localhost', '::1'} or addr.scheme != 'http' or addr.username is not None:
        ap.error('Expected a local development server')
    if args.cycles < 1 or args.warmup < 0 or args.seconds < 0:
        ap.error('Invalid run size')
    ui.URL = args.url
    flags = ['--use-angle=metal'] if sys.platform == 'darwin' else []
    if args.software:
        flags = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
    with args.output.open('x', encoding='utf-8') as out, sync_playwright() as pw, pw.chromium.launch(args=flags) as browser:
        started = monotonic()
        def log(event, **data):
            record = dict(t=round(monotonic() - started, 3), event=event, **data)
            print(json.dumps(record, ensure_ascii=False), file=out, flush=True)

        page, errors = ui.launch(browser, record=FIXTURE, mode='3d', lang='fr', network=False,
                                commands={'set_menu_enabled':{'ok':None}, 'set_language':{'ok':None}})
        page.set_default_timeout(20000)
        page.on('crash', lambda *_: errors.append('crash'))
        page.on('console', lambda e: errors.append('webgl-context-limit') if 'Too many active WebGL' in e.text else None)
        page.on('request', lambda r: errors.append('external-request')
                if urlsplit(r.url).scheme in {'http', 'https'} and urlsplit(r.url).netloc != addr.netloc else None)
        client = page.context.new_cdp_session(page)
        manager = browser.new_browser_cdp_session()
        client.send('Performance.enable')
        params = manager.send('SystemInfo.getInfo')['gpu'].get('auxAttributes', {})
        log('start', browser=browser.version, renderer=params.get('glRenderer'), seconds=args.seconds,
            cycles=args.cycles, warmup=args.warmup, viewport=page.viewport_size)
        original = ui.board(page)
        assert len(original) == 9 and sum(abs(x) for line in original for x in line) == 6
        page.evaluate("""async () => {
          window.soakMeter = (await import('/src/studioMetrics.ts')).studioMeter
          window.lost = 0
          localStorage.setItem('masame.journal', JSON.stringify({v:1,events:[
            {t:+new Date(2025,4,2,12),k:'count',ok:true},
            {t:+new Date(2025,4,5,16),k:'exercise',ok:false},
            {t:+new Date(2025,4,6,19),k:'tsumego',ok:true}
          ]}))
          document.addEventListener('webglcontextlost', () => ++window.lost, true)
        }""")
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_function("!matchMedia('(prefers-reduced-motion: reduce)').matches")
        page.keyboard.press('m')  # mute the isolated profile
        tabs = page.locator('.workspaces button')
        views = page.locator('.card .camera-line .seg button')

        def ready():
            page.wait_for_function("""() => {
                const b = window.__badukView
                return document.querySelector('canvas[data-r="3d"]')?.style.opacity === '1' &&
                    b?.ready && !b.holding && !b.fade && b.decorOn === b.options.decor
            }""", timeout=90000)

        def wait_decor(code):
            page.wait_for_function("name=>window.__badukView?.options?.decor === name", arg=code)
            ready()

        def restored():
            assert ui.board(page) == original
            expect(page.locator('canvas')).to_have_count(1)
            expect(page.locator('dialog[open], .sheet')).to_have_count(0)
            assert not errors, errors[:3]
            assert not page.evaluate('window.lost')
            assert not page.evaluate("window.__badukMock.calls.some(c=>c.cmd==='engine_analyze')")

        def metrics(round_no, phase):
            # Only the disposable browser's own processes. RSS can include shared pages.
            # A GPU process's RSS is host memory, not the amount of video memory in use.
            js = {item['name']: item['value'] for item in client.send('Performance.getMetrics')['metrics']}
            memory = client.send('Memory.getDOMCounters')
            procs = [p for p in manager.send('SystemInfo.getProcessInfo')['processInfo'] if p['id']>0]
            rss = {}
            if procs and sys.platform in ('linux', 'darwin'):
                result = subprocess.run(['ps', '-p', ','.join(str(p['id']) for p in procs), '-o', 'pid=,rss='],
                                        capture_output=True, text=True, check=False)
                for row in result.stdout.splitlines():
                    pid, kb = row.split()
                    rss[int(pid)] = round(int(kb) / 1024, 2)
            by_type = {}
            for item in procs:
                k = item['type']
                acc = by_type.setdefault(k, {'rssMiB': None, 'cpuSeconds': 0, 'processes': 0})
                if item['id'] in rss:
                    acc['rssMiB'] = round((acc['rssMiB'] or 0) + rss[item['id']], 2)
                acc['cpuSeconds'] = round(acc['cpuSeconds'] + item['cpuTime'], 3)
                acc['processes'] += 1
            data = page.evaluate("""() => {
              const view = window.__badukView, s = window.soakMeter.snapshot(performance.now())
              return {mode:document.querySelector('canvas').dataset.r, scene:view.options?.decor,
                frame:s.frames, state:s.phase, pending:s.pending, errors:s.errors, lost:window.lost,
                elements:document.getElementsByTagName('*').length, memory:view.renderer?.info?.memory,
                programs:view.renderer?.info?.programs?.length, calls:window.__badukMock.calls.length}
            }""")
            log('sample', cycle=round_no, phase=phase, heapMiB=round(js['JSHeapUsedSize']/1048576,2),
                counters=memory, processes=by_type, **data)

        def scene(code, label):
            page.locator('.atelier .gallery').get_by_role('radio', name=label, exact=True).click()
            wait_decor(code)

        def run_cycle(i, leave_3d):
            tick = monotonic()
            views.last.click()
            page.wait_for_function("window.__badukView?.options?.camera === 'contemplation'",timeout=90000)
            ready()
            page.locator('.open-atelier').click()
            scene(*SCENES[i % len(SCENES)])
            page.get_by_role('button', name='Plan large', exact=True).click()
            page.get_by_role('button', name='Tourner à droite', exact=True).click()
            page.wait_for_function("window.__badukView.cameraPose().yaw > 0")
            ready()
            metrics(i, 'decor')
            scene('atelier', 'Atelier')
            page.keyboard.press('Escape')
            page.keyboard.press('q')
            page.wait_for_function('window.__badukState.frameOnly && !window.__badukState.interactive')
            page.keyboard.press('Escape')
            page.keyboard.press('r')
            page.wait_for_function('window.__badukView.cameraPose().yaw === 0')
            views.nth(1).click()
            ready()
            restored()
            tabs.nth(2).click()
            ui.point(page, 3, 4)
            ui.point(page, 4, 3)
            page.locator('.compare-together').click()
            both = page.locator('dialog.parallel')
            expect(both.locator('canvas')).to_have_count(2)
            both.locator('.parallel-boards').focus()
            page.keyboard.press('ArrowLeft')
            page.keyboard.press('ArrowDown')
            expect(both.locator('output')).to_contain_text('B · Blanc · 1 liberté')
            page.keyboard.press('Escape')
            page.locator('.explore-actions button').first.click()
            slider = page.locator('.tl input[type=range]')
            expect(slider).to_have_value('7')
            # Exploring A advances only the working draft. Return the draft to the
            # initial position so the next comparison starts with D5 vacant.
            page.locator('.study-turn .to-start').click()
            expect(slider).to_have_value('6')
            expect(slider).to_be_focused()
            assert ui.board(page) == original
            tabs.first.click()
            restored()
            views.first.click()
            page.locator('canvas[data-r="2d"]').wait_for()
            tabs.nth(1).click()
            expect(page.locator('.folio textarea')).to_be_visible()
            tabs.first.click()
            restored()
            page.locator('.doors button').nth(1).click()
            expect(page.locator('.sheet .first-route')).to_be_visible()
            filters = page.locator('.sheet header .seg button')
            filters.last.click()
            log_area = page.locator('.practice-log')
            expect(log_area.locator('tbody tr')).to_have_count(2)
            log_area.locator('.week-days button').last.click()
            expect(log_area.locator('tbody tr')).to_have_count(1)
            log_area.locator('.week-range button').first.click()
            expect(log_area.locator('tbody tr')).to_contain_text('Comptage')
            filters.first.click()
            page.keyboard.press('Escape')
            restored()
            if leave_3d:
                views.nth(1).click()
                ready()
            page.mouse.move(2,2)
            page.wait_for_function("""() => {
              const s = window.soakMeter.snapshot(performance.now())
              return s.phase === 'still' && s.renderer === document.querySelector('canvas').dataset.r.toUpperCase()
            }""")
            page.wait_for_timeout(1200)
            restored()
            # Discard test-harness history so it does not create artificial heap growth.
            page.evaluate('window.__badukMock.calls.length = 0')
            metrics(i, 'rest')
            log('cycle', cycle=i, elapsed=round(monotonic()-tick,3), scene=SCENES[i%len(SCENES)][0])
            print(f'cycle {i} • {SCENES[i%len(SCENES)][0]} • {monotonic()-tick:.2f} s', flush=True)

        def wait_until(deadline):
            while (left := deadline-monotonic()) > 0:
                page.wait_for_timeout(max(1, min(20000, math.ceil(1000*left))))
                assert not errors, errors[:3]

        # Compare retained memory at the two boundaries. Do not force GC during the run.
        try:
            ready()
            restored()
            for i in range(-args.warmup,0):
                run_cycle(i, i%2 == 0)
            client.send('HeapProfiler.collectGarbage')
            metrics(-1,'baseline')
            timed = monotonic()
            log('measured')
            for i in range(args.cycles):
                run_cycle(i, i%2 == 0)
                wait_until(timed + (i+1)*args.seconds/args.cycles)
                restored()
                metrics(i, 'after-rest')
            client.send('HeapProfiler.collectGarbage')
            metrics(args.cycles - 1,'end')
            log('success', elapsed=round(monotonic()-timed,3), errors=len(errors))
        except Exception as exc:
            log('failure', error=type(exc).__name__, page_errors=len(errors))
            raise
        finally:
            page.close()


if __name__ == '__main__':
    main()
