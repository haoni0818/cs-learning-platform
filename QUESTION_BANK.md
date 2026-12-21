# Cambridge 9618 local question bank

The builder joins the existing 9618 workbench, question text index, mark index, task tags, question images and the canonical QP/MS year folders. Stable identifiers such as `9618_s22_13_q1` can be used by the Student Memory exchange. One ID represents a complete numbered question; the lettered and Roman-numbered parts remain together.

## Authorised home preview

On a private, authorised machine, use an existing verified release outside the checkout. Keep `catalog.sqlite3`, `catalog.pages/` and `catalog.grading/` together and read-only. The [optional display files](#optional-display-files) go in the same directory.

```powershell
py -3.13 home_preview.py --port 18057 --catalog "<approved-directory>/catalog.sqlite3"
```

Add `--local-services` for installed PostgreSQL and Redis binaries. The launcher checks the full release, writes only to a new temporary database and verifies access to the published images before serving. Missing or mismatched required files stop startup. Omitting `--catalog` selects four sample questions. The port only sets the address.

Use [student practice](http://127.0.0.1:18057/) and [teacher review](http://127.0.0.1:18057/?view=teacher) to inspect the same release. Both identities are synthetic and selectable on the host. No marking worker or external model runs. Keep all files and links private. Never use this preview to provide student access.

## Build and serve

Use a separate directory for the output. The workbench data directory contains `questions_9618.js`, `9618_task_tags.js` and the `9618` subdirectory. The papers directory contains canonical year/session folders, e.g. `2022/Jun/9618_s22_qp_12.pdf`. An optional materials root contains the subject syllabus, textbook, note and chapter-question folders.

```sh
# The two PDF/image libraries are only needed by the offline builder.
python -m pip install PyMuPDF==1.28.2 Pillow==12.3.0
python scripts/build_question_bank.py --workbench-data "$WORKBENCH_DATA" --papers "$PAST_PAPERS" --materials "$TEACHING_MATERIALS" --output /private/bank/catalog.sqlite3
python production_admin.py import-catalog /private/bank/catalog.sqlite3
```

Point `SCHOOL_CATALOG` at that same snapshot for all ASGI workers. Mount it read-only on the application hosts. The file contains licensed source material, including the mark schemes. Restrict file access to staff/operators and the application account. Keep it outside the static web root. The builder writes an isolated temporary database, checks SQLite integrity, and replaces the target on success. An invalid batch preserves the previous snapshot. Stop/retry a rollout if a Windows reader has the old snapshot open during replacement.

Teachers can filter `GET /v1/teacher/catalog` using `paper`, `task_type`, `limit` and `offset`. The response lists source IDs, topics, types, marks and publication status. `/v1/teacher/catalog/summary`, `/v1/teacher/catalog/{id}` and `/v1/teacher/catalog/{id}/image` expose the aggregate counts, teacher detail with rubric, and source preview. The student question detail exposes `has_image` after checking the exercise release, snapshot and reviewed image. The credential-protected `GET /v1/questions/{id}/image` endpoint repeats those checks against the current snapshot before serving PNG or verified lossless WebP. A missing snapshot leaves the PostgreSQL question text accessible.

## Explicit full-bank release

The default `production_admin.py import-catalog` path remains limited to the 52 strict releases. The full release adds 918 exercises. With the verified grading directory all 970 support immediate student-facing AI practice scores. The source `practice_ready` field still denotes the strict subset. It is not a count of the student-visible questions in full mode.

Deploy the new API and operator code together. All API processes, grading workers and the publication command need the same private, read-only `catalog.sqlite3` and sibling `catalog.pages/` and `catalog.grading/` directories. Keep all three outside the static root and source distribution. Run the first two commands on the offline build host with the pinned PyMuPDF version. An existing verified supplement directory can be copied with the snapshot.

For [Docker Compose deployments](deploy/README.md#full-bank-release), combine `deploy/compose.yaml` with `deploy/compose.catalog.yaml`. Set `CATALOG_DIR` to the absolute host directory containing only the bank release, and set `CATALOG_FILE` to the empty string. `api`, `worker` and `migrate` then see the full release under `/bank`. The operator command mounts the release script separately. The legacy `CATALOG_FILE` option takes precedence when nonempty and keeps the single-file mount at `/bank/catalog.sqlite3`. Reserve that option for the strict-only deployment. Back up the full release directory and manifest alongside the associated PostgreSQL backup.

```sh
export SCHOOL_CATALOG=/private/bank/catalog.sqlite3
python scripts/build_bank_supplements.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS"
python scripts/audit_bank_marks.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS"

# On a clean staging copy only. Never overwrite an existing grading release.
python scripts/build_grading_bank.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS" --build
# Re-extract the 130 QP/MS pairs and verify every file against the private release.
python scripts/build_grading_bank.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS"

# Offline preflight. --manifest adds IDs, release modes, dimensions and hashes only.
python scripts/publish_full_bank.py --catalog "$SCHOOL_CATALOG" --expect-count 970 --manifest

# Use the service runtime and its configured DATABASE_URL for these two commands.
python scripts/publish_full_bank.py --catalog "$SCHOOL_CATALOG" --expect-count 970 --publish
python scripts/publish_full_bank.py --catalog "$SCHOOL_CATALOG" --verify
```

A successful release has 970 question IDs, 970 images, 970 nonempty rubric excerpts, 130 QP/MS pairs, 52 strict exercises and 918 additional full-bank exercises. The deployment manifest SHA-256 is `4d2e6c173eeaa1fcf476a0c6ac6226585bcf50cdf41e8511088cbef35c6ec745`. The preflight checks the exact snapshot digest, SQLite integrity, image structure, original strict manifest, QP/MS edition references, IDs and paper counts. It requires the two verified supplements. A different snapshot requires a separate source review and release update.

The independent grading manifest SHA-256 is `5ee632508349eda827a96970f7d58e53386f9686d8fefd75cb5827179a27a66b`. It binds each grading JSON to the same PostgreSQL question fingerprint. The private bundle includes 1,427 image extracts for 658 questions. The remaining 312 use text. A grading bundle is only accepted for its matching version. Restart the API and workers together after deploying it. See [automated grading](OPENAI_GRADING.md). The original computer retains the simulated workflow report at `eval_data/auto_grading_970_v024.json`.

The operator calls the existing transactional `import_questions` and verifies every stored field and the authenticated image resolver before commit. A conflicting ID or unexpected 9618 row rolls back the batch. Existing releases and submitted answers are preserved. Repeating this import yields zero inserts. The strict command is additive as well. Running it on a full deployment does not withdraw questions. The separate `--verify` mode opens a read-only PostgreSQL transaction.

For the 918 additional records, PostgreSQL stores `provenance.full_bank=true`, `question_image=true` and `image_sha256` together with the original source metadata. The release fingerprint binds these fields to the question, marks and teacher-only rubric. The question image stays in the private snapshot or its supplement directory. Both the student image request and the availability check recompute the fingerprint before releasing any PNG. The 52 original question fingerprints remain unchanged. Teacher previews alone cannot authorize student access. A missing or altered supplement prevents that image from being served.

## Optional display files

Build on a clean private staging copy after verifying the full release. Use Pillow with WebP support and the pinned PyMuPDF version. The runtime needs only the resulting files beside the catalogue. Neither file authorises a new question or changes its marks.

```sh
python scripts/build_scan_cache.py "$SCHOOL_CATALOG"
python scripts/build_reading_layout.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS" --build
# Re-extract and compare without writing.
python scripts/build_reading_layout.py --catalog "$SCHOOL_CATALOG" --papers "$PAST_PAPERS"
```

- **Original** uses `catalog.scans.sqlite3`. The builder compares every decoded RGBA pixel. The API checks the source PNG hash, the pinned manifest and the smaller WebP payload before honouring an explicit `Accept: image/webp` preference. A cache miss or mismatch falls back to the authorised PNG. In the verified release, 970 IDs share 833 distinct WebP scans. Fetching each ID once reduces image bytes from 214,567,525 to 46,749,686 (78.21%). This measures payload size only.
- **Paper layout** uses `catalog.reading.json` for 183 written questions. `GET /v1/questions/{id}?reading=true` returns positioned question-paper text, marks and answer lines for the selected question after checking the file digest, question fingerprint and marks. Other questions retain the standard representation. Diagrams, tables, code and uncertain extraction stay in the original scan. The student layout contains no mark-scheme content.

Keep both files outside Git and the web root. Check the generated digests against [scan_cache.py](scan_cache.py) and [reading_layout.py](reading_layout.py) before release. Review changes to the source or encoder before accepting any new digest.

## Source corrections and scope

- Two historical previews omitted part (b). The build script reads only the pinned question papers. It joins Question 12 from pages 11–12 of `9618_s23_qp_33.pdf` and Question 7 from pages 14–16 of `9618_s25_qp_12.pdf`. It checks the printed subpart marks, digest of each replacement and refuses to overwrite a different file. Both teacher and student routes use the corrected images. The SQLite snapshot and original papers remain unmodified.
- The November 2022 components 41 and 43 had an indexing error. The source assigned 28 marks to Q2 and 24 to Q3. The printed QPs and MS agree on 31 and 21. Both allocations give the same paper total. The edition-specific reader applies the corrected allocation to the list, detail and full release. The offline audit checks all 260 PDF hashes, reconstructs the printed marks for every numbered QP question, and matches the individual mark allocations to the MS for the four corrections.
- For an earlier full deployment containing those four exact incorrect releases, run `python scripts/publish_full_bank.py --catalog "$SCHOOL_CATALOG" --correct-marks` once before serving, then run `--verify`. Fresh full imports already use the corrected totals. The correction locks all four rows, checks their prior fingerprints and actual columns and refuses updates if any affected question already has submissions. Reviews require a submission. The entire transaction rolls back if any release or image fails verification. A repeated correction on an already corrected bank changes zero rows.
- The original index names a single composite question preview per ID. There are other historical fragments beside the source PNGs. Appending them indiscriminately can duplicate content. The full source check decoded 970 indexed PNGs and compared their bytes to the source files. A page-span and image-height check identified the two omitted continuations. This automated check does not establish that every line and diagram has been visually reviewed. Teachers should consult the source QP and MS for consequential grading decisions. Paper 4 practical tasks may need separate files or an IDE.
- The local 9618 collection covers the regular paired papers in the reviewed 2021–2026 folders. Older 9608 and 9691 adaptations and unpaired specimen files are outside this count.


## Verification and current coverage

The local 2021–2026 build contains 970 numbered questions, 970 question previews and 130 paired papers. Paper 1 has 270 questions, Paper 2 has 251, Paper 3 has 353 and Paper 4 has 96. Each PDF has a recorded SHA-256 digest. The builder checks the component and session on the cover, QP/MS roles, question identifiers, counts across indexes and the sum of the numbered-question marks against the scheme's printed maximum.

Classification is multi-label. Source task tags and chapter review state remain available in the teacher detail. The importer derives response types from the subject/task terms and command words. The inherited chapter tags are provisional where the source labels them `rule_audited_unverified`. Some whole-catalogue OCR text contains page furniture or flattened diagrams. Teachers have the source preview for inspection.

52 source identifiers enter the strict feed (36 distinct prompt/rubric/mark combinations). All 52 have reviewed original screenshots. The other 918 are teacher-only in strict mode and become student-visible in full mode.

The read-only snapshot originally marked four images for publication. An additional visual review checked all 52 full questions, including answer lines, subparts, marks and crop boundaries. Each of the 52 questions fits on its recorded QP page. The review covers 31 QP/MS pairs and 36 distinct image contents. `bank_data/practice_screenshots_v1.json` binds each approved image SHA-256 to its PostgreSQL question fingerprint, which includes the exact QP and MS editions and pages. The snapshot's original image count remains an import statistic. The release manifest lets existing databases use the reviewed crops without a reimport. To approve an additional crop, compare the original question and marking scheme, verify every subpart, then add a reviewed pair of fingerprints and restart the API. A changed release, a replaced crop or withdrawal of the exercise from the snapshot fails the student check. Within strict mode, entries outside the manifest require both the original PostgreSQL and snapshot image publication flags. The explicit full-bank path verifies its own published fingerprint.

For the 48 exercises approved through text review, the complete indexed prompt and scheme excerpt must each match one page in their respective source PDFs after whitespace/bullet normalisation. Each subpart's printed marks must agree across both sources. The input payload must also match a reviewed hash in `bank_data/text_review_v1.json`. To add a text review, inspect the full QP and MS side by side, check all context and answer formatting, and add the fingerprint generated by `scripts.build_question_bank.fingerprint` for the stripped question text, trimmed scheme and marks. Source variants with identical content still keep their own IDs and PDF hashes.

For the four exercises originally approved through visual review, `bank_data/image_review_v1.json` binds the inspected PNG, QP edition, QP crop, full scheme excerpt and MS edition. The four questions cover pseudocode analysis, bitmap concepts, stack operations and the program-development lifecycle. No answer image is copied into the question-image table.

The optional teaching-material inventory counted 148 PDF/Office files in the specified folders, including 93 notes, 27 textbooks/supplements, 25 topic-question files, two syllabus files and one glossary. This inventory is metadata-only. Individual pupil work is handled by the separate memory exchange.

## Local acceptance

The current inputs yielded a 221,286,400-byte SQLite snapshot. Two separate builds on the test host produced SHA-256 `e6eedf387dc1c7971d937b310cafc65b014fc1444336b60d930f310ca6844b23`. Other library versions or corpus editions may yield a different file. A corpus change requires reviewing the publication counts before using the new snapshot. PostgreSQL rejects a conflicting re-import of an existing immutable ID.

`python -m unittest discover -s tests -p test_question_bank.py` checks source mismatch, mark allocation, private rubric projection, image publication, pagination and rollback. An ASGI check against the real snapshot also exercised teacher preview and rubric access, denial of student access to teacher material, image publication gating, invalid IDs, pagination limits and unconfigured catalogues. The isolated router check used role and publication fixtures. Deployment-level authentication and database checks use the wider platform acceptance harness.

## Teacher-published syllabus scopes

The inherited workbench has 939 rule-audited classifications and 31 reviewed exceptions. Neither status identifies an authenticated teacher publication. The Student Memory topic scope therefore starts empty for every class/question combination. Question-level teacher-confirmed evidence still uses the exact source ID.

A teacher reads `GET /v1/teacher/catalog/{id}/topics` and publishes `{"expected_revision":0,"topic_refs":["9618/1.2"]}` through `PUT` on the same URL. The session supplies the class and teacher identity. The server stores the latest publisher, revision and timestamp. An empty list withdraws the mapping. A stale edit returns 409; a retry of the same successful revision is idempotent. Only published practice questions can receive a mapping. The content format allows 0–12 distinct Cambridge 9618 syllabus references. Normal instruction takes its topic scope from `trusted_topic_refs` for the current class and question. Course name text and browser-supplied topic parameters do not grant access to learner evidence.

The teacher web workspace shares the existing school credential and presents the catalogue, question previews, marking schemes and per-class topic mappings.
