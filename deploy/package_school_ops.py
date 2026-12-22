"""Build a reviewed v0.55 operations ZIP outside the project, without publishing it."""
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
    "SCHOOL-IT.md": "0cd2beeccda01654b3eacd87a644bb9d2ccb1fca8ae35da113ea4e04ad587195",
    "deploy/README.md": "1e71b926bc37d524f027b4fee851649dd952db56dbdbcd659fe48ffbdd711bfb",
    "deploy/STUDENT-HOST.md": "c487ad86507f3d022899e9a4c4e5afe0e26d1f890ef90bd6e6070e4515c8387a",
    "deploy/Dockerfile": "003452f2f05577ec08ee20081ed18de4a94397ce9ce611f8a468a4bf62767fcb",
    "deploy/Dockerfile.dockerignore": "81623d5bde2f9678ca6e660d0dd9afee4a4ad742eda9f288f190def69ebd33f3",
    "deploy/backup.sh": "bd893ba5c76d76355f197771820a1fbb18ac0cdddd639c5728f0dda3586ffe23",
    "deploy/bootstrap.sh": "0161238f2475c7c44e2300af8d46d3b70123e204942c926b7b9519bddff61f70",
    "deploy/compose.catalog.yaml": "6df95dfce4cf549c69848bbc39c56754b27a2a5d68716a28751fc15e4ae45ff6",
    "deploy/compose.yaml": "bd81af11a54b3880de31649bdabf4536038c8c43cc044b93489fa32e6105467d",
    "deploy/failure_drill.py": "f05b6ba11cdb8bb2f78c1830dcb08ba2ce4ba421e78715fae19f9d26b10e35bd",
    "deploy/grants.sql": "d8f053d59a93667342a2e3ee9cfd9cf5f78204c0b74c8b57fb1e139409e5be93",
    "deploy/haproxy.cfg": "06bc571610a59a6e9d7d3cd81b0d91665bd45663c50d730a57692fb9f729e3b4",
    "deploy/internet/README.md": "e3c5e4a3219e336cac80ecfd1dfa1591dba4cd056e330cba955f5be8b67ad885",
    "deploy/internet/loopback.py": "ac4e10bda3c547708404ea99d9abd9d1695893849ce2a208100770f1fac88947",
    "deploy/internet/preflight.py": "63877f2f3ae1d7137e5af7eeb5c6c4577edf19d5a3f0eb6ca7af3f5377a4f8cc",
    "deploy/internet/private-voice.inc": "0ca2e12db087d3d22b0f3a022e655fbdbcc0ba87bbb9132653d557a5926e8ff0",
    "deploy/internet/student.conf.in": "5ff09a55cb913a4d3620b06fa3a10962f6215d904b1004ae661ecddfa50807e9",
    "deploy/launch.py": "3df71967e56796140ce5620d2b24031cbf1b35805ce5febfe502e843d563ca99",
    "deploy/nginx.example.conf": "bce0efc59ec2c266b76e4de7af0f2cbeb8d8d50e2248c1633271db77ab3cccac",
    "deploy/pilot.py": "00c4750ba6531bb20c3512e7427ef8e4f2fd48a24afa0e86a4800461b9824d35",
    "deploy/prepare_secrets.py": "e3e6844e28b73e578ab537c30a5adbf37fb9dd0ea37293026b8b8847b485fcaa",
    "deploy/recovery_drill.py": "71ec6c83033ebddb6ca5d454ecf00cc5045ac10f7a516134da45289a8cf6a3cc",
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
            checks["compared_with_fastapi"], checks["network_calls"]) != (82, 78, True, 0):
        raise ValueError("Unexpected v0.55 gateway check results")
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
