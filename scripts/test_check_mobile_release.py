"""Regression tests for mobile packaging and the no-submission preparation channel."""
from pathlib import Path
import struct
import unittest
from xml.etree import ElementTree

import check_mobile_release as check

VERSION = "1.2.2"
REVIEW = "Masame-Review-Key: age1" + "q" * 58


class MobileChecks(unittest.TestCase):
    def test_shared_apple_localizations(self):
        import plistlib
        from unittest.mock import patch

        def without_chinese(path):
            if path == check.ROOT / "src-tauri/Info.plist":
                return plistlib.dumps({"CFBundleLocalizations": ["en", "fr", "es", "pt-BR"]})
            return read_bytes(path)

        read_bytes = Path.read_bytes
        with patch.object(Path, "read_bytes", without_chinese):
            with self.assertRaisesRegex(ValueError, "shared Info.plist languages"):
                check.sources(check.ROOT, check.version_of(check.ROOT))

    def test_both_channels(self):
        for platform in ("ios", "android"):
            ref = f"refs/tags/{platform}-v{VERSION}"
            self.assertEqual(check.channel(platform, ref, VERSION, ""), ("release", ""))
            self.assertEqual(check.channel(platform, "refs/heads/main", VERSION, REVIEW), ("check", ""))
            for suffix in ("-prepare", "-prepare1", "-prepare100"):
                self.assertEqual(check.channel(platform, ref + suffix, VERSION, REVIEW),
                                 ("prepare", REVIEW.split()[-1]))
                with self.assertRaises(ValueError):
                    check.channel(platform, ref + suffix, VERSION, "")
            for wrong in (ref + "-prepare1-release", ref + "-rc1", ref + ".1", "refs/tags/ios-v1.1.0"):
                with self.assertRaises(ValueError):
                    check.channel(platform, wrong, VERSION, REVIEW)
            for msg in (REVIEW, REVIEW + "\n" + REVIEW, "Masame-Review-Key: invalid"):
                with self.assertRaises(ValueError):
                    check.channel(platform, ref, VERSION, msg)

    def test_play_identity(self):
        doc = f"""<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="{check.APP}"
        android:versionName="{VERSION}" android:versionCode="187">
        <application android:debuggable="false"/><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="37"/>
        </manifest>"""
        check.play_manifest(ElementTree.fromstring(doc), VERSION, 187)
        for wrong in (doc.replace(check.APP, check.APP + ".github"), doc.replace("false", "true"),
                      doc.replace("187", "1002002"), doc.replace("37", "33"), doc.replace(VERSION, "1.1.0")):
            with self.assertRaises(ValueError):
                check.play_manifest(ElementTree.fromstring(wrong), VERSION, 187)

    def test_alignment(self):
        blob = bytearray(120)
        blob[:6] = b"\x7fELF\x02\x01"
        struct.pack_into("<H", blob, 18, 183)
        struct.pack_into("<Q", blob, 32, 64)
        struct.pack_into("<HH", blob, 54, 56, 1)
        struct.pack_into("<IIQQQQQQ", blob, 64, 1, 0, 0, 16384, 0, 1, 1, 16384)
        check.check_elf(blob)
        for at, value in ((112, 4096), (80, 1), (64, 0), (18, 62)):
            wrong = blob.copy()
            struct.pack_into("<H", wrong, at, value)
            with self.assertRaises(ValueError):
                check.check_elf(wrong)

    def test_workflow_guards(self):
        root = Path(__file__).resolve().parents[1] / ".github/workflows"
        android = (root / "android.yml").read_text()
        signing, upload = android.split("\n  release:\n", 1)
        for privileged in ("id-token: write", "google-github-actions/auth@", "upload-google-play@"):
            self.assertNotIn(privileged, signing)
            self.assertIn(privileged, upload)
        self.assertIn("needs.build.outputs.mode == 'release' && github.ref == format('refs/tags/android-v{0}'", upload)
        self.assertIn("path: aab/masame.aab.age", signing)
        ios = (root / "ios.yml").read_text()
        upload = ios.split("- name: Upload to TestFlight", 1)[1]
        self.assertIn("needs.plan.outputs.mode == 'release' && github.ref == format('refs/tags/ios-v{0}'", upload)
        self.assertIn("path: ${{ runner.temp }}/Masame.ipa.age", ios)


if __name__ == "__main__":
    unittest.main()
