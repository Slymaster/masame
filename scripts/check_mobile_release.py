"""Offline Masame mobile preflight. Checks packaging, never signs or uploads."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import struct
import subprocess
import sys
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parents[1]
APP = "com.sylvainrey.masame"
LANGUAGES = {"fr", "en", "es", "pt-BR", "zh-Hans", "ko", "ja", "it", "de"}
ANDROID = "{http://schemas.android.com/apk/res/android}"
LIBS = {"libbaduk_lib.so", "libkatago.so"}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def run(*cmd):
    result = subprocess.run(cmd, capture_output=True, text=True)
    require(result.returncode == 0, Path(cmd[0]).name + " failed")
    return result.stdout


def version_of(root):
    cfg = json.loads((root / "src-tauri/tauri.conf.json").read_text())
    require(cfg["identifier"] == APP, "unexpected Tauri identifier")
    version = cfg["version"]
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "expected a stable version")
    return version


def channel(platform, ref, version, message):
    """Only the exact store tag on a non-review commit may enter a delivery job."""
    if not ref.startswith("refs/tags/"):
        return "check", ""
    from release_review import recipient
    key = recipient(message)
    official = f"refs/tags/{platform}-v{version}"
    if ref == official:
        require(not key, "store delivery forbidden on review commit")
        return "release", ""
    require(re.fullmatch(re.escape(official) + r"-prepare[0-9]*", ref), "unexpected mobile tag")
    require(key, "preparation requires a Masame-Review-Key trailer")
    return "prepare", key


def plan(platform, version):
    message = run("git", "show", "-s", "--format=%B", "HEAD")
    mode, key = channel(platform, os.environ["GITHUB_REF"], version, message)
    if platform == "android" and mode != "check":
        require(int(os.environ["GITHUB_RUN_NUMBER"]) > 186, "Play code must exceed the 1.1 build")
    with open(os.environ["GITHUB_OUTPUT"], "a") as out:
        print(f"mode={mode}\nversion={version}\nrecipient={key}", file=out)
    print("Mobile channel", mode)


def sources(root, version):
    require(json.loads((root / "package.json").read_text())["version"] == version, "package.json version")
    rust = root / "src-tauri"
    # The macOS system Python may not ship tomllib. Read only our own package stanza.
    for name in ("Cargo.toml", "Cargo.lock"):
        require(re.search(r'(?m)^name = "baduk"\nversion = "' + re.escape(version) + '"$', (rust / name).read_text()),
                name + " package version")
    # Tauri merges this shared plist into the final bundle, overriding the Xcode list.
    shared = plistlib.loads((rust / "Info.plist").read_bytes())
    require(set(shared.get("CFBundleLocalizations", [])) == LANGUAGES, "shared Info.plist languages")
    apple = rust / "gen/apple"
    plist = plistlib.loads((apple / "baduk_iOS/Info.plist").read_bytes())
    spec = (apple / "project.yml").read_text()
    for key in ("CFBundleShortVersionString", "CFBundleVersion"):
        require(plist[key] == version, "Info.plist " + key)
        require(re.search(r'(?m)^\s*' + key + r':\s*"?' + re.escape(version) + r'"?$', spec), "project.yml " + key)
    require(set(plist["CFBundleLocalizations"]) == LANGUAGES, "Info.plist languages")
    languages = re.search(r"CFBundleLocalizations: \[([^\]]+)\]", spec)
    require(languages and set(map(str.strip, languages[1].split(","))) == LANGUAGES, "project.yml languages")
    require("PRODUCT_BUNDLE_IDENTIFIER: " + APP in spec, "Xcode project identifier")
    gradle = (rust / "gen/android/app/build.gradle.kts").read_text()
    require(f'applicationId = "{APP}"' in gradle and 'if (githubApk) applicationIdSuffix = ".github"' in gradle,
            "Android package separation")
    print("Mobile sources", version, "OK")


def verify_resources(archive, prefix):
    for name in ("katago/analysis.cfg", "licenses/THIRD_PARTY_LICENSES.txt", "licenses/katago/KataGo-LICENSE.txt"):
        require(archive.getinfo(prefix + "assets/resources/" + name).file_size > 0, "missing resource " + name)
    require(archive.testzip() is None, "corrupt archive member")


def ipa(path, version):
    prefix = "Payload/Masame.app/"
    with ZipFile(path) as archive:
        names = archive.namelist()
        require(all(n == "Payload/" or n.startswith(prefix) for n in names), "unexpected public IPA layout")
        require(not any("_CodeSignature/" in n or n.endswith(".mobileprovision") for n in names),
                "distribution or development data in unsigned IPA")
        plist = plistlib.loads(archive.read(prefix + "Info.plist"))
        require(plist["CFBundleIdentifier"] == APP, "IPA bundle ID")
        require(plist["CFBundleVersion"] == plist["CFBundleShortVersionString"] == version, "IPA version")
        require(plist["CFBundleSupportedPlatforms"] == ["iPhoneOS"] and plist["UIDeviceFamily"] == [1],
                "expected iPhone device IPA")
        require(set(plist["CFBundleLocalizations"]) == LANGUAGES, "IPA languages")
        require(plist["ITSAppUsesNonExemptEncryption"] is False, "IPA declaration changed")
        require(plistlib.loads(archive.read(prefix + "PrivacyInfo.xcprivacy"))["NSPrivacyTracking"] is False,
                "IPA privacy manifest")
        with archive.open(prefix + plist["CFBundleExecutable"]) as binary:
            require(binary.read(8) == bytes.fromhex("cffaedfe0c000001"), "IPA executable is not arm64")
        verify_resources(archive, prefix)
    print("iPhone device IPA", version, "OK")


def check_elf(blob):
    require(blob[:6] == b"\x7fELF\x02\x01" and struct.unpack_from("<H", blob, 18)[0] == 183, "expected ARM64 ELF")
    offset = struct.unpack_from("<Q", blob, 32)[0]
    step, count = struct.unpack_from("<HH", blob, 54)
    require(step >= 56 and offset + step * count <= len(blob), "invalid ELF program header table")
    loads = 0
    for index in range(count):
        kind, _, start, address, _, _, _, alignment = struct.unpack_from("<IIQQQQQQ", blob, offset + step * index)
        if kind == 1:
            require(alignment >= 16384 and (start - address) % 16384 == 0, "LOAD alignment below 16 KiB")
            loads += 1
    require(loads, "no ELF LOAD segment")


def android_archive(path, prefix):
    with ZipFile(path) as archive:
        libs = [n for n in archive.namelist() if n.endswith(".so")]
        require(len(libs) == len(LIBS) and set(libs) == {prefix + "lib/arm64-v8a/" + n for n in LIBS},
                "expected only the two ARM64 libraries")
        for name in libs:
            check_elf(archive.read(name))
        verify_resources(archive, prefix)


def play_manifest(root, version, code):
    require(root.get("package") == APP, "Play package")
    require(root.get(ANDROID + "versionName") == version, "Play version")
    require(root.get(ANDROID + "versionCode") == str(code), "Play versionCode")
    app = root.find("application")
    require(app is not None and app.get(ANDROID + "debuggable", "false") == "false", "debuggable bundle")
    sdk = root.find("uses-sdk")
    require(sdk is not None and sdk.get(ANDROID + "minSdkVersion") == "24" and
            sdk.get(ANDROID + "targetSdkVersion") == "37", "unexpected Play SDK levels")


def aab(path, version, code):
    jar = os.environ.get("BUNDLETOOL_JAR")
    tool = ["java", "-jar", jar] if jar else ["bundletool"]
    run(*tool, "validate", "--bundle=" + str(path))
    manifest = run(*tool, "dump", "manifest", "--bundle=" + str(path))
    play_manifest(ElementTree.fromstring(manifest), version, code)
    android_archive(path, "base/")
    print("Play AAB", version, code, "OK (structure only)")


def github_apk(path, version, build_tools):
    def tool(name):
        cmd = str(build_tools / name) if build_tools else shutil.which(name)
        require(cmd, "provide --build-tools for " + name)
        return cmd
    output = run(tool("aapt2"), "dump", "badging", str(path))
    major, minor, patch = map(int, version.split("."))
    code = major * 1000000 + minor * 1000 + patch
    require(f"package: name='{APP}.github' versionCode='{code}' versionName='{version}'" in output,
            "GitHub APK identity or version")
    require("application-debuggable" not in output and "native-code: 'arm64-v8a'" in output, "APK build type or ABI")
    run(tool("zipalign"), "-c", "-P", "16", "4", str(path))
    android_archive(path, "")
    print("GitHub APK", version, code, "OK (structure only)")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", choices=["ios", "android"], help="emit GitHub Actions distribution mode")
    parser.add_argument("--aab", type=Path, help="Google Play bundle")
    parser.add_argument("--code", type=int, help="expected Play versionCode, including a local test value")
    parser.add_argument("--ipa", type=Path, help="unsigned iPhone device IPA")
    parser.add_argument("--apk", type=Path, help="direct download APK with .github package suffix")
    parser.add_argument("--build-tools", type=Path, help="Android SDK build-tools directory")
    args = parser.parse_args()
    if bool(args.aab) != (args.code is not None) or (args.code is not None and args.code <= 0):
        parser.error("--aab and a positive --code must be supplied together")
    version = version_of(ROOT)
    if not any((args.aab, args.ipa, args.apk)):
        sources(ROOT, version)
        if args.channel:
            plan(args.channel, version)
    if args.ipa:
        ipa(args.ipa, version)
    if args.aab:
        aab(args.aab, version, args.code)
    if args.apk:
        github_apk(args.apk, version, args.build_tools)


if __name__ == "__main__":
    try:
        main()
    except (BadZipFile, OSError, KeyError, ValueError, struct.error, ElementTree.ParseError) as error:
        sys.exit(f"Mobile check failed: {error}")
