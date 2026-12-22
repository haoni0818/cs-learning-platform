# Week 1 · Number systems and signed integers

**22–28 December 2026 · Due by 23:59:59 Shanghai time (UTC+8) on 28 December.**

[Open homework](https://haoni0818.github.io/cs-learning-platform/?v=65#homework) · [Review mistakes](https://haoni0818.github.io/cs-learning-platform/?v=65#mistakes) · [Recall concepts](https://haoni0818.github.io/cs-learning-platform/?v=65#flashcards)

## For students

1. Open the homework in a normal browser tab and check your local code, such as `CS-4A7B81EF`. Keep using the same device, browser and code. Earlier guest progress stays with the first local profile on this site. On a shared device, tap the code and choose **Create a separate profile** for a new learner.
2. Enter one answer per question. Keep leading zeros in fixed-width binary. **Review answers** lets you check all eight fields before **Submit homework** saves this version locally.
3. Read the feedback. To correct an answer, choose **Edit submission**, then **Update submission**. **View history** keeps earlier versions. Trying a question under **Mistakes** leaves your submission unchanged.
4. **Choose Download record after your final submission.** Give the latest JSON file to your teacher through the private channel they specify. It includes every submitted version. A saved draft is excluded. If you update the work later, download and hand in the newer file.

The public page has no school login, submission server or automatic delivery. The code does not restore progress on a different device. Other people using the same browser can switch profiles. Clearing site data or closing private browsing may erase your work. Keep names, contact details and school IDs out of your answers. Never post exports on GitHub or in public chat.

## For teachers

Build the matching offline reader from the v0.65 checkout using a new output filename, or open the supplied reader directly.

```sh
python -B scripts/build_week_reader.py --out ../Week-1-Reader.html
```

1. Collect the latest JSON per student privately. Keep any mapping between codes and learners in an approved school location. A local code and device timestamp cannot authenticate a learner or prove when work was handed in.
2. Open the reader in a browser and select or drop several JSON files. It recalculates the eight points offline. Import up to 100 files per batch, 256 KiB per file and 10 MiB per batch.
3. Choose a code and switch versions to compare scores and changed answers. **Late** uses the browser-reported submission time after the deadline. Check the actual hand-in time separately. Matching histories merge. If the same code and version disagree, the reader excludes that code. Verify the correct file privately, clear the list and re-import the consistent set.
4. Optionally export a CSV for Excel with anonymous codes, version numbers, times and scores. Raw answers stay out of the CSV. Reloading clears the imported list. Keep both JSON and CSV files private.

## Question sources

Each task adapts a single answer field from Cambridge International AS & A Level Computer Science 9618. The practice score is out of eight, one point per field. It does not cover working, other blanks or the official mark allocation. The answers are public. Use the separate school application for authenticated work and formal marking.

| # | Series | Paper | Field |
| --- | --- | --- | --- |
| 1 | May/June 2024 | 9618/13 | Q1(a), second blank · KiB to bytes |
| 2 | October/November 2022 | 9618/13 | Q9(a)(i) · binary to hexadecimal |
| 3 | October/November 2023 | 9618/12 | Q3(b)(ii) · BCD to denary |
| 4 | May/June 2025 | 9618/12 | Q2(a), binary column · 12-bit unsigned integer |
| 5 | May/June 2022 | 9618/11 | Q1(b), final value · two’s complement |
| 6 | May/June 2023 | 9618/12 | Q4(b), final value · one’s complement |
| 7 | May/June 2026 | 9618/13 | Q6(c) · signed binary to denary |
| 8 | October/November 2025 | 9618/11 | Q1(a)(iii), final value · signed binary to denary |
