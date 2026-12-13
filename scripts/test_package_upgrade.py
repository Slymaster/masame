"""Replace two private packages in empty filesystem roots, never in the runner's OS.

Executed in a user namespace mapped to a single unprivileged runner uid. The first and
second packages come from the exact builds used by the AppImage UI exercise.
"""
import fcntl
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def check_root():
    uid_map = Path("/proc/self/uid_map").read_text().split()
    if (os.getuid() != 0 or len(uid_map) != 3 or uid_map[0] != "0" or int(uid_map[1]) <= 0
            or uid_map[2] != "1"):
        raise RuntimeError("An isolated namespace mapped to an unprivileged user is required")


def run(*args):
    return subprocess.check_output(args, stdin=subprocess.DEVNULL, timeout=60)


def install(path, command):
    # Same hand-off as the app: no filename suffix and no writable archive at install time.
    flags = os.MFD_CLOEXEC | os.MFD_ALLOW_SEALING
    with os.fdopen(os.memfd_create("masame-ci", flags), "w+b") as package:
        package.write(path.read_bytes())
        package.seek(0)
        fcntl.fcntl(package, fcntl.F_ADD_SEALS,
                    fcntl.F_SEAL_WRITE | fcntl.F_SEAL_GROW | fcntl.F_SEAL_SHRINK | fcntl.F_SEAL_SEAL)
        run(*command, f"/proc/{os.getpid()}/fd/{package.fileno()}")


def exercise(kind, versions):
    with tempfile.TemporaryDirectory(prefix="masame-install-") as directory:
        root = Path(directory)
        if kind == "deb":
            db = root / "var/lib/dpkg"
            db.mkdir(parents=True)
            (db / "status").touch()
            command = ["/usr/bin/dpkg", f"--root={root}", "--force-depends", "--no-triggers", "--install"]
            query = ["/usr/bin/dpkg-query", f"--admindir={db}", "-W", "-f=${Package} ${Version} ${Status}"]
        else:
            rpm = ["/usr/bin/rpm", "--root", root, "--dbpath", "/var/lib/rpm"]
            run(*rpm, "--initdb")
            command = [*rpm, "--nodeps", "--noscripts", "--notriggers", "-U"]
            query = [*rpm, "-qa", "--qf", "%{NAME} %{VERSION}"]
        executable = root / "usr/bin/masame"
        previous = None
        for version in versions:
            archive = Path(f"{version}.{kind}")
            if kind == "deb":
                # No maintainer scripts are required by these fixtures.
                controls = subprocess.check_output(["/usr/bin/dpkg-deb", "--ctrl-tarfile", archive])
                names = subprocess.check_output(["tar", "-tf", "-"], input=controls).decode().splitlines()
                if any(n.removeprefix("./") not in ("", "control", "md5sums") for n in names):
                    raise RuntimeError("Unexpected Debian control file")
            install(archive, command)
            record = run(*query).decode().strip().lower()
            expected = f"masame {version}" + (" install ok installed" if kind == "deb" else "")
            if record != expected:
                raise RuntimeError(f"{kind} did not record exactly one installed version: {record}")
            if executable.resolve() != executable or not executable.is_file() or not os.access(executable, os.X_OK):
                raise RuntimeError("Missing executable inside the temporary root")
            content = executable.read_bytes()
            digest = hashlib.sha256(content).digest()
            if digest == previous or f"__TAURI_BUNDLE_TYPE_VAR_{kind.upper()}".encode() not in content:
                raise RuntimeError("Executable did not change or has the wrong update channel")
            previous = digest
            print(f"{kind} isolated root: {version} installed, format and executable verified", flush=True)


if __name__ == "__main__":
    check_root()
    if len(sys.argv) != 3 or sys.argv[1] == sys.argv[2]:
        raise SystemExit("Two different package versions are required")
    for format_name in ("deb", "rpm"):
        exercise(format_name, sys.argv[1:])
