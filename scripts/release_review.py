"""Decide how a desktop build leaves Actions. A review build only exports ciphertext."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
import tarfile
import tempfile
import zipfile

from updater_manifest import package

ROOT = Path(__file__).resolve().parents[1]
TRAILER = "Masame-Review-Key"
# Release archive SHA-256 digests from https://github.com/FiloSottile/age/releases/tag/v1.4.0.
# The tool runs on the build machine only. No decryption identity is needed in CI.
AGE = {
    "darwin-arm64": "4df1e454ac5385da12332df159e74c1c834cd59aac80dc084d0dcac3a9ce4876",
    "darwin-amd64": "1e85787809b37cd1917f67029f47f47ee9c9940545beb1f60e08ee5feac3fade",
    "windows-amd64": "127128b0b996b289f83515cf623665c720260cbfbb3546fbf5954e5f50b7b45f",
    "linux-amd64": "63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd",
}


def recipient(message: str) -> str:
    lines = [s for s in message.splitlines() if s.strip().lower().startswith(TRAILER.lower())]
    if not lines:
        return ""
    if len(lines) != 1:
        raise ValueError("ambiguous review recipient")
    match = re.fullmatch(TRAILER + r": (age1[023456789acdefghjklmnpqrstuvwxyz]{58})", lines[0])
    if not match:
        raise ValueError("invalid review recipient")
    return match[1]


def files(bundle: Path, host: str, arch: str, version: str) -> list[Path]:
    # Include the same files as the regular release jobs, never a whole build directory.
    if host == "macOS":
        dmg = package(bundle / "dmg", f"Masame_{version}_{arch}.dmg")
        update = package(bundle / "macos", f"Masame_{arch}.app.tar.gz")
        return [dmg, update, package(update.parent, update.name + ".sig")]
    if host == "Windows":
        update = package(bundle / "nsis", f"Masame_{version}_x64-setup.exe")
        return [update, package(update.parent, update.name + ".sig")]
    if host != "Linux":
        raise ValueError("unknown build host")
    result = [package(bundle / "appimage", "linux-appimage-libraries.txt")]
    for directory, pattern in (("appimage", f"Masame_{version}_amd64.AppImage"),
                               ("deb", f"Masame_{version}_amd64.deb"), ("rpm", f"Masame-{version}-1.x86_64.rpm")):
        update = package(bundle / directory, pattern)
        result.extend((update, package(update.parent, update.name + ".sig")))
    return result


def tool(temp: Path) -> Path:
    os_name = platform.system().lower()
    cpu = {"x86_64": "amd64", "amd64": "amd64", "arm64": "arm64"}[platform.machine().lower()]
    target = f"{os_name}-{cpu}"
    expected = AGE[target]
    windows = os_name == "windows"
    suffix = "zip" if windows else "tar.gz"
    url = f"https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-{target}.{suffix}"
    archive = temp / "age-download"
    subprocess.run(["curl", "--proto", "=https", "--proto-redir", "=https", "-fsSL", "--retry", "3",
                    "--max-time", "120", "-o", archive, url], check=True)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise ValueError("age archive checksum mismatch")
    exe = temp / ("age.exe" if windows else "age")
    extract_tool(archive, exe)
    return exe


def extract_tool(archive: Path, exe: Path) -> None:
    member = "age/" + exe.name
    if exe.suffix == ".exe":
        with zipfile.ZipFile(archive) as z:
            exe.write_bytes(z.read(member))
    else:
        with tarfile.open(archive, "r:gz") as z:
            exe.write_bytes(z.extractfile(member).read())
    exe.chmod(0o700)


def seal(paths: list[Path], key: str, output: Path, age: Path) -> None:
    if not key or not paths or output.exists():
        raise ValueError("expected a recipient, packages and a new output")
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        source = Path(directory) / "packages.zip"
        with zipfile.ZipFile(source, "x", compression=zipfile.ZIP_STORED) as z:
            for file in paths:
                z.write(file, file.name)
                print(hashlib.sha256(file.read_bytes()).hexdigest(), file.name)
        sealed = source.with_suffix(".age")
        subprocess.run([age, "-r", key, "-o", sealed, source], check=True)
        with sealed.open("rb") as f:
            if f.readline(64) != b"age-encryption.org/v1\n":
                raise ValueError("missing age envelope")
        sealed.rename(output)


def main() -> None:
    message = subprocess.check_output(["git", "show", "-s", "--format=%B", "HEAD"], cwd=ROOT).decode()
    key = recipient(message)
    if sys.argv[1:] == ["mode"]:
        print("review" if key else "standard")
        return
    if sys.argv[1:] != ["seal"] or not key:
        raise ValueError("expected a review build")
    version = json.loads((ROOT / "src-tauri/tauri.conf.json").read_text())["version"]
    if os.environ["GITHUB_REF"] != f"refs/tags/v{version}":
        raise ValueError("tag and app version differ")
    # A replacement public recipient can be supplied on a rerun if the maintainer lost the original identity.
    if os.environ.get("REVIEW_RECIPIENT"):
        key = recipient(TRAILER + ": " + os.environ["REVIEW_RECIPIENT"])
    paths = files(Path(os.environ["BUNDLE"]), os.environ["RUNNER_OS"], os.environ["ARCH"], version)
    with tempfile.TemporaryDirectory() as temp:
        seal(paths, key, Path(os.environ["RUNNER_TEMP"]) / "packages.age", tool(Path(temp)))


if __name__ == "__main__":
    main()
