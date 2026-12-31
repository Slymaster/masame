"""Deterministic online rooms and native assistance gate. All replies are local fixtures.
uv run --with playwright python tests/online_rooms_ui.py http://127.0.0.1:1420
"""
from interface_ui import expect, launch, sync_playwright


def check(browser, mobile):
    table = {"id": 42, "size": 9, "blackRank": "3d", "whiteRank": "2d", "moves": 4}
    rows = [[0] * 9 for _ in range(9)]
    rows[4][4] = 1
    users = {"black": {"name": "North"}, "white": {"name": "South", "flags": "cr"}}
    joined = {"type": "GAME_JOIN", "gameSummary": {"players": users, "size": 9, "gameType": "free"},
              "channelId": 25, "actions": [{"action": "MOVE", "user": users["black"]}]}
    update = {"type": "GAME_UPDATE", "channelId": 25, "sgfEvents": [
        {"type": "CHILD_ADDED", "nodeId": 0, "childNodeId": 1},
        {"type": "PROP_ADDED", "nodeId": 1, "prop": {"name": "MOVE", "color": "black", "loc": {"x": 4, "y": 4}}},
        {"type": "ACTIVATED", "nodeId": 1},
    ]}
    page, errors = launch(browser, record=None, network=False, mobile=mobile, commands={
        "pandanet_list": {"ok": [table]}, "pandanet_close": {"ok": None},
        "pandanet_watch": {"ok": {"rows": rows}}, "pandanet_next": {"ok": None, "delay": 500},
        "kgs_login": {"ok": None}, "kgs_close": {"ok": None}, "kgs_play": {"ok": None},
    })
    page.set_default_timeout(30000)
    page.evaluate("""() => {
      window.inbox = []
      const api = window.__TAURI_INTERNALS__, invoke = api.invoke
      api.invoke = (cmd,args) => cmd === 'kgs_poll' ? new Promise(resolve => window.inbox.push(resolve)) : invoke(cmd,args)
    }""")

    def feed(*messages):
        page.wait_for_function("window.inbox.length===1")
        page.evaluate("messages => window.inbox.shift()(messages)", list(messages))

    room = page.locator(".online-room")
    choices = page.locator(".server-choices button")

    def check_surfaces(canvas):
        colors = set()
        for key in ("washi", "prune", "celadon", "laque", "brume", "indigo"):
            room.locator("header select").select_option(key)
            page.wait_for_function("key => document.documentElement.dataset.theme===key", arg=key)
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
            colors.add(canvas.evaluate("c => c.getContext('2d').getImageData(c.width*.35,c.height*.35,1,1).data.join()"))
        assert len(colors) == 6, colors

    def gate(blocked):
        page.wait_for_function("""blocked => window.__badukMock.calls.filter(c =>
            c.cmd === 'ogs_assistance').at(-1)?.args.blocked === blocked""", arg=blocked)

    def leave():
        room.locator("header button").last.click()
        room.locator(".room-confirm button").first.click()
        expect(room).to_be_visible()
        gate(True)
        room.locator("header button").last.click()
        room.locator(".room-confirm button").last.click()
        expect(room).to_have_count(0)
        gate(False)

    def last_command(kind):
        page.wait_for_function("k=>window.__badukMock.calls.filter(c=>c.cmd==='kgs_play').at(-1)?.args.command.kind===k",arg=kind)
        return page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='kgs_play').at(-1)?.args.command")

    page.locator(".doors .door").first.click()
    choices.first.click()
    gate(True)
    expect(room.locator("iframe")).to_have_count(0)
    if mobile:
        expect(room.locator("header strong")).to_be_focused()
    # Synthetic values in the fake bridge, never an account.
    room.locator("input[name=account]").fill("North")
    room.locator("input[type=password]").fill("fixture")
    room.locator("button[type=submit]").click()
    expect(room.locator("input[type=password]")).to_have_value("")
    feed({"type": "LOGIN_SUCCESS", "name": "North"})
    room.get_by_role("button", name="Find an opponent").click()
    assert last_command("match") == {"kind": "match", "robot": True, "rank": "15k"}
    feed({"type": "AUTOMATCH_STATUS", "enabled": True}, joined)
    canvas = room.locator(".kgs-board canvas")
    expect(canvas).to_be_visible()
    side = room.locator(".kgs-match aside")
    assert mobile or side.bounding_box()["x"] > canvas.bounding_box()["x"]
    check_surfaces(canvas)
    if mobile:
        canvas.tap()
        assert last_command("match")["kind"] == "match"
        canvas.tap()
    else:
        canvas.click()
    assert last_command("stone") == {"kind": "stone", "game": 25, "x": 4, "y": 4}
    expect(side).to_contain_text("Waiting for KGS")
    feed(update)
    expect(side).to_contain_text("E5")
    feed({"type": "GAME_STATE", "channelId": 25, "actions": [{"action": "MOVE", "user": "North"}]})
    room.get_by_role("button", name="Pass", exact=True).click()
    assert last_command("pass") == {"kind": "pass", "game": 25}
    feed({"type": "GAME_STATE", "channelId": 25, "actions": [{"action": "SCORE", "user": "North"}], "doneId": 2})
    side.locator(".primary").click()
    assert last_command("score") == {"kind": "score", "game": 25, "done": 2}
    feed({"type": "GAME_OVER", "channelId": 25, "score": "W+RESIGN"})
    expect(side).to_contain_text("W+RESIGN")
    leave()
    page.wait_for_function("window.__badukMock.calls.filter(c=>c.cmd==='kgs_close').length===1")
    choices.last.click()
    gate(True)
    expect(room.locator("input[type=password],iframe")).to_have_count(0)
    room.get_by_role("button", name="Live games").click()
    expect(room.locator(".igs-table")).to_contain_text("42")
    room.locator(".igs-table").click()
    watching = room.locator(".igs-board canvas")
    expect(watching).to_be_visible()
    check_surfaces(watching)
    if not mobile:
        board = watching.bounding_box()
        assert room.locator(".igs-toolbar").first.bounding_box()["x"] >= board["x"] + board["width"] - 1
    assert page.evaluate("window.__badukMock.calls.filter(c=>c.cmd==='pandanet_watch').length") == 1
    leave()
    page.wait_for_function("""() => {
        const calls = window.__badukMock.calls
        const id = calls.find(c=>c.cmd==='pandanet_list')?.args.owner
        return id && calls.some(c=>c.cmd==='pandanet_close' && c.args.owner===id)
    }""")
    assert not page.evaluate("window.__badukMock.calls.some(c => ['pandanet_open','open_link','engine_analyze'].includes(c.cmd))")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for driver, mobile in [(p.chromium, False), (p.webkit, True), (p.chromium, "android")]:
            with driver.launch() as browser:
                check(browser, mobile)
                print(driver.name, mobile, "passed", flush=True)
