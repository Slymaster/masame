"""Offline release rehearsal using only a disposable signing key held in memory.

From the checkout, run python3 scripts/test_updater_manifest.py [path/to/bundle].
Requires the frozen Tauri CLI and minisign. No keys or output files survive the run.
"""
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from updater_manifest import CLI, ROOT, manifest, package, sign, sign_linux


def temporary_signer(temp):
    # Do not inherit any credentials. Capture both streams, including on a CLI failure.
    env = {"PATH": os.environ["PATH"], "HOME": str(temp), "CI": "true"}
    output = subprocess.run(["node", CLI, "signer", "generate", "--ci"], env=env, stdin=subprocess.DEVNULL,
                            capture_output=True, check=True).stdout
    keys = {}
    for line in output.splitlines():
        try:
            raw = base64.b64decode(line.strip(), validate=True)
        except ValueError:
            continue
        if raw.startswith(b"untrusted comment:"):
            keys["public" if b"public key" in raw.splitlines()[0] else "private"] = line.strip().decode("ascii")
    if len(keys) != 2:
        raise ValueError("could not obtain temporary signing keys")
    env.update(TAURI_SIGNING_PRIVATE_KEY=keys["private"], TAURI_SIGNING_PRIVATE_KEY_PASSWORD="")
    return keys["public"], env


def rehearse(temp, bundle):
    public, env = temporary_signer(temp)
    version = json.loads((ROOT / "src-tauri/tauri.conf.json").read_text())["version"]
    expected = {
        "darwin-aarch64": "Masame_aarch64.app.tar.gz", "darwin-x86_64": "Masame_x64.app.tar.gz",
        "windows-x86_64": "Masame-setup.exe", "linux-x86_64-appimage": "Masame.AppImage",
        "linux-x86_64-deb": "Masame_amd64.deb", "linux-x86_64-rpm": "Masame.x86_64.rpm",
    }
    for target, name in expected.items():
        ext = name.split(".")[-1].lower()
        folder = temp / ext if ext in ("deb", "rpm") else temp
        folder.mkdir(exist_ok=True)
        file = folder / name
        if bundle and target.startswith("linux-"):
            source = package(bundle / ext, "*" + file.suffix)
            file = folder / source.name
            expected[target] = file.name
            shutil.copyfile(source, file)
        else:
            file.write_bytes(target.encode())
        if ext not in ("deb", "rpm"):
            sign(file, version, env)
    sign_linux(temp, version, env)
    # The existing signatures must be preserved, even if no signer can be started.
    sign_linux(temp, version, {"PATH": ""})
    for ext in ("deb", "rpm"):
        for file in (temp / ext).iterdir():
            file.rename(temp / file.name)

    def verify():
        return manifest(temp, public, version, "test/masame", "v" + version)

    expected["linux-x86_64"] = expected["linux-x86_64-appimage"]
    result = verify()
    assert set(result["platforms"]) == set(expected)
    for target, name in expected.items():
        assert result["platforms"][target] == {
            "signature": (temp / (name + ".sig")).read_text().strip(),
            "url": f"https://github.com/test/masame/releases/download/v{version}/{name}",
        }

    def reject(reason):
        try:
            verify()
        except ValueError as error:
            assert reason in str(error)
        else:
            raise AssertionError("invalid update accepted")

    rpm = temp / expected["linux-x86_64-rpm"]
    # A renamed RPM still has a valid signature over its bytes but the trusted
    # filename must match the URL in the manifest.
    other = temp / "renamed.rpm"
    for before, after in ((rpm, other), (other, rpm)):
        before.rename(after)
        Path(str(before) + ".sig").rename(Path(str(after) + ".sig"))
        if after == other:
            reject("signed filename mismatch")
    with rpm.open("ab") as f:
        f.write(b"changed")
    reject("signature verification failed")
    sign(rpm, version + "-wrong", env)
    reject("not signed for")
    (temp / (rpm.name + ".sig")).unlink()
    reject("signature missing")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        rehearse(Path(tmp), Path(sys.argv[1]) if len(sys.argv) > 1 else None)
    print("Six signatures, seven targets, retained signatures, rename, tampering, wrong version and missing signature checked")
