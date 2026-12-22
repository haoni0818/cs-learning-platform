"""Build a reviewed v0.60 operations ZIP outside the project, without publishing it."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
# Pin contents as well as names. Local edits to a Compose file or a guide might
# contain personal data or service credentials. Review before changing a pin.
REVIEWED = {
    "SCHOOL-IT.md": "1fe57c52b9388d93381c084450f2877ab4d2177c8e682f1b9d7a28f06fec9b30",
    "deploy/README.md": "35f07ee346c1795d1f54df8d4b15727af04129531381cf1d2104355d241ca520",
    "deploy/STUDENT-HOST.md": "4829fa656891f2e2c32bb4254d35ae3701a531b7b82653052d1e4483b955b121",
    "deploy/Dockerfile": "003452f2f05577ec08ee20081ed18de4a94397ce9ce611f8a468a4bf62767fcb",
    "deploy/Dockerfile.dockerignore": "81623d5bde2f9678ca6e660d0dd9afee4a4ad742eda9f288f190def69ebd33f3",
    "deploy/backup.sh": "bd893ba5c76d76355f197771820a1fbb18ac0cdddd639c5728f0dda3586ffe23",
    "deploy/bootstrap.sh": "0161238f2475c7c44e2300af8d46d3b70123e204942c926b7b9519bddff61f70",
    "deploy/compose.catalog.yaml": "6df95dfce4cf549c69848bbc39c56754b27a2a5d68716a28751fc15e4ae45ff6",
    "deploy/compose.yaml": "5e63c88ec1e31478831d9203b585db1536887d072ff374b1457f4f9e839251a8",
    "deploy/failure_drill.py": "f05b6ba11cdb8bb2f78c1830dcb08ba2ce4ba421e78715fae19f9d26b10e35bd",
    "deploy/grants.sql": "d060a07068a7ff1856c6bfb02a23cabbc51648dead416f9df1874928659df01a",
    "deploy/haproxy.cfg": "06bc571610a59a6e9d7d3cd81b0d91665bd45663c50d730a57692fb9f729e3b4",
    "deploy/internet/README.md": "273f07ccb5b29f1d6fa6048e8ef769f68af23a367eec9cab4561890b0ad65813",
    "deploy/internet/loopback.py": "5ef93091279cd7c017eaa92febc65e5db9c278ff9b1ec7932dec00d7ee1e5792",
    "deploy/internet/preflight.py": "1600c83bfe4ad29b35b35b3f2d417870d271b0b6d6b2a841c94d919ffc33db2a",
    "deploy/internet/private-voice.inc": "0ca2e12db087d3d22b0f3a022e655fbdbcc0ba87bbb9132653d557a5926e8ff0",
    "deploy/internet/student.conf.in": "bdcd386fd6461d3a21d3fb954c57cd2ffd2b1364cd19c9d1a2f2b1b62b4354b7",
    "deploy/launch.py": "70bc36f832e5f28da13f746c1b9cafaeda050f01a8f9f2cfac963078880e1783",
    "deploy/nginx.example.conf": "bce0efc59ec2c266b76e4de7af0f2cbeb8d8d50e2248c1633271db77ab3cccac",
    "deploy/pilot.py": "7e5041b55cb836bbcd281113b4ee80fa7ca15217c706d11902da98913610647e",
    "deploy/prepare_secrets.py": "e3e6844e28b73e578ab537c30a5adbf37fb9dd0ea37293026b8b8847b485fcaa",
    "deploy/recovery_drill.py": "ed5c398aed1315cebd3911a442fc071ab081b2a0d3f208a08e7392a5b81d0530",
    "deploy/redis.sh": "3ff4bb5bc8787e1764fb4b4f9dc17c2b26da58784699bb865fb3551035ea7733",
}


def build():
    files = {}
    for name, expected in REVIEWED.items():
        source = ROOT / name
        if source.resolve() != source or not source.is_file():
            raise ValueError(f"Missing or linked input: {name}")
        data = source.read_bytes().replace(b"\r\n", b"\n")
        if sha256(data).hexdigest() != expected:
            raise ValueError(f"Review changed file before packaging: {name}")
        files[name] = data
    checks = json.loads(subprocess.check_output(
        [sys.executable, "-I", "-B", "deploy/internet/preflight.py", "--routes"], cwd=ROOT))
    if (checks["allowed_methods_and_paths"], checks["denied_checks"],
            checks["compared_with_fastapi"], checks["network_calls"]) != (87, 174, True, 0):
        raise ValueError("Unexpected v0.60 gateway check results")
    files["SHA256SUMS"] = "".join(f"{digest}  {name}\n" for name, digest in REVIEWED.items()).encode()
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name, data in files.items():
            entry = ZipInfo(name)  # fixed time and permissions, independent of the host
            entry.create_system = 3
            entry.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(buffer) as archive:
        if set(archive.namelist()) != files.keys() or archive.testzip() is not None:
            raise ValueError("Archive verification failed")
    return buffer.getvalue(), checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New ZIP outside the application checkout")
    args = parser.parse_args()
    target = args.output.absolute()
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*\.zip", target.name):
        parser.error("Use a simple filename ending in .zip")
    if not target.parent.is_dir() or target.resolve().is_relative_to(ROOT):
        parser.error("Choose an existing destination directory outside the checkout")
    checksum = target.with_suffix(".zip.sha256")
    if any(p.exists() or p.is_symlink() for p in (target, checksum)):
        parser.error("Choose a new output filename")
    try:
        archive, checks = build()
    except (ValueError, subprocess.CalledProcessError) as exc:
        parser.error(str(exc))
    digest = sha256(archive).hexdigest()
    with target.open("xb") as handle:
        handle.write(archive)
    with checksum.open("xb") as handle:
        handle.write(f"{digest}  {target.name}\n".encode("ascii"))
    print(json.dumps(dict(archive=target.name, approved_files=len(REVIEWED),
                          bytes=len(archive), sha256=digest, gateway=checks)))


if __name__ == "__main__":
    main()
