# Public practice on GitHub Pages and Vercel

v0.65 · [Week 1 homework](https://haoni0818.github.io/cs-learning-platform/?v=65#homework) · [Flashcards](https://haoni0818.github.io/cs-learning-platform/?v=65#flashcards) · [Mistakes](https://haoni0818.github.io/cs-learning-platform/?v=65#mistakes)

The guest edition offers six Chapter 1 topics, a study sheet, a sample park and [eight adapted past-paper fields](WEEK-01.md). Completing **Daily three** records a check-in using Shanghai time. Practice checks typed answers. Flashcards ask for self-ratings. All answer keys are public.

The first local profile keeps earlier guest progress in the same browser on the same site. Practice stores item positions and outcomes. Homework also stores typed answers, drafts and submission versions in that browser. The profile code labels a folder anyone with browser access can open. There is no authentication, cross-device sync, submission service or verified timestamp. **Clear practice** keeps homework. Clearing site data can erase everything. Download your latest homework JSON before changing browser or device.

## GitHub Pages

Run `python -B scripts/build_pages.py --out ../pages-site` from the checkout. Publish only the generated directory on the dedicated `gh-pages` branch. The relative paths support a project subdirectory. The generated static files exclude the school service and teacher reader. Keep the reader and all imported files outside the public directory. Updating the source branch alone leaves the hosted site unchanged.

## Offline handout

From the checkout run the following command to create one HTML file in a new location.

```sh
python -B scripts/build_guest_offline.py --out ../CS-Learning-Chapter-1.html
```

Open the file directly in a modern browser. It includes the six revision notes, 24 skills, 370 practice prompts, 24 cards and a local mistake book. The offline export leaves out school sign-in and the 3D park. The browser receives no external scripts. Saving progress for local files depends on the browser. Keep the same filename, location and browser profile to revisit earlier work. Private browsing can discard progress when the window closes.

## Review schedule

A missed practice question returns the next day. A correct scheduled review extends the interval to three days and then seven days. Three consecutive successful reviews complete a cycle. A missed review restarts the cycle tomorrow. Daily three takes the oldest two due skills first, leaving room for rotating practice when available. A full backlog can use all three slots. Use **Mistakes** to review other due skills, open the previous solution or try an early example. Optional repeats and extra practice leave the schedule and check-ins unchanged.

Choose a completed day under **This week** to see that day's original three practice prompts, outcomes and worked solutions. The browser keeps item indices for up to seven days. Days from older versions without those records show attendance only. Preserve the public item order and the generator seed across compatible releases. A new public bank with different item identities requires a storage migration.

## Release

From the project root, choose a **new folder outside the repository** and run the following commands. Use Python 3.13, Node.js and the Vercel CLI.

```sh
python -B scripts/build_vercel.py --out ../cs-learning-9618
cd ../cs-learning-9618
npx vercel login
npx vercel deploy
```

Select the correct scope and the existing practice project when updating it. Check the preview before running `npx vercel deploy --prod` from that same directory. Keep the full repository outside the static hosting project. No database or API keys belong in this build.

Use the [current release file list](../scripts/build_vercel.py). Keep `park-sample.html` with its full extension. If a signed-out trial is needed, use [Vercel's temporary deployment and claim process](https://vercel.com/docs/deployments/claim-deployments). Treat any claim link as a secret until used. Never include claim links, tokens or CLI metadata in a public archive or Git. If an unclaimed trial expires, rebuild and deploy from a signed-in account.

## Connect the school service

Once IT approves an HTTPS **student** origin and access controls, build a new release with the optional `--student-origin https://class.school.edu` flag, substituting the approved address. The only integration is a direct **Class sign in** link to the school login page. It does not forward query parameters or guest history. The school app runs on its own origin. See [school deployment](../deploy/STUDENT-HOST.md) for database, Redis, application containers, HTTPS and private teacher access.

## Verify a release

- Open the public address on a phone. Start the Daily three, answer a question, reload, resume and finish. Check that a reload keeps the weekly check-in.
- Try the three character encoding cards and five image cards. Confirm a self-rating leaves the practice score unchanged.
- Use a synthetic profile to submit, edit and download Week 1. Check the latest JSON on the offline reader. Confirm that a second local profile starts separately and switching back preserves the original work.
- Check that Notes and Class park open. Confirm the private school login, teacher API, question bank, files and deployment credentials are absent. Check that the guest edition makes no school API calls.
