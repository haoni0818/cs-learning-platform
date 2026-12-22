# Student HTTPS access

Run this NGINX instance separately on the school’s Linux server. The checks below leave DNS, firewall rules and system services unchanged.

The [Compose deployment](../README.md) publishes HAProxy on `127.0.0.1:8000` only. The student proxy must forward requests exclusively to this address. Never direct it to a personal preview, database or model service. Give teachers a separate, protected HTTPS address.

**Keep port 8000 and all preview ports, including 18086, local.** Only the student HTTPS listener on port 443 should be reachable from the internet. Keep teacher access, PostgreSQL, Redis, administration and monitoring endpoints private.

## Check the configuration offline

Run both commands from the application source root. The first needs only the Python standard library. The second needs the application dependencies. It imports the FastAPI route definitions and compares their methods and paths with the allowlist without starting the application.

```sh
python3 -B deploy/internet/preflight.py
python3 -B deploy/internet/preflight.py --routes
```

For v0.65, expect **94 allowed method and path pairs** and **266 denial checks**. The second command must also report `compared_with_fastapi: true`. New endpoints are blocked by default. Review their authentication and access requirements before adding them to the allowlist.

The v0.64 gateway rules are unchanged. Chapter 1 recall prompts use the existing `GET /v1/card-session` route. For upgrades from releases older than v0.64, regenerate the gateway before enabling flagged question reviews. The existing routes require a student session. Preserve the complete query on `GET /v1/student-path?view=today&journey=true&networks=true` to request the optional lesson and paper summary.

- `GET /v1/feedback-check` requires exactly `attempt_id` (a hyphenated UUID) and `revision` (1 through 2147483647 without leading zeros), in either order. Reject duplicate keys, extra selectors and missing values. Both read and write requests require a student session.
- `PUT /v1/homework-edit` accepts JSON with `attempt_id`, `revision`, `request_id` and `answer`. The API checks the signed-in owner, eligibility and expected revision. The gateway rejects any query. Teacher marking, including the new `answer_revision` check, stays on the staff service.
- `GET /v1/question-flags` lists the current student's flags. `PUT /v1/question-flags` accepts `question_id` and a boolean `flagged`. Both routes reject queries. Keep lists, answers, session data and identifiers out of logs and caches.
- `GET /v1/question-flags/review?question_id=9618_s24_12_q1` accepts exactly one question identifier in the format used by the draft route. Require a student session and reject alternate verbs, duplicate keys and extra selectors. The API verifies the current student's flag. A comparison can return only the learner's own previous answer and any published teacher feedback for it. Held or empty results carry no previous work. The browser requests a comparison only on an explicit action. Do not send the temporary answer or cache the response.
- Verify `/ui/flag-review.js` and `/ui/flag-review.css` are included in the same release as the API. The `--routes` check verifies the page references and asset handlers offline. Require `flag_review_assets` and `flag_review_query` in the synthetic loopback output.
- `POST /v1/daily-path/check` accepts only a JSON body. Preserve the optional `start_variant` for a selected item. The API validates it against the signed-in student's plan. The loopback output must include `homework_edit_body`, `question_flags_verified` and `daily_variant_body`.
- `POST /v1/feedback-check` accepts no query. Forward the original JSON with `attempt_id`, `revision`, `token`, `answer` and `request_id`, including the session tag and origin headers. The application checks ownership, the current teacher revision and remaining tries. Keep identifiers, tokens, answers and responses out of logs.
- Verify `/ui/feedback-check.js` and `/ui/feedback-check.css` are served from the reviewed build. Require `feedback_check_assets` and `feedback_check_query_and_body` in the synthetic loopback result.
- Preserve `GET /v1/followups?checks=true` for the signed-in student's unread teacher feedback. `PUT /v1/feedback-read` accepts no query. Forward the original session, session tag, origin and JSON body containing only `attempt_id` (UUID) and `revision` (integer from 1 to 2147483647). The API verifies the student, attempt ownership and current teacher revision. Reject other verbs and all query selectors. Confirm `feedback_read_body` in the synthetic loopback check. Do not capture read identifiers or request content in logs.
- `GET /v1/homework-draft?question_id=9618_s24_12_q1` accepts exactly one supported question identifier. The raw value must match `^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$`. Reject bare reads, extra or repeated keys and account selectors. The API verifies the student's active assignment.
- `PUT /v1/homework-draft` accepts no query. Forward the original JSON with `question_id`, `version` and `answer`. Preserve whitespace, session tag and origin. Allow up to 12,000 characters within the 64 KiB request cap. Keep access logs, payload tracing and caches disabled. Never store student text in URLs or metrics.
- Verify static delivery of `/ui/homework-editor.js` and `/ui/homework-editor.css`. In the synthetic loopback check, require `homework_assets` and `homework_query_and_body` to be true. Use real student-role checks only in a separate staging environment with synthetic accounts.
- `POST /v1/community/rating` accepts a JSON body with `question_id` and an integer `stars` from 1 through 5. Forward the session, session tag, origin and body unchanged. Reject other methods and any query. The API checks the student role and requires an eligible marked attempt. Replies use `POST /v1/community` with a `reply_to` field. Keep moderation private. Do not log request bodies.
- `GET /v1/paper-drill` defaults to Chapter 1. The optional `chapter` may be 1 or 2. Omit `unit` or use 0 for the overview. Accept units 1–6 on Chapter 1 and 1–9 on Chapter 2. Accept either parameter order. Reject leading zeros, duplicate keys, additional selectors and unsupported values.
- `POST /v1/paper-drill/check` accepts no query. Forward the original JSON body, session tag and origin without logging answers. The API validates `chapter` (default 1), `unit` (a topic, never 0), `key`, `tries`, `request_id` and `answer`. Never send a database unit such as 101.
- Confirm `?chapter=2&unit=9` and `?unit=9&chapter=2` reach the same upstream path and carry the original query. Reject `?unit=9`, `?chapter=2&unit=10` and any request for another learner.

