# OpenAI Realtime voice tutoring

From a practice question, select **Voice tutor**, agree to share this session's audio and the current public question with OpenAI, then select **Start call**. Students can also sign in to the standalone voice page with a student token. The practice page passes a single-use ticket only to a verified window on the same origin. The school's server holds the project API key throughout.

## Configuration

Set `OPENAI_API_KEY` or `OPENAI_API_KEY_FILE` on the server. Use the school administration command to grant the test student the `voice` permission. Voice tickets currently require a server-issued bearer token. Signing in with an account session alone does not enable voice tutoring.

The default model is `gpt-realtime-2.1-mini`. Set `OPENAI_REALTIME_MODEL` to another Realtime GA-compatible model available to the school project. The server connects to `wss://api.openai.com/v1/realtime` with standard TLS verification and bearer authentication. The API key stays out of the browser and Redis. See the [OpenAI Realtime WebSocket guide](https://developers.openai.com/api/docs/guides/voice-websockets?voice-api=realtime) and [model guide](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini).

The voice service permits up to five simultaneous calls across all API processes, one per student. Only opening a voice stream uses a slot. Signing in, studying, submitting work and requesting a voice ticket leave all slots available. A sixth call receives HTTP 429 at the WebSocket handshake. Everyone can continue studying while the five calls are active. A second call by the same student receives HTTP 409. Teacher accounts cannot start calls.

Each ticket expires after 30 seconds and can be redeemed once. Each student can request at most 12 tickets per minute. A missing school project key returns HTTP 503. Missing voice permission or consent for the call returns HTTP 403. Test deployments may terminate HTTPS at a proxy. Browser microphone access requires a secure context or a loopback address. In production, configure the ASGI service to accept incoming WebSocket messages up to 4,800 bytes with a queue length of 8.

## Audio and privacy

The browser captures and plays 24 kHz, 16-bit, little-endian mono PCM. After receiving `session.created`, the server sends `session.update` and checks the input and output sample rates reported in `session.updated`. Only then does it enable the browser microphone. The client sends audio via `input_audio_buffer.append` and receives it via `response.output_audio.delta`. OpenAI detects turns and generates speech directly. Each reply is capped at 1,024 output tokens.

When the student starts speaking, `server_vad` interrupts the current reply. On `input_audio_buffer.speech_started`, the server tells the browser to stop queued playback. The browser reports the number of milliseconds already played. The server uses this value in `conversation.item.truncate` so the next turn retains only what the student heard. The status in `response.done` determines whether generation completed. The server handles cancellations and incomplete output separately. See [Realtime conversations and interruptions](https://developers.openai.com/api/docs/guides/realtime-conversations).

The server shares live microphone audio for the call the student started, teaching instructions and the selected public question with its maximum mark. Accounts, raw records, past answers, teacher feedback, Student Memory and mark schemes stay at school. **Audio can identify a speaker.** Before opening the microphone, the interface reminds students to avoid saying names or contact details. The platform saves neither session audio nor transcripts. Provider processing depends on the school's OpenAI project settings. See [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data).

## Ending calls and handling failures

The server owns a dedicated upstream WebSocket for each caller. It closes the upstream connection before releasing the voice slot when a call ends, the connection drops, input is idle for too long or the call reaches 15 minutes. The same applies if the caller signs out with their bearer token, the token expires, voice permission is revoked or Redis or PostgreSQL validation fails. The interface confirms closure once the server has closed the connection.

When issuing a ticket, the server temporarily records a token digest, purpose and learner scope within the school environment. It checks these when the ticket is redeemed and at each 10-second lease renewal. A voice lease expires within 30 seconds of a process crash. If Redis starts empty, a 35-second recovery window prevents the platform from exceeding capacity while previous leases might still be active. Exclude `Authorization`, `Sec-WebSocket-Protocol` and message bodies from proxy logs.

## Acceptance checks

### Local contract check

Set `CS_VOICE_TEST_POSTGRES` and `CS_VOICE_TEST_REDIS` to loopback test connection strings. Run `scripts/realtime_voice_contract.py` with PostgreSQL temporary tables, a dedicated non-zero Redis test database, an ASGI WebSocket and local GA event fixtures.

Coverage includes five simultaneous calls, a sixth ticket followed by a rejected sixth stream, duplicate sessions, ticket replay, consent and permission checks, 24 kHz synthetic audio, truncation after interruption and slot recovery. It verifies that signing out invalidates outstanding tickets and closes the old socket at the next permission check, even after a new ticket is issued. Revoking and restoring voice permission also closes the old socket. Add `--browser` to use Playwright and Chromium's virtual microphone to check consent, capture, the playback position at interruption, call termination and consent reset.

### Paid live check

The command `scripts/realtime_voice_live.py --api-url http://127.0.0.1:8000 --send-synthetic-to-openai` runs one paid synthetic audio session by default. With `--sessions 5`, supply five distinct authorised synthetic student tokens on standard input, one per line. All ready sessions send the same fixed synthetic question from the repository at the same time.

The tool reports completed calls, success rate, failure types, each session's latency from the last non-zero input sample to the first non-zero response PCM sample, the number of measurable sessions and p95. Use `--output` to save the report. These timings come from the test client. Check classroom speakers, browser playback queues, wireless networks and perceived delay separately. By default, the browser sends 1,920 bytes of PCM every 40 ms. The 4,800-byte upstream frame limit accommodates 100 ms.

## GPT-Realtime-2.1 mini synthetic audio results

On 14 December 2026, five independent connections used the school project key and production session setup code to send the same synthetic English question directly to OpenAI in parallel. All five received audible audio and completion events. First-audio latency ranged from 1.219 to 1.618 seconds. Replies averaged 5.31 seconds. Timing began at the last non-silent sample in the fixed file and ended at the first non-silent response received by the client. These results cover one standalone model check. Browsers, school networks, long conversations and other languages need separate measurements.

Current instructions ask the tutor to give one targeted hint or explain the most relevant concept in one short English sentence, adding detail on request. The output cap is 1,024 tokens per reply. The script records text, audio, cached and reasoning usage counts supplied by the provider. Reasoning tokens are part of the output breakdown. Count them only once when combining modalities. See the test record (local record, not in this repository).

## Five-session platform retest in v0.24

The school API issued tickets for five WebSocket sessions connected to the live `gpt-realtime-2.1-mini` model. All five fixed synthetic English inputs received audible replies and completion events. The p95 from ticket request to upstream readiness was 2.314 seconds. From the end of speech to the first non-silent response, p50 was 1.255 seconds and p95 was 1.588 seconds. With five samples, p95 equals the maximum observed value. This check excluded physical microphone capture, speaker playback and campus network delay. See the machine-readable report (local record, not in this repository).

## Earlier GPT-Realtime platform checks

The school project ran two rounds of five concurrent calls through the running platform. Every call used the same fixed synthetic English question. In the first round all five received audio, but all five finished with an upstream status of `incomplete`. The client did not record the termination reason at that time. For the retest, the application raised the per-reply limit from 256 to 1,024 tokens and asked the tutor to explain one step in two or three sentences. The test client began recording termination reasons and usage counts from the provider.

All five retest sessions received audible replies and `completed` events. Each reply used 318–401 output tokens. The p95 from ticket request to service readiness was 1.40 seconds. From the last audible input sample to the first non-silent response, the median was 1.07 seconds and p95 was 1.31 seconds. With five samples per round, nearest-rank p95 equals that round's maximum. Student devices, speakers and wireless connections can still affect the experience.
