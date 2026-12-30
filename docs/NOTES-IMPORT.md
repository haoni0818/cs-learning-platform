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

- Ch9–17 (docx): teacher version sliced by numbered section heading
  (`N. Title | x.y`), CORE ANSWER FRAME → must-know, worked example /
  retrieval check split out.
- Ch1–8, 18–20 (md): ConceptNotes give the teaching body (syllabus
  `## x.y` sections where present, else numbered `##` sections); the
  Revised pack's must-know bullets fill must-know, and its written
  questions / past papers / mark-losers parts become trailing sections.
- The 78 revision cards attach by section (docx: section number;
  md: syllabus `chapter.section`). Cards with no matching section are
  never dropped: they land in a trailing "Watch-out cards" appendix
  section and are counted as orphans in `notes_data/mapping.json`.

## Coverage (2026-12-30 import)

All 20 chapters imported, 78/78 cards placed, 23 orphan cards in
appendix sections (Ch6–8, 18–20 md chapters have no syllabus headings
to match against; Ch11 cards reference a section 12 the notes do not
have). Every mastery-map topic (88) resolves to a chapter with notes;
topic-level section matching is exact only where the node name carries
a syllabus code (A2 sections), otherwise the chapter opens at its
first section and chips switch sections. Per-chapter section/card
counts are in the generated `notes_data/mapping.json`.

## Deployment

Copy the generated `notes_data/chapter1.json` … `chapter20.json`
(plus `mapping.json` for reference) to the server, or point
`NOTES_DATA_DIR` at the folder. Without the files the API returns 404
and the page shows "not available". Re-run the import after editing
source notes; review the mapping diff before redeploying data.
