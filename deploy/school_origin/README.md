# School gateway

Use a dedicated school HTTPS hostname for this app alone. The browser loads local assets and calls same-origin Auth, token refresh and Firestore routes. The school server forwards each request over TLS to the existing Firebase project. Firebase authenticates the user and enforces the existing rules. No administrative credentials are used.

## For an existing package

Unpack into a private directory. Stop the service before changing its origin. Run the command below with the dedicated HTTPS address assigned by IT. The bundled example hostname is a placeholder. The command updates the student and teacher pages, script version and server configuration together. Continue with IT deployment.

~~~sh
node configure-origin.cjs https://cs.school.example
~~~

## Build from source

From the repository root use Python 3.10+ and an approved static classroom export. The builder accepts a direct classroom build or its staged public directory. It omits the empty Pages marker. For a smaller download build the student site with `--compact` as described in `docs/VERCEL.md`. Set the actual hostname and a new output folder outside source control.

```sh
python scripts/build_school_origin.py --input /path/to/classroom/public --out /path/to/new/site --origin https://cs.school.example
node --test deploy/school_origin/test_origin.cjs tests/test_school_encoding.js tests/test_school_delivery.js
```

Keep the entire resulting folder private. Only the server's allowlisted assets are public. The server reads the existing Firebase Web identifier from config.json. Never serve that folder through a static web server.

## IT deployment

The server prepares Brotli and gzip versions of the main static scripts before listening. Other static files are held in memory on first use. Replace the complete package and restart the service when updating. Keep response caching disabled at the proxy. Forward the browser's `Accept-Encoding` and preserve `Content-Encoding`, `Vary` and `Cache-Control` on responses. Avoid recompressing encoded content.

The browser can reuse a versioned static asset for one hour when its query matches the shipped file. Pages, unversioned resources, sign-in and database responses use `private, no-store`. A version mismatch returns HTTP 409. Reload the page to request the current build.

1. Run `node server.cjs` inside the generated folder using Node.js 22+ under a dedicated unprivileged account. It listens on 127.0.0.1 with PORT defaulting to 8080.
2. Terminate TLS on the same machine. Forward the entire hostname, including the original Host, Origin, Authorization, method and unmodified path. Reject ambiguous paths at the edge. Disable response caching, request body capture, disk buffering and access or debug logs on this hostname. Apply school access controls, request rate limits, a 4 MiB request limit and connection limits. This server sees passwords and bearer tokens in transit.
3. Check school access to identitytoolkit.googleapis.com, securetoken.googleapis.com and firestore.googleapis.com over HTTPS. Confirm existing Firebase key restrictions allow the school's egress. Verify sign-in, refresh, draft recovery, a synthetic submission and teacher access with approved test accounts before rollout. Existing local drafts and saved sign-ins stay with their original browser origin.

The gateway uses built-in libraries. Hosting, network and Firebase quotas still apply. Firebase data stays overseas. Mainland connectivity depends on the server's network. This package provides no transport guarantee, data migration, offline authentication, AI backend or WeChat service. External links and existing QR codes can still lead outside the app when followed.
