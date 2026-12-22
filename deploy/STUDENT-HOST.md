# School IT handover · student HTTPS service · v0.59

The school hosts the login page, learning app, API, database and live updates. This operations package contains the service configuration, gateway, deployment and recovery scripts. Obtain the matching reviewed application image `cs-learning-school:0.59` through the school's private channel or build it from the matching private source tree. The ZIP excludes application source, images, build outputs, credentials, rosters, exam content and student records. The Dockerfile describes the build and requires the source tree.

**Upgrading from v0.58** requires schema 30. Verify an isolated restore of the encrypted backup first. Reapply grants and regenerate the [student gateway](internet/README.md) for Chapter 2 paper practice and student ratings. Release the web client, API, exercises, approved question files and worker together. Keep the teacher report private. Run the [release checks](README.md#v059-release-checks) before opening access. The [in-place rollback](README.md#roll-back-from-v059) is available only before the first Chapter 2 paper receipt, rating or reply. Check the image digest and archive checksum against the reviewed build. Earlier paper-only test databases also used schema number 30 and are incompatible. Older installations must also follow the [compatibility notes](README.md#roll-back-from-v054) for short reviews.

## What school IT supplies

- Provide an always-on Linux host with Docker Compose v2, Python 3, encrypted persistent storage and controlled backups. Reserve a dedicated public student hostname, DNS, port 443, a trusted certificate and a renewal procedure. Keep the teacher site on a separate address behind the school network or VPN.
- Approve the seven G11 students and one teacher through the school's identity process. Integrate the required access control and content review. Invitations alone cannot verify school approval. Keep the identity map separate. For returning students reconcile existing UUIDs before importing any history.
- Provide the approved, read-only question bank and corresponding page and marking assets separately. Keep model credentials empty during staging. Review consent, spending limits, retention and outgoing traffic before enabling model calls.

## Verify the handover

Compare the archive checksum with the sender over a trusted channel. Extract into a new directory. From its root run the following offline checks.

```sh
sha256sum -c SHA256SUMS
python3 -B deploy/internet/preflight.py
```

This release expects 85 allowed route and method pairs and 150 denial checks. The packager also compared the list with the application route definitions before writing the archive. Run `python3 -B deploy/internet/loopback.py` on a Linux staging host with NGINX and OpenSSL to check the proxy with synthetic requests.

## Stage privately

Use the following commands only on an empty, isolated staging host with the reviewed image already loaded. Verify its image ID against the approved release. Use a new secrets directory under a protected parent. Do not recreate credentials, identities or databases on an existing host. Follow [the upgrade and rollback procedures](README.md) for existing installations.

```sh
set -eu
umask 077
unset OPENAI_API_KEY
export SCHOOL_SECRET_DIR=/srv/school-private/cs-stage-secrets
export SCHOOL_API_PORT=8000
docker image inspect cs-learning-school:0.59 --format '{{.Id}}'
python3 -B deploy/prepare_secrets.py "$SCHOOL_SECRET_DIR"
docker compose -f deploy/compose.yaml config --quiet
docker compose -f deploy/compose.yaml up -d --no-build --wait
docker compose -f deploy/compose.yaml ps -a
curl --fail http://127.0.0.1:8000/health/ready
```

Verify schema 30 and the least-privilege grants. Confirm persistent PostgreSQL 17 storage, Redis 8, the FastAPI service, worker and loopback-only HAProxy ingress. Readiness alone does not establish that authentication, learning or exam content works. Use the [school checklist](../SCHOOL-IT.md) and [gateway guide](internet/README.md) with synthetic accounts before enabling access. Source-build commands in the linked guides require the separate source tree.

## Connect the Vercel entry

1. Render the student NGINX configuration with the school's verified DNS name. Replace the reserved example below. Review it with IT and test certificate renewal, identity checks, rate limits, firewall rules and unbuffered event streaming before opening port 443.

   ```sh
   python3 -B deploy/internet/preflight.py --render students.example.invalid > student.nginx.conf
   ```

2. Configure the public entry with a fixed link to `https://students.example.invalid/?login=1` using the approved hostname. Use a normal top-level navigation with a no-referrer policy. Discard incoming query parameters and fragments. Never send invite codes, credentials or learner identifiers through the public entry. Give invitations privately.
3. Keep every login, application request, cookie and SSE stream on the student origin. Avoid frames, cross-origin API calls and rewrites through the public host. Preserve Secure, HttpOnly, SameSite=Strict cookies and `X-CS-Session-Tag`. Block teacher, token, preview, voice and health endpoints at the public gateway.
4. Test from a home network with two synthetic accounts. Verify sign-in, individual data boundaries, session changes, revoked access and automatic task updates. Rehearse a backup restore. If a check fails, disable the public entry and close student ingress while preserving the database and private teacher access.

## Rebuild this package

From a reviewed v0.59 source checkout with production Python dependencies installed, create a new ZIP outside the checkout. The packager refuses existing output paths and files whose contents differ from its reviewed list. Review any intentional source changes before updating that list.

```sh
python3 -B deploy/package_school_ops.py ../CS-v0.59-School-Ops-Review.zip
```
