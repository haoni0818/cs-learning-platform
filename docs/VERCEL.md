# Public trial v0.66 and guest builds

[Week 1 homework](https://haoni0818.github.io/cs-learning-platform/?v=66#homework) · [Teacher sign in](https://haoni0818.github.io/cs-learning-platform/teacher.html?v=66) · [Flashcards](https://haoni0818.github.io/cs-learning-platform/?v=66#flashcards) · [Mistakes](https://haoni0818.github.io/cs-learning-platform/?v=66#mistakes)

## GitHub Pages trial

GitHub Pages serves static files. The trial uses Firebase Authentication and Cloud Firestore Standard edition in Singapore. Seven students have random account codes and a teacher signs in separately. The school service stays on v0.65, schema 34, with its own infrastructure and access controls.

- Signed-in work syncs automatically. Copying a local profile on first sign-in requires confirmation, preserves the original and excludes old quiz ratings. Drafts stay private to the student. Submitted versions appear in the teacher view. **Submitted to your teacher** confirms server receipt.
- Guests keep local profiles in the same browser and give their teacher the latest homework JSON privately. Anyone using that browser can switch local profiles. **Clear practice** preserves homework. Clearing site data can erase it.
- Online guests and signed-in students may send a 1–5 star rating after a Daily three or Practice quiz. Ratings below five allow an optional comment. Feedback records omit student codes, scores and answers. The teacher can review ratings separately. The teacher page checks for changes every 90 seconds while visible and idle.

Use the [Today page](https://haoni0818.github.io/cs-learning-platform/?v=66.1#today) for the daily questions and a one-card memory check. Completing either goal updates the counter. The weekly homework and session ratings are separate.

The [eight adapted homework fields](WEEK-01.md) and practice keys are public. Keep original exam files, student identities, code-to-name mappings and private keys out of both GitHub and the trial database. Never commit exports, passwords or administrator credentials.

For the account-enabled site, pass only the public Firebase Web configuration to the class builder.

```sh
python -B scripts/build_class_pages.py --out ../class-site --web-config ../firebase-web.json
```

Verify the generated directory includes `cloud.js` and `teacher.html`. Publish only that directory on the dedicated `gh-pages` branch. Updating `main` alone leaves the hosted site unchanged. Keep the manual offline reader and imports outside the public directory. The separate `scripts/build_pages.py` builder produces a guest-only site.

## Offline handout

From the checkout run the following command to create one HTML file in a new location.

```sh
python -B scripts/build_guest_offline.py --out ../CS-Learning-Chapter-1.html
```

Open the file directly in a modern browser. It includes the six revision notes, 24 skills, 370 practice prompts, 24 cards and a local mistake book. The offline page works without a network and saves quiz ratings locally. Hand in the homework JSON and optional feedback file through a private channel for [manual review](WEEK-01.md#offline-collection). Saving progress for local files depends on the browser. Keep the same filename, location and browser profile. Private browsing can discard progress when the window closes.

## Review schedule

Starting the next day, **Daily three** can revisit one missed homework skill with a fresh question alongside due practice and rotating skills. Reviews follow the Shanghai calendar. Correct scheduled reviews extend the interval to three days and then seven. A missed review restarts the cycle tomorrow. **Mistakes** offers original questions and solutions. Early retries keep the schedule, check-in and homework submission unchanged.

Choose a completed day under **This week** to see that day's original three practice prompts, outcomes and worked solutions. The browser keeps item indices for up to seven days. Days from older versions without those records show attendance only. Preserve the public item order and the generator seed across compatible releases. A new public bank with different item identities requires a storage migration.

## Guest build on Vercel

From the project root, choose a **new folder outside the repository** and run the following commands. Use Python 3.13, Node.js and the Vercel CLI.

```sh
python -B scripts/build_vercel.py --out ../cs-learning-9618
cd ../cs-learning-9618
npx vercel login
npx vercel deploy
```

Select the correct scope and the existing practice project when updating it. Check the preview before running `npx vercel deploy --prod` from that same directory. Keep the full repository outside the static hosting project. No database or API keys belong in this build.

Use the [current release file list](../scripts/build_vercel.py). Keep `park-sample.html` with its full extension. If a signed-out trial is needed, use [Vercel's temporary deployment and claim process](https://vercel.com/docs/deployments/claim-deployments). Treat any claim link as a secret until used. Never include claim links, tokens or CLI metadata in a public archive or Git. If an unclaimed trial expires, rebuild and deploy from a signed-in account.

## Optional school link for the Vercel guest build

Once IT approves an HTTPS **student** origin and access controls, build a new release with the optional `--student-origin https://class.school.edu` flag, substituting the approved address. The only integration is a direct **Class sign in** link to the school login page. It does not forward query parameters or guest history. The school app runs on its own origin. See [school deployment](../deploy/STUDENT-HOST.md) for database, Redis, application containers, HTTPS and private teacher access.

## Verify a release

- Open the public address on a phone. Start the Daily three, answer a question, reload, resume and finish. Check that a reload keeps the weekly check-in.
- Try the three character encoding cards and five image cards. Confirm a self-rating leaves the practice score unchanged.
- Use a synthetic profile to submit, edit and download Week 1. Check the latest JSON on the offline reader. Confirm that a second local profile starts separately and switching back preserves the original work.
- In a test environment, check account sync, local copy consent, receipt timing and teacher sign-out. Verify feedback works even when no homework has been submitted.
- Check that Notes and Class park open. Confirm the private school login, teacher API, question bank, files and deployment credentials are absent. Check that the guest edition makes no school API calls.
