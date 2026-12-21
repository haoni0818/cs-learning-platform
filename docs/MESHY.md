# Prepare a class park model on the teacher's computer

Use Python 3.11 or later. Both tools use the standard library. Keep one **private directory outside the repository per object**.

## Park Studio on Windows

Double-click `Start-Meshy-Studio.cmd` in the project root. Python needs its bundled Tcl/Tk component. You can also run `py -3 -B scripts/meshy_studio.py`.

1. The studio proposes a new folder in `%USERPROFILE%\ParkAssets`. Choose another local folder if needed. Enter your key in the masked box or use a key already set in the environment. The studio keeps the key only in its process.
2. Write an anonymous English description of the shape. **Review shape request** checks it offline, then shows the exact brief for your approval. Confirm only if you agree to spend Meshy credits.
3. The studio checks progress in the background and downloads `preview.glb`. Use **Show files** and inspect the shape locally. For a finished model, select **Colour & texture**, describe the materials and approve the second charge separately.
4. Check `refine.glb` at `/park?view=teacher` in the school platform. School publication is a separate teacher decision with a **12 MiB limit**. The studio has no connection to school records.

**Pause** stops monitoring only. A submitted task can continue and incur charges. To reconnect after a restart, choose the same folder, select the stage and press **Resume**. If the connection failed before a task ID was saved, check Meshy history first, then use **Recover ID** with the matching ID. Neither action submits a new paid request.

## Command line

Run the following PowerShell examples from the project root.

```powershell
$job = Join-Path $HOME "ParkAssets/bench-01"
python -B scripts/meshy_asset.py preview --out $job
```

This dry run checks the brief and path offline. It creates no files. Enter an English art brief at the hidden prompt, for example “A small carved oak bench with fern motifs and rounded corners.” The limit is 800 characters. For automated local use, supply the brief on standard input and close it.

**Review the text yourself.** Describe only the object. Remove names, school details, contact information, links and personal stories. Never forward a student's submission automatically. Local screening catches some patterns but cannot identify every person. Keep `MESHY_API_KEY` in the teacher process environment. Keep briefs, keys and signed URLs out of command arguments, logs and browser code.

## Two separate decisions

Check the account's [API pricing](https://docs.meshy.ai/en/api/pricing) first. Each creation below can spend credits. Both `--live` and `--approve` are required to submit a stage. Only the brief and generation settings go to Meshy for preview. Texturing also sends the preview task ID.

1. Approve the shape brief. Use [Text to 3D v2](https://docs.meshy.ai/en/api/v2/text-to-3d) with Meshy T2.5, a target of 25,000 triangles and texturing off.

```powershell
python -B scripts/meshy_asset.py preview --out $job --live --approve
python -B scripts/meshy_asset.py status --out $job --live
python -B scripts/meshy_asset.py download --out $job --live
```

2. Open `preview.glb` locally. Stop here if the shape needs work. After approving the shape, enter a separate material and colour brief for [Retexture v2](https://docs.meshy.ai/en/api/v2/retexture). This requests Meshy 7 with 2K PBR maps.

```powershell
python -B scripts/meshy_asset.py refine --out $job --live --approve
python -B scripts/meshy_asset.py status --stage refine --out $job --live
python -B scripts/meshy_asset.py download --stage refine --out $job --live
```

Each status call reads the [task](https://docs.meshy.ai/en/api/v2/tasks) once. While it is `PENDING` or `IN_PROGRESS`, wait at least `retry_after` seconds before checking again. Download after `SUCCEEDED`. Verify `downloaded=true`. Preview and refine are local stage names. The tool avoids the retiring Meshy `mode` workflow.

## Recovery and import

Keep `meshy.jobs.sqlite3` with the files. It records stage reservations, task IDs and hashes. Reuse the directory for status and download after a restart. The tool reserves each stage before submission and never automatically retries a paid call. If submission is uncertain, check Meshy history before spending again. To reconnect a confirmed task, put its ID in `$taskId` and run the following with the appropriate stage.

```powershell
python -B scripts/meshy_asset.py recover --stage preview --task-id $taskId --out $job --live
```

Recovery checks the returned task input against the saved hash. If a task failed or no matching request can be confirmed, investigate with the account owner before starting a new job. Download promptly under [Meshy's retention policy](https://docs.meshy.ai/en/api/asset-retention).

Only signed HTTPS downloads from `assets.meshy.ai` are accepted, without redirects or API credentials. Review `refine.glb` locally before importing it. The tool accepts static, self-contained GLB 2.0 under 40 MiB with embedded PNG or JPEG textures. The school park has the smaller 12 MiB publication limit. This tool never publishes assets.

For the teacher workbench, call `scripts.meshy_asset.run(action, out, brief=..., stage="preview", live=False, approve=False, task_id=None)` in a worker thread. Pass the brief only for creation. Display the returned status fields or catch `AssetError`. Keep all outbound calls on the teacher machine.
