# Browser Python editor

[CodeMirror 6](https://codemirror.net/) edits Python answers. Its [LSP client](https://github.com/codemirror/lsp-client) talks to a same-origin [browser-basedpyright worker](https://github.com/DetachHead/basedpyright/tree/main/packages/browser-pyright). The language service analyses source in the browser. The existing textarea remains the integration point for drafts, limits, submissions and teacher feedback.

The browser edition of basedpyright has limited upstream integration guarantees. Keep the worker and editor versions pinned together. The answer field remains usable when the language service cannot start. Suggestions can include Python features that the exercise runner restricts, such as imports.

## Build

Run these commands from the repository root with Node.js 22 or newer.

```sh
npm ci --prefix scripts/python-editor --ignore-scripts
node scripts/python-editor/build.mjs
```

The builder bundles the editor and stores the language service as a gzip file with licence notices. The static packer expands the worker into a normal JavaScript asset. Serve it with HTTP compression. A version change also requires updating the worker file name in the loader, builder, site packer and asset tests.

The editor loads only on Python tasks. The code runner prepares an empty Pyodide interpreter while the learner edits, sends code only on an explicit run or check and discards the interpreter after that job. The next run starts with fresh globals. Returning immediately after a run can still require a cold start.

## Browser check

Run `node scripts/check_python_editor.cjs <built-class-site> [playwright-package-directory]` with bundled Chromium or set `CHROMIUM_PATH` to a local browser executable. The check intercepts requests and uses synthetic data. It covers Paper 4, a weekly assignment, method descriptions, syntax feedback, draft recovery and Python output.
