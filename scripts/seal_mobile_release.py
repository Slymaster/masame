"""Encrypt one iOS preparation package for the recipient in the checked-out commit."""
from pathlib import Path
import os
import subprocess
import tempfile

from check_mobile_release import ROOT, channel, run, version_of
from release_review import tool


def main():
    mode, key = channel("ios", os.environ["GITHUB_REF"], version_of(ROOT),
                        run("git", "show", "-s", "--format=%B", "HEAD"))
    if mode != "prepare" or not key or key != os.environ["REVIEW_RECIPIENT"]:
        raise ValueError("missing or mismatched preparation recipient")
    work = Path(os.environ["RUNNER_TEMP"])
    name = os.environ["PACKAGE_NAME"]
    if name not in ("Masame.ipa", "Masame-Distribution.ipa"):
        raise ValueError("unexpected package")
    path = work / name
    encrypted = work / (name + ".age")
    if not path.is_file() or path.is_symlink() or encrypted.exists():
        raise ValueError("expected a fresh IPA and destination")
    with tempfile.TemporaryDirectory(dir=work) as temp:
        age = tool(Path(temp))
        subprocess.run([age, "-r", key, "-o", encrypted, path], check=True)
    with encrypted.open("rb") as f:
        if f.readline(64) != b"age-encryption.org/v1\n":
            raise ValueError("missing age envelope")


if __name__ == "__main__":
    main()
