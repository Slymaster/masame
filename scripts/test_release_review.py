"""Exercise the private handoff using synthetic packages and a throwaway identity."""
from pathlib import Path
import io
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile

import release_review as review

VERSION = "1.0.0"
CASES = [
    ("macOS", arch, [f"dmg/Masame_{VERSION}_{arch}.dmg", f"macos/Masame_{arch}.app.tar.gz",
                     f"macos/Masame_{arch}.app.tar.gz.sig"]) for arch in ("aarch64", "x64")
] + [
    ("Windows", "x64", ["nsis/Masame_1.0.0_x64-setup.exe", "nsis/Masame_1.0.0_x64-setup.exe.sig"]),
    ("Linux", "x64", ["appimage/linux-appimage-libraries.txt", "appimage/Masame_1.0.0_amd64.AppImage",
                      "appimage/Masame_1.0.0_amd64.AppImage.sig", "deb/Masame_1.0.0_amd64.deb",
                      "deb/Masame_1.0.0_amd64.deb.sig", "rpm/Masame-1.0.0-1.x86_64.rpm",
                      "rpm/Masame-1.0.0-1.x86_64.rpm.sig"]),
]


def populate(root, names):
    for name in names:
        file = root / name
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(os.urandom(1024))


class Delivery(unittest.TestCase):
    def test_mode(self):
        self.assertEqual(review.recipient("Normal release"), "")
        line = f"{review.TRAILER}: age1" + "a" * 58
        self.assertEqual(review.recipient("Prepare\n\n" + line + "\n"), line.split()[1])
        for bad in (line[:-1], line.lower(), line + "\n" + line, line + " --any", review.TRAILER + ":"):
            with self.assertRaises(ValueError):
                review.recipient(bad)

    def test_inventory(self):
        for host, arch, names in CASES:
            with self.subTest(host=host, arch=arch), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                populate(root, names + [str(Path(names[0]).parent / "ignore-me")])
                self.assertEqual(review.files(root, host, arch, VERSION), [root / n for n in names])
                with self.assertRaises(ValueError):
                    review.files(root, host, arch, "0.9.0")
                (root / names[-1]).write_bytes(b"")
                with self.assertRaises(ValueError):
                    review.files(root, host, arch, VERSION)

    @unittest.skipUnless("--native" in sys.argv, "pass --native to test the pinned age executable")
    def test_native(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            age = review.tool(root)
            # The private half stays in memory and only reaches age via stdin.
            keygen = root / ("age-keygen" + age.suffix)
            review.extract_tool(root / "age-download", keygen)
            def generate():
                return subprocess.run([keygen, "-pq=false"], check=True, capture_output=True).stdout

            secret = generate()
            key = subprocess.run([keygen, "-y"], input=secret, capture_output=True, check=True).stdout.decode().strip()
            self.assertEqual(review.recipient(f"{review.TRAILER}: {key}"), key)
            src = root / "example"
            src.write_bytes(os.urandom(4096))
            dest = root / "out.age"
            review.seal([src], key, dest, age)

            def decrypt(identity):
                return subprocess.run([age, "-d", "-i", "-", dest], input=identity, capture_output=True)

            self.assertNotEqual(decrypt(generate()).returncode, 0)
            data = decrypt(secret)
            self.assertEqual(data.returncode, 0)
            with zipfile.ZipFile(io.BytesIO(data.stdout)) as z:
                self.assertEqual(z.namelist(), [src.name])
                self.assertEqual(z.read(src.name), src.read_bytes())
            original = dest.read_bytes()
            dest.write_bytes(original[:-1] + bytes([original[-1] ^ 1]))
            self.assertNotEqual(decrypt(secret).returncode, 0)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
