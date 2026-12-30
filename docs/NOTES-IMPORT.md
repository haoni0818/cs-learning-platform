# Notes full import (Ch1–20)

Aaron's 9618 notes (mark-scheme/textbook derived) are imported in full;
presentation will be redesigned later. Content never enters this repo:
`notes_data/` is gitignored and served only via the authenticated
school API (`/v1/notes/{chapter}`), `cn` stripped, card answers
revealed only after a self-check attempt, guest build carries no notes.

## Import

```
python3 tools/import_notes.py --all --src <notes folder> \
    --revisions <notes folder>/revision_master.json --out notes_data
```

- Ch9–17 use Word chapters with numbered section headings
  (`N. Title | x.y`). Ranges, bridge topics and combined references
  remain on their original sections. CORE ANSWER FRAME feeds must-know.
- Ch1–8 and 18–20 use paired Markdown files. ConceptNotes give the teaching
  body using syllabus `## x.y` sections or numbered `##` sections. The
  Revised pack's must-know bullets fill must-know, and its written
  questions / past papers / mark-losers parts become trailing sections.
- A structured Word chapter takes priority. If a print export produces
  only headings or revision cards, the importer tries the Markdown pair.
  A damaged document, incomplete pair without usable Word content or
  conflicting printed card stops the batch before existing files change.
  Single-file Word imports require a readable teaching section.
- Repeated print copies of revision cards and staff-only annotations
  are removed from the student reading text. Explicit retrieval tables
  become attempt-first checks after the existing numbered questions,
  keeping earlier check IDs stable. Worked examples stay readable.
- Chapter 1 places the approved comparison of shifts beside the logical
  shift definition and its must-know line when the pack lacks that comparison.
- The 78 revision cards attach by section (docx: section number;
  md: syllabus `chapter.section`). Cards with no matching section are
  never dropped: they land in a trailing "Watch-out cards" appendix
  section and are counted as orphans in `notes_data/mapping.json`.

## Coverage (2026-12-30 import)

Local source verification found 20 chapters, 78 revision cards and 424
retrieval checks, including 342 table rows. The 20 unmatched cards in
Ch6–8 and Ch18–20 remain accessible in appendices. The three
multi-topic sections in Ch11 and Ch13 retain their section numbers.
Coverage varies by source revision. Verify the generated
`notes_data/mapping.json` before deployment.

## Deployment

Rebuild the private JSON in a fresh directory. Existing JSON still
contains the old body text and will not be repaired by a code update.
Copy the generated `notes_data/chapter1.json` … `chapter20.json`
(plus `mapping.json` for reference) to the server, or point
`NOTES_DATA_DIR` at the folder. Without the files the API returns 404
and the page shows "not available". Re-run the import after editing
source notes; review the mapping diff before redeploying data.