- `GET /v1/chapters/2` accepts no query or a single `?unit=N` with an integer from 1 to 10 and no leading zero. Keep all other chapters and paths under this prefix blocked.
- `POST /v1/chapters/2/check` takes the answer and request ID in the JSON body. Forward the original body, session tag and origin. Do not allow query parameters or record the body.
- Using synthetic accounts, confirm the gateway returns 401 on a read without a cookie, 403 for a write without the correct origin and 404 for a learner selector, invalid unit, repeated unit or wrong method. Confirm that the application rechecks the session and keeps two students’ progress separate.

Chapter 1 warm-ups use the existing authenticated `GET /v1/recall` route. Preserve `?warmup=true` exactly, including at any upstream school proxy. The plain request must keep its previous behaviour. The route comparison checks that `warmup` is an optional boolean that defaults to false. Never add a new public warm-up path or a separate login. Keep the response private with `Cache-Control: no-store`.

The v0.56 teacher report uses `GET /v1/teacher/daily-review` only on the private teacher service. Keep that route outside the student allowlist. The preflight checks that the private route supports only GET and that the public proxy denies it. Verify a 404 through the student gateway, including with a valid student cookie. On the private service, verify a signed-in student receives 403 and a teacher sees only their own class. Keep report responses out of caches and logs.

When upgrading from v0.54 or earlier, regenerate the student gateway for `GET /v1/daily-path/history`. This requires a student session. Accept only the bare path, `?day=YYYY-MM-DD`, or `?day=YYYY-MM-DD&step=0&before_round=9` in that order. Steps are 0, 1 or 2. A cursor is a positive decimal integer without leading zeros. The edge checks the syntax and a ten-digit limit. The application validates the date, 28-day window and maximum cursor of 2147483647. Keep the existing `GET /v1/daily-path?guided=true&quick=true` route. Preserve allowed query strings and disable shared caching.

Use two synthetic students with different history on the same day. Verify the application enforces session ownership on both initial and earlier pages. The gateway should return 401 without a cookie, and 404 for history writes, teacher paths, duplicate parameters and learner selectors. A cookie-shaped value still requires application authentication. Keep request details and dates out of logs.

For upgrades from v0.52 or earlier, regenerate the student configuration. Authenticated students need `GET /v1/quick-checks/current`, `GET /v1/quick-checks/{id}` and `POST /v1/quick-checks/{id}/answer`. Keep `POST /v1/teacher/quick-checks` and `PUT /v1/teacher/quick-checks/{id}/cancel` private. Test with two synthetic accounts. The second student must be unable to read or answer the first student’s check.

Keep `GET /v1/community/quest` and the seven timed practice operations. Allow `GET /v1/timed`, `POST /v1/timed/start`, `GET /v1/timed/{id}`, `POST` to its `/save` and `/finish` paths, and `GET` and `POST` to its `/results` path. Finishing seals answers. Only a separate request to `POST /v1/timed/{id}/results` submits work for marking.

On a Linux host with NGINX and OpenSSL installed, run the separate loopback check.

```sh
python3 -B deploy/internet/loopback.py
```

The check creates a disposable certificate in a temporary directory and starts a synthetic backend and temporary NGINX on random loopback ports. It runs `nginx -t`, then checks TLS, rejection of incorrect hostnames, blocked teacher and token access, registration and login requests, rate limits, cookie forwarding, request size limits, allowed repeated query values, history paging and rejection of history writes. It checks the Chapter 2 query and request body, rejects unexpected selectors and verifies exact forwarding of the authenticated warm-up query and rejects anonymous reads and POST requests to that URL. It verifies the teacher daily review is blocked and checks timely delivery of the first server-sent event (SSE). A separate local listener checks the private WebSocket upgrade and subprotocol headers.

