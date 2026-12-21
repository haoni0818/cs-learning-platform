# Standalone study preview

Run from the project root with a new destination outside the checkout.

```powershell
py -3 -B scripts/build_study_preview.py --out "$HOME/CS-Study-Preview" --with-park
```

Open `index.html` locally. The optional park link opens `park-sample.html?example=1` from the same folder. The sample includes six topics with four interactive examples each. Changing a quantity shows a new diagram and calculation. It awards no credit. No database, user accounts, roster, API credentials, assessments, student submissions or licensed papers are included. Both pages are self-contained.

For an approved static hosting trial, publish only the generated folder with its two HTML files. Leave the private repository, the home preview and the school server outside the hosting project. Keep both filenames unchanged. No package installation, backend or environment variables are required. Verify access from school and home networks before relying on it. A link on a public host is public even if the Git repository is private.

## School application

Continue to use school-approved individual identities with the existing API, PostgreSQL and Redis. Hosting a static front end does not provision accounts, restrict class access or synchronise records. A separately approved pilot could use a managed identity provider with a server-side mapping to the existing learner ID. Never allow self-service role assignment. Inspect data location, retention, backups, idle suspension, organisational terms, deployment access and billing before sending anything identifiable. Keep marking workers, asset processing, the licensed question bank and credentials behind the approved service boundary.

## Design references

The [AP Physics 1 overview](https://wlsa-ap1.vercel.app/) pairs a current learning goal with an interactive experiment. Its [topic lesson](https://wlsa-ap1.vercel.app/#t1) lets a learner change a single quantity and return to practice. The CS implementation uses its own Chapter 1 demonstrations. A separate [exam view](https://wlsa-ap1.vercel.app/#mock/final) is a useful reference for a future timed 9618 mock with a question navigator and a final review of unanswered parts. The public [project log](https://github.com/hhuangbruin-debug/wlsa-ap1/blob/main/CHANGELOG.md) distinguishes candidate features from deployed services. No physics assets, content or code were copied.
