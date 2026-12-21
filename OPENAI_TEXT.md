# OpenAI text tutoring and evaluation

In the production API, students use `POST /v1/attempts/{attempt_id}/tutor` to discuss their own submitted work. Teachers manage the syllabus mappings for their class. School administrators use `ai_permissions.py` to grant or revoke the `tutor` permission for each student. The client must obtain explicit consent for every turn.

The server uses the Responses API. The default model is `gpt-6-luna`. Set `OPENAI_TEXT_MODEL` to override it. The server reads the API key through `openai_settings.api_key()`.

The platform uses `none` reasoning effort for text tutoring with Luna and `low` for structured marking. If the school selects `gpt-6.2-sol` for `OPENAI_GRADING_MODEL` or `OPENAI_TEXT_MODEL`, the service uses `low` for that model. The server selects one model per task. Marking falls back to the text model if no separate marking model is configured.

On 14 December 2026, a direct Responses API check used an original binary question. Luna gave a correct place-value hint in 3.75 seconds. In 2.68 seconds, it identified that only one of two answers was correct and returned a suggested mark of 1/2, a quotation and a hint category for checking the calculation. This was a single example. The check sent no school question bank material or student data. See the [evaluation record](eval_data/economy_model_checks.json).

## What the server shares

The request body contains `request_id`, `message`, `consent` and `include_answer`. The server requires `consent=true`. The default for `include_answer` is `false`.

Once the student confirms that the message contains no identifying details, the server may send the question, maximum mark, student's message and limited numerical evidence and status values relevant to the question or topics verified by the class teacher. If the student opts to share the current answer, the server screens it separately. The model can receive at most four previous turns. They must come from the same attempt, use the same permission version and cover the same evidence and answer-sharing choices.

The server builds model input from an allowlist of fields. Tenant and student identifiers, raw records, hidden marking criteria, free-text teacher comments and legacy conversations stay at school. Before sending, the server checks for common patterns such as self-introductions that include names, contact details, some address formats and national identification numbers. A match returns HTTP 422 so the student can edit the message and try again. These checks cannot reliably detect every form of identifying information. Consent for each turn and school permission for each student remain necessary.

If permissions or learning evidence change while a request is in progress, the application withholds the affected response and prompts the student to start again. **The school cannot retract content already delivered to OpenAI.**

The server sends text requests only to `https://api.openai.com/v1/responses`. It disables redirects, enforces `store:false` and maps quota problems, rate limits, service refusals and timeouts to predefined diagnostics. Model output cannot publish an official grade. The `store:false` setting controls Responses application state. Provider abuse-monitoring logs have separate retention rules. The school should verify its account settings. See the [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create), [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) and [default model guide](https://developers.openai.com/api/docs/models/gpt-6-luna).

## Running an evaluation

```sh
python eval_harness.py run --label offline --output /private/eval/offline-new.json
python scripts/school_model_eval.py --allow-synthetic-api --output /private/eval/openai-new.json
python eval_harness.py compare /private/eval/offline-new.json /private/eval/openai-new.json
```

**The second command requires the school server's key and incurs OpenAI usage charges.** This entry point permits only the bundled synthetic data whose content hashes have been verified. The 10 tutoring examples and 14 marking examples share a limit of 24 calls. The evaluation uses the production text request builder and transport. Results summarise response status, usage, latency and deviations from the synthetic reference marks. The school still needs an independent review of the teaching content before launch.

On 14 December 2026, an earlier school tutor integration using GPT-4.1 mini handled a separate synthetic request through a live OpenAI project. The student asked for a hint limited to place values in a three-bit binary number. The tutor explained the three powers of two from the most significant bit to the least significant bit in 3.94 seconds. Replaying the same request returned the stored response in 9.6 milliseconds. This single-question check exercised the actual tutoring workflow.
