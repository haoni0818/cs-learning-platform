"""Build a reviewed v0.59 operations ZIP outside the project, without publishing it."""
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
    "SCHOOL-IT.md": "4179e730ce369a19d507345de897ef8275bc17f7290805ea16afc802d3bb786d",
    "deploy/README.md": "95589f4a6228bfad4543518ec69ce5c12af179f73eaac8681bc1971831380afa",
    "deploy/STUDENT-HOST.md": "1ac5fe231caa1e0bc7de8d5fe962d9fcccfcdbcb452af5bdfbce1758696dbcd6",
    "deploy/Dockerfile": "003452f2f05577ec08ee20081ed18de4a94397ce9ce611f8a468a4bf62767fcb",
    "deploy/Dockerfile.dockerignore": "81623d5bde2f9678ca6e660d0dd9afee4a4ad742eda9f288f190def69ebd33f3",
    "deploy/backup.sh": "bd893ba5c76d76355f197771820a1fbb18ac0cdddd639c5728f0dda3586ffe23",
    "deploy/bootstrap.sh": "0161238f2475c7c44e2300af8d46d3b70123e204942c926b7b9519bddff61f70",
    "deploy/compose.catalog.yaml": "6df95dfce4cf549c69848bbc39c56754b27a2a5d68716a28751fc15e4ae45ff6",
    "deploy/compose.yaml": "d2424a2b3b99c0b273d7b82f875136aea3d0800075e18c202807e9e0c40b972f",
    "deploy/failure_drill.py": "f05b6ba11cdb8bb2f78c1830dcb08ba2ce4ba421e78715fae19f9d26b10e35bd",
    "deploy/grants.sql": "e7e9108ee0cd96e2dec6d7dea5738d064144483de7969cffeae66dd83974fee1",
    "deploy/haproxy.cfg": "06bc571610a59a6e9d7d3cd81b0d91665bd45663c50d730a57692fb9f729e3b4",
    "deploy/internet/README.md": "ec0cd96b9056330e79afda5b7ee33bb6a39b2c7a1c002de43dc6d0913b23cf42",
    "deploy/internet/loopback.py": "971572669d48b73b8372508c9e24adabd1b2837b90f18be362735c211094ea65",
    "deploy/internet/preflight.py": "8a87c2372cfb04114cb83a230a37ef5b2f9f02d5ac1bad92e73100f5a9186e58",
    "deploy/internet/private-voice.inc": "0ca2e12db087d3d22b0f3a022e655fbdbcc0ba87bbb9132653d557a5926e8ff0",
    "deploy/internet/student.conf.in": "e0dd3ff816563d9c45df6fcfe9a60df6270e18deffc3414e9eb6d2cca826677d",
    "deploy/launch.py": "767f6b7eda6d0a58d4c80a77ae34720e9b2a20f6a7209930373caa646a9e7d97",
    "deploy/nginx.example.conf": "bce0efc59ec2c266b76e4de7af0f2cbeb8d8d50e2248c1633271db77ab3cccac",
    "deploy/pilot.py": "841433efc64c28465996dce84ac3887505bb8ab6d452b36b0348b21055a6297c",
    "deploy/prepare_secrets.py": "e3e6844e28b73e578ab537c30a5adbf37fb9dd0ea37293026b8b8847b485fcaa",
    "deploy/recovery_drill.py": "00240054d2abcc3232776b7590cdb30539473ccf55bd5a229bbf010e05ee20b2",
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
            checks["compared_with_fastapi"], checks["network_calls"]) != (85, 150, True, 0):
        raise ValueError("Unexpected v0.59 gateway check results")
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
