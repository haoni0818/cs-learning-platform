# Public practice on Vercel

This is a separate guest edition for Chapter 1. The public folder contains only original revision prompts, flashcards, a study sheet, artwork and a self-contained example park. Learners can finish a daily set, return to unfinished work and revisit missed skills. A check-in follows a completed daily set, using Shanghai time. The six topic sets use the same short-question generators as the school app.

Browser storage holds item positions, completion, ratings and check-in dates. It does not save raw answers. Anyone using the same browser profile and site origin shares this guest progress. Clear it on a shared device. Progress does not transfer after a domain change. All guest answers and examples are public. Never use this edition for graded assessments or school identity verification.

## Release

From the private checkout, choose a **new folder outside the repository** and run the following commands. Use Python 3.13, Node.js and the Vercel CLI.

```sh
python -B scripts/build_vercel.py --out ../cs-learning-9618
cd ../cs-learning-9618
npx vercel login
npx vercel deploy
```

Select the correct scope and the existing practice project when updating it. Check the preview before running `npx vercel deploy --prod` from that same directory. Never import the private repository into the public site. No database or API keys belong in this build.

The release contains exactly 13 files before the CLI adds its own local settings. Keep `park-sample.html` with its full extension. If a signed-out trial is needed, use [Vercel's temporary deployment and claim process](https://vercel.com/docs/deployments/claim-deployments). Treat any claim link as a secret until used. Never include claim links, tokens or CLI metadata in a public archive or Git. If an unclaimed trial expires, rebuild and deploy from a signed-in account.

## Connect the school service

Once IT approves an HTTPS **student** origin and access controls, build a new release with the optional `--student-origin https://class.school.edu` flag, substituting the approved address. The only integration is a direct **Class sign in** link to the school login page. It does not forward query parameters or guest history. The school app runs on its own origin. See [school deployment](../deploy/STUDENT-HOST.md) for database, Redis, application containers, HTTPS and private teacher access.

## Verify a release

- Open the public address on a phone. Start the Daily three, answer a question, reload, resume and finish. Check that a reload keeps the weekly check-in.
- Try the three character encoding cards and five image cards. Check the worked example, then clear guest progress.
- Check that Notes and Class park open. Confirm the private school login, teacher API, question bank, files and deployment credentials are absent. Check that the guest edition makes no school API calls.
