# Your first contribution

You can help by spotting a confusing explanation, reporting a problem on your phone or improving a feature. No school account, exam files or paid AI service are needed.

**Everything here is public.** Use a school-approved GitHub account. Keep classmates’ identities, answers, grades, class links, private screenshots, exam scans and keys out of GitHub and AI prompts. Use made-up examples. If you spot a privacy or security problem, tell your teacher privately.

## Suggest an improvement

[Open a new issue](https://github.com/haoni0818/cs-learning-platform/issues/new/choose). Describe what you tried, what happened and what would help. A one-sentence example is often enough.

> On a 360 px screen I have to scroll past the question after submitting. I want to see my receipt and the edit button together.

## Try it on a tablet

[Open guest practice](https://haoni0818.github.io/cs-learning-platform/). Choose Daily three for a short exercise or Class park for the sample garden. Progress stays in your browser. Use the local application below to work on school features.

## Visit the 3D class park

On GitHub, choose **Code → Download ZIP** and extract the folder, or use an existing clone. Open `docs/class-park.html` in a browser with WebGL 2. Select **See a sample creation** to inspect the brass orrery. This local sandbox uses fictional students. Reloading clears your changes. No server, sign-in or completed lesson is required.

## Try a lesson locally

1. Select **Fork** on GitHub, then clone your fork with GitHub Desktop. Open the project folder.
2. For a quick visual tour, open `docs/ui-preview-v050.html` locally. This is an older, static walkthrough.
3. For a working Chapter 1 exercise, use Python 3.13 in the project folder. This creates a new single-file practice page next to the folder. Open it in your browser. Use a new output name for the next build.

```shell
python scripts/build_guest_offline.py --out ../cs-practice.html
```

On Windows you can use `py -3.13` in place of `python`. On macOS or Linux you can use `python3.13`. For the latest student and teacher views with four sample questions, see [Try it locally](README.md#try-it-locally). The default preview creates a temporary database. A restart creates a new sample class. The full bank stays with the school.

## Write a question

Use the [9618 question and layout guide](docs/EXAM_STYLE.md). Check the actual page of a matching paper, record its variant, year and question part, and keep your data original. Compare the printed and mobile versions before proposing a new template. In particular, binary grouping depends on the representation and the paper.

Register any new authored question source in `scripts/exam_review.py`. The class build checks the reviewed source fingerprints and paper references in `scripts/exam_reviews.json`. Include the relevant references and the results of your checks in the pull request.

## Choose one small change

| If you want to improve… | Start with | Check |
| --- | --- | --- |
| A revision prompt | `daily_quick.py` or `daily_network.py` | The correct answer, hint and explanation agree. Keep existing saved versions reproducible. |
| The mobile layout | `web/school-ui/workspace.css` | Try 360 px and desktop widths. Check keyboard focus and tap targets. |
| Question flags | `web/school-ui/navigation.js` | Removing a flag keeps the current question and draft in place. |

When using an AI coding assistant, start with a narrow task. You can adapt this prompt.

> Read CONTRIBUTING.md and locate the code that controls this screen. Explain the bug using a fictional example. Propose a small change and wait for me to review it. Keep navigation stable. Do not use student data, connect to school systems, make paid requests or publish anything.

## Send a pull request

Create a branch in your fork, make the change, then test the behaviour you changed. For network question changes, run the following from the project root.

```shell
python -m unittest discover -s tests -p "test_daily_network.py"
```

Review each file in GitHub Desktop before committing. Publish **your branch** and open a pull request into `haoni0818/cs-learning-platform` on `main`. Describe the change and what you personally verified. If AI helped, explain which suggestion you accepted and why. The teacher reviews proposed changes. School deployment is a separate IT process.
