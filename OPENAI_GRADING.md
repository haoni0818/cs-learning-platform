# OpenAI marking and teacher review

## Marking and rechecks in v0.26

The marking worker reads two settings. Standard deployments use `SCHOOL_MARKING_POLICY=ms` and `SCHOOL_GRADING_RECHECK=0`. The local preview uses `school` and `1` respectively. Restart the worker after changing either setting. Student results still use the v2 response format. The private result records `marking_policy` and, for a recheck, the first failure type in `recheck_reason`.

The school policy applies only to `9618_s22_23_q4` for test data and `9618_w24_22_q7` for repetition arrows on a structure chart. The prompt excludes individual marking decisions, names, past marks and evaluation reference answers. Other questions follow their original mark schemes with reminders specific to the question type. If students label every part at the start of a line, the server checks each quotation against the corresponding section of the answer. For missing or incomplete labels, it checks quotations against the whole answer.

With rechecks enabled, an authorised past-paper question can receive one additional model call if a quotation or marking point is invalid, evidence is contradictory or duplicated, marks do not add up, or the provider explicitly reports that the output token limit was reached. The worker handles the recheck within the same job. Before sending, it checks the lease, whether the teacher has published a result and whether the original permission version is still valid. It uses only the original input, excludes the first response and limits the number of marking points for each part. The server adds and verifies the individual marks. Refusals, expired permissions, uncertain response status and timeouts do not trigger a recheck. If the recheck fails, students see no unverified mark. Confirmed rate limits follow a separate backoff policy.

For `9618_w21_22_q3`, the local screening copy recognises the type separator in the standalone pseudocode declaration `DECLARE StudentID : STRING`. The original text is still checked for names on the class roster and other identifiers. This exception does not exempt actual student IDs, assignments or comments from screening.

## Student actions

| Action | Submission flags | What the student sees | Teacher queue |
|---|---|---|---|
| AI feedback | `practice_only=true` and `ai_grading_consent=true` | Verified practice mark, breakdown and feedback | No |
| Save | Only `practice_only=true` | A saved answer that can be reopened from history | No |
| Send to teacher | Both flags set to `false` | Marks and comments appear automatically when the teacher publishes them | Yes |

The server creates the answer and marking job in one transaction. Retrying with the same request ID cannot create duplicate jobs. AI feedback requires the school's `grading` permission and the student's consent for this submission. The server checks the permission version. Revoking permission invalidates earlier AI suggestions. Granting it again leaves old jobs inactive. Students see their own results. Teachers can see practice progress in the class view.

## Mark schemes and privacy

All 970 questions link to the corresponding question paper, mark scheme and maximum mark from the same version. The server enforces limits by part for 844 questions and by whole question for 126. Marking requires images for 658 questions and only text for 312. See [Building the marking materials](QUESTION_BANK.md). If materials are missing or fail validation, the system must never guess the missing evidence. For questions that involve running a program, it assesses only the submitted work.

Set `OPENAI_GRADING_MODEL` to choose a marking model. The default is `OPENAI_TEXT_MODEL`. The server uses the OpenAI Responses API with `store=false`. It sends only the question, marking criteria, maximum mark, necessary diagrams and current answer. It excludes student identifiers, name mappings, prior records and teacher comments. Local rules block common identifiers but cannot recognise every name or personal account. **Remove identifying details before submitting an answer.**

Checks cover the permitted mark range, the sum of awarded marks, quotations from the answer and any applicable limits by part. Students see a separate feedback field once validation succeeds. After a failed check, the answer remains available for correction or submission to a teacher. A published teacher mark takes precedence for that answer. Older clients can still use the teacher-assisted marking route.

## Worker operation

Run `python production_admin.py worker --concurrency 4` to start four asynchronous processing loops. Multiple workers can share one PostgreSQL database. Each job acquires a lease. Immediately before the model call, the worker checks school permission, consent for the submission and whether the teacher has marked the work. It releases pooled database connections and row locks during the call. To save a suggestion, the worker checks the lease token, expiry and current permission in a conditional update. If permission is revoked after sending, the platform discards the returned suggestion.

| State | Behaviour |
|---|---|
| `pending` | Waiting for the first claim or the next permitted retry. |
| `claimed` | A worker holds the lease and has yet to record an intent to send. Another worker can take over after expiry if the first stops. |
| `sending` | The worker has recorded its intent to send. If the deadline passes without a reliable response, automatic marking stops to avoid charging twice for a request with an uncertain outcome. |
| `complete` | The answer was saved only, or a marking result passed validation. Check the submission flags to distinguish them. |
| `manual` | The answer is preserved. Students can send independent practice to a teacher. Teachers handle work already submitted to them. |

After a confirmed rate-limit rejection, the worker honours both `Retry-After` and exponential backoff. Each job can be claimed at most three times. Automatic calls stop for waits over one hour, credential or quota problems, timeouts and requests with unknown outcomes. The `--once` option processes currently eligible jobs and exits. Monitor the backlog by state and `next_run_at`. Keep request bodies, model output and keys out of logs. See [OpenAI error codes](https://developers.openai.com/api/docs/guides/error-codes/).

## Verification

Set `GRADING_TEST_DATABASE_URL` to a dedicated PostgreSQL test database, then run `python -m unittest discover -s tests -p test_production_grading.py -v`. Follow the deployment guide to run `python -m deploy.recovery_drill` for data and marking job recovery checks on the current release.

Local regression checks use real PostgreSQL transactions and synthetic HTTP responses. They cover permission denial, concurrent claims, releasing row locks while waiting for the provider, discarding results after revocation, rate-limit backoff and retry limits, late responses, missing credentials and incorrect quotations.

The full-bank evaluation (local record, not in this repository) used real questions and a simulated model. A separate original diagram question (local record, not in this repository) sent to OpenAI received the expected 1/2 and a correction hint. No real student profiles were sent. This version also includes a de-identified mock exam evaluation (local record, not in this repository). Independent validation on unseen papers is still needed.
