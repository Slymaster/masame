"""Sign missing Linux updater artifacts or verify a complete, flat release directory."""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "node_modules/@tauri-apps/cli/tauri.js"
TARGETS = {
    "darwin-aarch64": "*_aarch64.app.tar.gz",
    "darwin-x86_64": "*_x64.app.tar.gz",
    "windows-x86_64": "*-setup.exe",
    "linux-x86_64-appimage": "*.AppImage",
    "linux-x86_64-deb": "*.deb",
    "linux-x86_64-rpm": "*.rpm",
}


def package(directory, pattern):
    files = list(directory.glob(pattern))
    if len(files) != 1 or not files[0].is_file() or files[0].is_symlink() or files[0].stat().st_size == 0:
        raise ValueError(f"expected one regular, nonempty {pattern} package")
    return files[0]


def sign(file, version, env=None):
    # Keep the key and password in the child's environment only. Never echo signer output.
    result = subprocess.run(["node", CLI, "signer", "sign", "--app-version", version, file],
                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
    if result.returncode or not Path(str(file) + ".sig").is_file():
        raise ValueError(f"signing failed for {file.suffix}")


def sign_linux(bundle, version, env=None):
    # createUpdaterArtifacts already signs some formats. Preserve those signatures:
    # a bad signature must fail verification, never be silently replaced.
    for ext in ("deb", "rpm"):
        file = package(bundle / ext, "*." + ext)
        if not Path(str(file) + ".sig").exists():
            sign(file, version, env)


def manifest(directory, public, version, repo, tag):
    if tag != "v" + version:
        raise ValueError("tag and app version differ")
    release = f"https://github.com/{repo}/releases"
    platforms = {}
    with tempfile.TemporaryDirectory() as temp:
        key, decoded = Path(temp) / "updater.pub", Path(temp) / "package.minisig"
        key.write_bytes(base64.b64decode(public, validate=True))
        for target, pattern in TARGETS.items():
            file = package(directory, pattern)
            sig = Path(str(file) + ".sig")
            if sig.is_symlink() or not sig.is_file():
                raise ValueError(f"{target} signature missing")
            encoded = sig.read_text(encoding="ascii").strip()
            decoded.write_bytes(base64.b64decode(encoded, validate=True))
            # -Q outputs only the trusted comment after cryptographic verification.
            result = subprocess.run(["minisign", "-V", "-Q", "-p", key, "-m", file, "-x", decoded],
                                    capture_output=True, text=True)
            if result.returncode:
                raise ValueError(f"{target} signature verification failed")
            fields = result.stdout.rstrip("\r\n").split("\t")
            if [v for v in fields if v.startswith("version:")] != ["version:" + version]:
                raise ValueError(f"{target} is not signed for {version}")
            # The Mac tarballs are renamed after signing. Linux assets retain their original names.
            if target.startswith("linux-") and "file:" + file.name not in fields:
                raise ValueError(f"{target} signed filename mismatch")
            platforms[target] = {"signature": encoded, "url": f"{release}/download/{tag}/{file.name}"}
    # Pre-1.0 clients looking up the generic target must still receive the AppImage.
    platforms["linux-x86_64"] = platforms["linux-x86_64-appimage"]
    return {"version": version, "notes": f"{release}/tag/{tag}",
            "pub_date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "platforms": platforms}


def main():
    action, path = sys.argv[1:]
    config = json.loads((ROOT / "src-tauri/tauri.conf.json").read_text())
    directory, version = Path(path).resolve(), config["version"]
    tag = os.environ["GITHUB_REF_NAME"]
    if tag != "v" + version:
        raise ValueError("tag and app version differ")
    if action == "sign-linux":
        sign_linux(directory, version)
    elif action == "verify":
        data = manifest(directory, config["plugins"]["updater"]["pubkey"], version, os.environ["GITHUB_REPOSITORY"], tag)
        (directory / "latest.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print("Verified updater targets:", ", ".join(data["platforms"]))
    else:
        raise ValueError("expected sign-linux or verify")


if __name__ == "__main__":
    main()
