"""Linux PR and release-branch smoke test. Two throwaway builds, an isolated home, no release credentials."""
import filecmp
import http.server
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

from test_updater_manifest import temporary_signer
from updater_manifest import CLI, ROOT, package, sign

BEFORE = "1.0.901"
AFTER = "1.0.902"


def build(temp, endpoint, public, version, destination):
    # Neither the production dist nor the repository's Tauri configuration is edited.
    config = {
        "version": version, "identifier": "org.masame.appimagetest",
        "build": {"beforeBuildCommand": "", "frontendDist": str(temp / "dist")},
        "bundle": {"createUpdaterArtifacts": False, "fileAssociations": []},
        "plugins": {"updater": {"pubkey": public, "endpoints": [endpoint + "/{{current_version}}"],
                                "dangerousInsecureTransportProtocol": True}},
    }
    path = temp / "config.json"
    path.write_text(json.dumps(config))
    subprocess.run(["node", CLI, "build", "--ci", "--bundles", "appimage,deb,rpm", "--config", path],
                   cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    folder = ROOT / "src-tauri/target/release/bundle"
    shutil.move(package(folder / "appimage", f"*_{version}_*.AppImage"), destination)
    for ext in ("deb", "rpm"):
        shutil.move(package(folder / ext, f"*{version}*.{ext}"), temp / f"{version}.{ext}")


class Request(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        run = self.server
        if self.path == "/" + BEFORE and not run.steps:
            run.steps.append("check")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(run.manifest)))
            self.end_headers()
            self.wfile.write(run.manifest)
        elif self.path == "/" + run.payload.name and run.steps in (["check"], ["check", "partial"]):
            first = len(run.steps) == 1
            run.steps.append("partial" if first else "retry")
            self.send_response(200)
            self.send_header("Content-Length", str(run.payload.stat().st_size))
            self.end_headers()
            with run.payload.open("rb") as data:
                if first:
                    # The first attempt cannot complete. Only the cancel control can unlock retry.
                    for _ in range(4):
                        self.wfile.write(data.read(1024 * 1024))
                        time.sleep(.3)
                    run.progress.set()
                    run.finished.wait(100)
                else:
                    shutil.copyfileobj(data, self.wfile)
        elif self.path == "/" + AFTER and run.steps == ["check", "partial", "retry"]:
            run.steps.append("restart")
            self.send_response(204)
            self.end_headers()
            run.finished.set()
        else:
            self.send_error(404)


def exercise(temp, server, original, report):
    # All paths (including WebKit's website data) belong to this one invocation.
    home = temp / "home"
    home.mkdir(mode=0o700)
    env = {k: os.environ[k] for k in ("PATH", "DISPLAY", "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS") if k in os.environ}
    env.update(HOME=str(home), TMPDIR=str(temp), XDG_RUNTIME_DIR=str(home), LANG="C.UTF-8",
               APPIMAGE_EXTRACT_AND_RUN="1", WEBKIT_DISABLE_DMABUF_RENDERER="1")
    server.steps = []
    server.progress = threading.Event()
    server.finished = threading.Event()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    app = subprocess.Popen([original], cwd=home, env=env, start_new_session=True)
    try:
        if not server.progress.wait(60):
            raise RuntimeError(f"no progress, app status {app.poll()}, steps {server.steps}")
        subprocess.run(["import", "-window", "root", report / "transfer.png"], check=True, timeout=10)
        if not server.finished.wait(90):
            raise RuntimeError(f"no relaunch, app status {app.poll()}, steps {server.steps}")
        if not filecmp.cmp(original, server.payload, shallow=False) or not os.access(original, os.X_OK):
            raise RuntimeError("installed image differs or is not executable")
        print("AppImage: progress, cancellation, retry, signed replacement, relaunch and both annotated study and offline initiation record passed")
    finally:
        server.finished.set()
        server.shutdown()
        try:
            os.killpg(app.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        app.wait(timeout=15)


def smoke(temp, report):
    dist = temp / "dist"
    shutil.copytree(ROOT / "dist", dist)
    html = dist / "index.html"
    tag = '<script type="module" src="/check-appimage.js"></script>'
    html.write_text(html.read_text().replace("<title>", tag + "<title>", 1))
    checks = ["check-installed-study.js", "check-installed-initiation.js", "check-appimage.js"]
    (dist / "check-appimage.js").write_text("\n".join(
        (ROOT / "scripts" / name).read_text(encoding="utf-8") for name in checks), encoding="utf-8")
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Request) as server:
        base = f"http://127.0.0.1:{server.server_port}"
        public, signer = temporary_signer(temp)
        original = temp / "Masame test.AppImage"
        server.payload = temp / "Masame.AppImage"
        build(temp, base, public, BEFORE, original)
        build(temp, base, public, AFTER, server.payload)
        sign(server.payload, AFTER, signer)
        signer.clear()
        entry = {"url": base + "/" + server.payload.name,
                 "signature": Path(str(server.payload) + ".sig").read_text().strip()}
        server.manifest = json.dumps({"version": AFTER, "platforms": {"linux-x86_64-appimage": entry}}).encode()
        exercise(temp, server, original, report)
    # Only the two package managers run with a namespace-local uid 0, never the application.
    subprocess.run(["unshare", "--user", "--map-root-user", sys.executable, "-IB",
                    ROOT / "scripts/test_package_upgrade.py", BEFORE, AFTER], check=True, cwd=temp, timeout=180,
                   env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "HOME": str(temp), "LANG": "C.UTF-8"})


if __name__ == "__main__":
    event = os.environ.get("GITHUB_EVENT_NAME")
    allow = event == "pull_request" or (event == "push" and os.environ.get("GITHUB_REF", "").startswith("refs/heads/codex/masame-v"))
    if (sys.platform != "linux" or os.geteuid() == 0 or not allow
            or any(name.startswith("TAURI_SIGNING_") for name in os.environ)):
        raise SystemExit("Requires an unprivileged Linux PR or release-branch runner without signing credentials")
    output = Path(os.environ["RUNNER_TEMP"]) / "masame-appimage-test"
    output.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory() as directory:
        smoke(Path(directory), output)
