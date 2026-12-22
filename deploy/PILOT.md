# First school pilot with seven empty profiles

Use this procedure for a new, separate school deployment. Provisioning adds seven empty revision profiles. It creates no student accounts, initial passwords, teacher tokens, marks or AI permissions. All seven approved students can sign in together. Only private voice calls have a shared limit of five simultaneous connections.

Give teachers and students separate HTTPS endpoints. Keep teacher services, local previews and the database off the student endpoint. **Keep ports 8000, 18050, 18051 and 18086 local.**

**Stop here if you plan to reuse existing student history.** Ask the school’s student data lead to verify the original class and learner UUID mapping, permissions and record sources. Migrate with that reviewed mapping. Generating new IDs before importing earlier records can create two identities for one student. The following commands are for new deployments only.

## 1. Prepare and protect the offline identity map

School IT should run these commands from the application source root on a school Linux host with Python 3.10 or later. This step needs no application dependencies. Replace the example path with an absolute path on encrypted, administrator-only storage. The parent directory must exist and the target directory must be new. Keep it outside the source tree, packaging directories, web roots and shared sync folders.

```sh
umask 077
PILOT_DIR=/srv/school-private/cs-pilot
python3 -B deploy/pilot.py plan "$PILOT_DIR"
```

The [planner](pilot.py) creates the directory with mode `0700` and `roster.json` with mode `0600`. It refuses to overwrite existing files. IT may also plan on a controlled Windows workstation with Python 3.13 or later. Verify [directory permissions](https://docs.python.org/3.13/library/os.html#os.mkdir) on a protected file system and deliver the map to the Linux deployment administrator through a school-approved secure channel.

The file contains randomly generated UUIDs for one class, one teacher and seven students. Each entry in `students` has an `account_slot` corresponding to a position in the teacher roster. The `nickname` consists of a student label and a six-character suffix. Match the suffix in the roster and keep the student-to-nickname assignment in a separate, access-controlled school register.

Keep names, school IDs and contact details out of the JSON. Protect and back up the map. Never send it to students, commit it to Git, paste it into chat or support tickets, or write it to logs.

## 2. Provision the profiles on the school server

Follow the [deployment guide](README.md) to prepare PostgreSQL, build containers, apply migrations and configure permissions. Use the same Compose project and `SCHOOL_SECRET_DIR`. Keep student access closed, pause writes and confirm the target database and its backup. This release requires the `learning` database, `public` schema and **schema version 34**.

```sh
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  -v "$PWD/deploy/pilot.py:/app/pilot.py:ro" \
  migrate python /app/pilot.py apply < "$PILOT_DIR/roster.json"
```

The [one-off Compose command](https://docs.docker.com/reference/cli/docker/compose/run/) uses the `migrate` service with `DB_ROLE=school_owner` and its [launch adapter](launch.py). It mounts the script read-only and reads the map from standard input. Keep the mapping directory outside the container. Never run this step as a superuser or with the API or grading role.

The first successful run prints `profiles=7 result=created accounts_created=0`. Repeat with the same map to verify `result=unchanged`. This preserves all profiles, including records later created by registered students.

A separate question bank may already exist. Provisioning stops if it finds a different or partial roster, or accounts or learning records without profiles. Preserve the data and verify the deployment target, schema version and map source. After a lock timeout or interruption, pause writes again and recheck with the original map. Do not delete records, edit the schema version manually or generate replacement IDs.

## 3. Issue a separate time-limited teacher token

Run this step only after the school approves teacher access. Use a deployment administrator account with the required permissions. The example creates a dedicated delivery directory under the protected parent and assumes container UID and GID `65532`. Adjust ownership to the school’s container user mapping. Mount only the delivery directory. Keep the student map and database secrets out of that mount.

```sh
TENANT_UUID=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1], encoding="utf8"))["tenant_id"])' "$PILOT_DIR/roster.json")
TEACHER_UUID=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1], encoding="utf8"))["teacher_id"])' "$PILOT_DIR/roster.json")
DELIVERY=$(mktemp -d "$PILOT_DIR/teacher.XXXXXXXX")
chown 65532:65532 "$DELIVERY"
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  -v "$DELIVERY:/delivery:rw" \
  migrate python production_admin.py issue-token \
  --tenant "$TENANT_UUID" --subject "$TEACHER_UUID" --role teacher \
  --hours 8 --output /delivery/teacher-token
```

The [administration command](../production_admin.py) writes the eight-hour token to a new file named `teacher-token` in the delivery directory. Protect the file and deliver it privately to the authorised teacher through a school-approved secure channel. The teacher signs in to the private teacher HTTPS site from the school network or VPN. Never give this token to students or use it as an invite code.

To revoke that teacher’s tokens immediately, use the same UUIDs.

```sh
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  migrate python production_admin.py revoke \
  --tenant "$TENANT_UUID" --subject "$TEACHER_UUID"
```

## 4. Issue individual student invitations

1. In the teacher roster, match all seven nicknames to the seven empty profiles using the school’s private register. For each student, select **Create invite**, then **Copy invite code**. Do not forward a complete sign-up link generated on the private teacher hostname.
2. Give each student the [separate student address](internet/README.md), for example `https://students.example.edu/?login=1`. Replace the example with the school’s configured and verified hostname. Students select **Use invite**, enter their own 24-character code, choose a username and password, then select **Create account**.
3. Each invite is single-use and expires after 24 hours. Renewing an invite invalidates the earlier code. Resetting a registered account invalidates the old password and active sessions. Verify the student’s identity before resetting access, then issue a fresh code privately.
4. Confirm each student can see only their own profile and initially empty revision history. Test a phone and desktop on the same account. Sign out on one device and verify that the other remains signed in. Confirm the student endpoint rejects teacher tokens, teacher routes and personal preview identity selection.
5. Verify [homework edits, private flags and daily review](README.md#v063-release-checks), [feedback practice and retry limits](README.md#v062-release-checks), [teacher feedback acknowledgement and updated revisions](README.md#v061-release-checks) and [homework draft permissions, resume and stale-write protection](README.md#v060-release-checks) with synthetic accounts. Keep external AI permissions disabled until separately approved. School IT must verify the actual domain, TLS, network isolation and backup restoration. The student proxy preflight expects 90 allowed method and path pairs and 210 denial checks. Check that the student gateway requires sessions for Chapter 2 reads and submissions including paper drills on units 1 through 9, accepts `POST /v1/community/rating` only with the session and correct origin, rejects all rating queries, preserves `GET /v1/recall?warmup=true` and blocks `GET /v1/teacher/daily-review` even for a signed-in student. Complete the network checks in the student access guide before opening the endpoint.