The check stops the temporary processes and listeners and removes the certificate when finished. It uses no school certificates, accounts, student records or external services. Validate real sessions, firewalls, the teacher VPN, the public certificate chain and voice inference separately.

## Generate a standalone configuration for IT review

Replace the example with the dedicated hostname assigned by the school. Use the standard HTTPS port. Supply just the DNS name, without a scheme, port, wildcard or path. Save the output in an administrator-only directory. This command only generates the configuration.

```sh
python3 -B deploy/internet/preflight.py --routes --render students.example.edu > student.nginx.conf
```

- **Listener.** Run the complete configuration as its own instance on a dedicated address with port 443 available. Do not paste the file inside an existing `http` block or share the listener with other sites. The template listens on IPv4. If the school needs IPv6, verify listener restrictions for both the default server and the student server before enabling it.
- **Certificates and permissions.** The default certificate chain is `/etc/school/tls/fullchain.pem`. The private key is `/etc/school/tls/private.key`. Restrict key access to trusted administrators and the NGINX master process. Set a dedicated runtime directory as the NGINX `-p` prefix for the PID file and temporary directories. Verify that workers run under a restricted account. Arrange certificate renewal and expiry alerts.
- **Traffic.** Terminate TLS directly at this endpoint and preserve the configured hostname. Avoid intermediate proxies that log query parameters, inject scripts or share cached responses. Keep the application and preview ports listed above private.
- **Validation.** Keep the student endpoint closed. Have an administrator install the proposed configuration and run `nginx -t -p /var/lib/cs-students/ -c /etc/nginx/student.nginx.conf`. After this passes, complete the isolated checks below and follow the school’s release process. Do not test public authentication by browsing directly to port 8000.

## Student login and access controls

Students open `https://students.example.edu/?login=1` on the school’s verified hostname. Each student registers with a one-time code issued privately by the teacher and then signs in with a username and password. If the teacher site generates an invitation link on a private hostname, send the student only the public student address and the code. Keep any invite link in its existing URL fragment format. Never put a code in query parameters.

The public proxy rejects `Authorization` and `X-CS-Workspace` headers. Teacher routes and token access remain blocked even if a legacy login control appears. Anonymous visitors can access only the login page, permitted static resources and the registration and login endpoints.

NGINX checks Host, SNI, method, path, Origin and the format of the session cookie. The application checks session validity and expiry, account status, role and class permissions against the database. The proxy forwards only explicitly listed headers, including `X-CS-Session-Tag` so the application can reject stale tabs after an account switch.

Registration and login share a limit of 15 requests per minute per source address, with a short burst allowance. The application also enforces Redis rate limits. Ordinary study has no concurrent seat limit. Preserve `X-CS-Session-Tag` so the server can reject stale tabs after an account switch. The tag cannot authenticate a request. Test simultaneous sign-ins and password retries if a class shares one public IP address.

## Privacy and service limits

- Request bodies are limited to 64 KiB. SSE responses use neither caching nor buffering. Allow `/v1/attempt-events` to send keepalives every 15 seconds. Each event signals the browser to fetch authorised updates. Keeping the stream open does not extend the login.
- The standalone instance disables access logging and discards error logs that could contain request details. Monitor anonymous status codes, latency and resource use. Check that hosts and upstream services do not record request bodies, URL parameters, cookies, authorisation headers or WebSocket subprotocols. Reproduce faults in isolation and keep debug logs off during real classes.
- The student endpoint disables the microphone and all voice routes. Voice admission and lease renewal currently require a separate student token. The private service permits one call per learner and five calls across all workers.
- Host the private teacher site on a separate hostname and address behind school network or VPN controls. The [internal NGINX example](../nginx.example.conf) supports teacher review and large uploads.
- If the school has approved legacy student voice on a separate private site, its HTTPS `server` block may use the [private WebSocket snippet](private-voice.inc). Restrict authorisation and one-time ticket endpoints to approved users. The snippet provides no network isolation. Never add it to the public configuration.

## Before opening access

1. Use two synthetic student accounts and a test teacher identity. Check registration, sign-in, account switching, password reset, revocation of old sessions and sign-out. Verify that the actual backend rejects expired or forged cookies and that the proxy blocks teacher routes, token access and preview headers.
2. On the school network, verify DNS, the certificate chain, the Secure, HttpOnly and SameSite cookie attributes, original exam images, private revision, question discussions and automatic updates after moderation. Use seven synthetic accounts together. Confirm progress after switching devices, independent sign-out and isolation after an account switch. From a public connection, confirm every unintended port is unreachable.
3. Rehearse rollback with synthetic data. To stop student access, close the student endpoint while preserving controlled teacher access and the database. Never redirect traffic to a local preview.

NGINX references cover the default server’s [TLS handshake rejection](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_reject_handshake), [proxy buffering and forwarded headers](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering), [private WebSocket proxying](https://nginx.org/en/docs/http/websocket.html) and [request rate limits](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html#limit_req).
