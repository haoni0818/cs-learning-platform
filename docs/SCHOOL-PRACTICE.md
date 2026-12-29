# Practice feedback on the school host

Run **CS Practice AI.cmd** on the configured Windows teacher computer. Open [Past papers](http://127.0.0.1:18111/#past-papers) and use a student account. Keep the console open while using it. This is a loopback application. It still needs network access to the class Firebase project and the OpenAI API. The public static build has no marking endpoint.

## What students see

- Type part labels and working. **Get a hint** requests a short next step without creating an attempt or releasing the scheme. The model selects from 28 fixed questions. The service excludes mark schemes and images from this request. One hint is reused per account and question on a Shanghai calendar day.
- **Submit for AI marking** confirms the student’s ordinary attempt. The school service uses local verified question material, mark allocations and the corresponding marking guide. The student can inspect credit, deductions, a correction and the original mark scheme, revise their answer, or view the last feedback. Only the first missed part opens automatically.
- Scores are for practice. Written code is assessed as text. The marker does not execute it or examine missing screenshots. Unverifiable work can be self-marked. The eight current assignment questions retain teacher release controls.
- Skills identified in missed parts can fill one open slot in a future Daily three. The chapter, due reviews, teacher priorities and active sessions remain in force. Selected programming skills use the existing optional review after the daily tasks. Unmatched work stays in Mistakes. Skill links expire after seven days and independent success clears the recommendation.

## Private setup for IT

Use the Python runtime and pinned dependencies in the application repository. This service serves the existing class site and uses its Firebase Auth, student enrolments, question bank and progress. It does not install accounts, change Firestore rules or sign students in automatically. Replacing Firebase with school SSO will require an identity and storage integration. The local marking service does not grant school network access.

1. Create a private application data directory restricted to the service account. Provision the verified catalogue with its adjacent `catalog.grading` directory, the approved Firebase Web configuration, and a protected screening list of current student names and aliases. Supply the OpenAI key through the server secret manager using `OPENAI_API_KEY_FILE` or the configured Windows user’s protected credential. Keep all these files outside the repository and document root. The Windows launcher uses the existing protected local configuration.
2. Run `python -B scripts/practice_server.py --check` with the intended paths. For a non-Windows host, supply `--names` with a private UTF-8 JSON list of aliases. The screening list must cover the enrolled classes. The default Windows setup reads the existing DPAPI class list.
3. To serve the class, run a single process behind the school’s approved HTTPS reverse proxy on the same host. Use the exact approved external origin, preserve Host, Origin, Authorization and X-Practice-User, and keep the upstream bound to loopback. Route the site root and API together. Disable request body and credential logging and proxy caching. Allow at least 120 seconds for marking and disable proxy retries for POST. Configure school access and content controls before allowing student traffic.

~~~sh
python -B scripts/practice_server.py --port 18111 \
  --origin https://learn.school.example \
  --catalog /private/catalog.sqlite3 --web-config /private/class-web.json \
  --names /private/aliases.json --state /private/practice.sqlite3 \
  --daily-cents 200 --per-student 15
~~~

## Trust and cost controls

The browser sends a draft to the school service only on an explicit hint or marking request. The server checks the student’s Firebase ID token against the per-account Firestore receipt rules. An absent receipt cannot authorise marking. No account ID, class list, previous grade, history or original student scan is included in the model request. Identity screening can miss unrecognised names. Students should omit personal details. Model requests set `store` to `false`. Review [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data/) before deployment.

Private SQLite state contains pseudonymous keys, a keyed digest of the last submission, the latest feedback per student and question and a rolling usage ledger. It does not archive the submitted draft. Feedback can contain short code corrections, so protect the database and backups as education records. On subsequent service requests the host prunes old feedback after 30 days, old hints after the school day and old usage entries after seven days. The student’s existing class progress stores the score and bounded numeric skill links. The original attempt receipt stores a time only.

Sol handles shorter text answers and hints. Astra handles diagrams, long or multi-part answers and Paper 4. The estimates use [OpenAI standard short-context pricing](https://developers.openai.com/api/docs/pricing/) without cache discounts. The default daily reservation threshold is US$2 for this host. Actual charges can differ. Set provider-side spending controls independently. Defaults admit 15 new marking calls and 15 new hints per student per day, 100 calls per host per day, one active call per account and five in total. The latest identical response can reuse its result. Failed or interrupted requests retain a conservative reservation. There is no automatic paid retry.

## Acceptance and recovery

Check an enrolled student and a second account, a protected question, an unattempted hint, a resubmission, a quota refusal and the last-feedback path. Confirm that the student can still self-mark during provider outages. Use teacher-reviewed samples for calibration before relying on scores for formal grading. With the service stopped, the existing public website and assignment submission workflow continue independently.
