# Student learning evidence exchange v1

The school's learning records project uses this interface to publish approved evidence. The receiving module is `student_memory_exchange.py`. The protocol version is `school-learning-evidence/v1`. Historical marks and topic judgements retain their original teaching context. A single mark never automatically raises a student's mastery level.

## Sources and responsibilities

The local source documentation includes `Student_Learning_Tracker/README.md` and `AI_Teaching_Platform/mvp/student/grading_result.schema.json`. In the tracker, `SUBMISSION_LOG.md` holds marking evidence, `MASTERY_MATRIX.md` holds topic judgements and `students/` contains individual profiles. The records project manages these source files, human review, the mapping between people and pseudonyms, and stable record IDs. Integration work consulted only general documentation and field definitions, using directory metadata to locate marking archives.

The records project publishes approved JSONL files to a separate handover directory within the school. It can write a temporary file and rename it atomically when complete. A platform administrator imports one published batch at a time using a local file path. The platform never monitors the source directory.

The records project assigns a random UUIDv4 to each learner. When issuing a school account, the administrator binds the same UUID to the learner's token. **Never derive UUIDs from names, student numbers, email addresses or simple hashes of these values.** Only the school keeps the identity mapping. Each file belongs to one tenant. The import command specifies the tenant separately. Records in the file must omit tenant fields.

## File format

Use UTF-8 without a byte order mark, with one JSON object per line. Each file may contain up to 1,000 lines of at most 2,048 bytes each. The importer accepts only the fields defined below for each record type.

Assign one UUIDv4 per logical record. To correct a record, retain its ID and increase the integer `revision`. For a matrix judgement, use a single stable record ID for each learner and topic pair. The platform uses revisions to determine order, regardless of position in the file.

| Field | Required value or meaning |
|---|---|
| `version` | Always `school-learning-evidence/v1`. |
| `record_id`, `learner_id` | Two independently generated random UUIDv4 values, lowercase and hyphenated. |
| `revision` | Integer from 1 to 2,147,483,647. |
| `operation` | `upsert` publishes or corrects a record. `withdraw` removes it from use. |
| `review` | Published records require `teacher_confirmed`. The publisher must hold explicit evidence of human review. |
| `observed_on` | Date of the evidence in `YYYY-MM-DD` format. |
| `quality` | Tracker labels Complete, Partial and Insufficient map to `complete`, `partial` and `insufficient` respectively. |
| `assistance` | Use `independently_checked` for independent verification, `assisted` when help was used and `unknown` by default. |
| `kind` | Either `reviewed_marks` or `topic_judgement`. |

### Reviewed marks

A `reviewed_marks` record also contains the following fields.

| Field | Format |
|---|---|
| `question_id` | A question identifier such as `9618_s22_13_q1`. |
| `question_part` | An empty string for the whole question, or a label such as `(a)` or `(a)(iii)`. |
| `awarded_marks` | Integer from zero to the maximum mark, inclusive. |
| `max_marks` | Integer from 1 to 200. |

The publisher can pass an existing marking object and the teacher-confirmed final mark to `project_examiner()`. This adapter reads `asset_id`, `question_part` and `max_marks` from the previous format. An AI-generated `needs_teacher_review=false` flag alone provides no evidence of human review.

### Topic judgements

A `topic_judgement` record also includes `topic_ref` and `judgement`. The publisher maps the topic to a numbered Cambridge syllabus reference such as `9618/4.1`. Tracker labels Not Assessed, Needs Review, Developing and Secure map to `not_assessed`, `needs_review`, `developing` and `secure` respectively. The `project_tracker()` adapter accepts the English labels used in tracker documents.

A Secure judgement requires independent verification and evidence quality of at least Partial. Insufficient or unassessed records can supersede older judgements. The teaching API withholds their contents.

### Withdrawals

A withdrawal contains only `version`, `record_id`, `learner_id`, `revision` and `operation`. It clears the current structured content and retains the row identifiers, revision and a fixed withdrawal digest. Replaying an older batch cannot restore withdrawn content. The deployment operator remains responsible for retaining database backups and deleting them on expiry.

## Importing a batch

Set `DATABASE_URL` for the school's PostgreSQL database and run `python production_admin.py migrate`. The following commands use the two synthetic records included in the package and a test tenant.

```powershell
python student_memory_exchange.py examples/school_evidence_v1.jsonl --tenant 0bbb5394-648c-4e7f-afc9-8dd283a92efd --validate-only
python student_memory_exchange.py examples/school_evidence_v1.jsonl --tenant 0bbb5394-648c-4e7f-afc9-8dd283a92efd
```

After structural validation, the importer writes the entire batch in one PostgreSQL transaction. It counts duplicate deliveries as `replayed` and older revisions as `stale`. The whole batch rolls back if the same revision contains different content, a record changes learner, or another record ID duplicates a judgement for the same learner and topic.

The importer reports only counts or errors that omit raw field values. Teaching materials, names, free-text teacher comments, answers, chat logs, audio and personal profile paths are outside the contract.

## Teaching API and privacy

The teaching API calls `memory_context(conn, tenant_id, learner_id, question_id, topic_refs=...)` for the signed-in learner. Each call returns up to three reviewed marks for the current question and up to three topic judgements matching the server's syllabus mapping. If a mapping is missing, the corresponding section is empty.

The response contains only the marks, question labels, review quality, assistance status and judgements needed for teaching. It preserves the meanings of Partial, `assisted` and `unknown`. **Random identifiers are pseudonymous personal data.** Keep actual batches, the database and all backups in an approved school environment.

For integration tests, point `MEMORY_TEST_DATABASE_URL` at a test database and run `python -m unittest discover -s tests -p test_student_memory_exchange.py -v`. The test creates synthetic records in an isolated schema with a random name and removes the schema afterwards.

## Local Grade 11 revision view

A read-only school adapter checks archive summaries against the class roster and combines multiple sources for the same assignment or assessment. Original materials stay within the school. For each student, the adapter calls `revision.save_snapshot(conn, tenant, learner, data)`. The `data` object contains `materials`, `records` and `topics`. Each record includes a date, title, mark for display, provisional status and review points. A review point receives a `question_id` only after its question number has been verified.

The `school_revision_profiles` table uses the class and random learner ID as its key. Repeat synchronisations compare digests of sorted JSON. Conflicting marks across sources, unresolved materials or roster changes stop the import and roll back the entire batch. The platform stores review flags and warm-up results separately in `school_revision_notes` and `school_revision_checks`. Later synchronisations preserve practice progress.

| Endpoint | Scope |
|---|---|
| `GET /v1/revision` | The session determines which student's records to return. |
| `PUT /v1/revision/items/{item}` | Students can update only their own existing review points. |
| `POST /v1/revision/check` | School-side rules check the answer locally. |
| `GET /v1/teacher/revision` | Teachers can access only their class. The preview is available only when a local name mapping is configured. |

Revision summaries stay out of model context and never automatically produce confirmed grades or mastery judgements. Reviewed, machine-readable evidence still uses the exchange contract above.
