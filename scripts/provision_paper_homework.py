"""Prepare the fixed Week 1 original paper set. The default is fully offline.

For an approved class, publish the matching Firestore rules first. Pass the
local firebase-tools package and the project ID. Repeat that ID with
--preflight to check access, --apply to create all documents once, or
--verify to compare them with the approved catalogue. No answers are read.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.pack_paper_homework import pack


PACK = "paperPacks/ch1-week-01-original"
QUESTIONS = {
    "9618_s24_13_q1": 9,
    "9618_w22_13_q9": 4,
    "9618_w23_12_q3": 6,
    "9618_s25_12_q2": 7,
    "9618_s22_11_q1": 5,
    "9618_s23_12_q4": 6,
    "9618_s26_13_q6": 8,
    "9618_w25_11_q1": 7,
}


def strings(values):
    return {"arrayValue": {"values": [{"stringValue": v} for v in values]}}


def documents(catalog):
    # Never upload an arbitrary JSON file. Rebuild just the approved eight
    # question crops from the pinned read-only catalogue.
    data = json.loads(pack(catalog, list(QUESTIONS), "Week 1"))
    if [(item["id"], item["marks"]) for item in data["items"]] != list(QUESTIONS.items()):
        raise ValueError("The approved question set or its marks have changed.")
    docs = {
        PACK: {
            "format": {"stringValue": "cs-paper-pack-v1"},
            "title": {"stringValue": "Week 1"},
            "ids": strings(QUESTIONS),
        }
    }
    for item in data["items"]:
        if len(item["images"]) != 1 or len(item["images"][0]) > 400_000:
            raise ValueError("Expected one reviewed question crop below 400 KB.")
        docs[PACK + "/items/" + item["id"]] = {
            "id": {"stringValue": item["id"]},
            "marks": {"integerValue": str(item["marks"])},
            "images": strings(item["images"]),
        }
    return docs


# Keep CLI authentication and roster identifiers in this one process.
# The parent supplies public question IDs and private crops through stdin.
# Only a fixed status label can reach the console, never a response body.
BRIDGE = r"""
'use strict';
const path = require('node:path');
const {isDeepStrictEqual} = require('node:util');
const [cli, project, mode] = process.argv.slice(1);
const pkg = name => require(path.join(cli, 'lib', name));
const options = () => ({
  skipLog: {body: true, resBody: true, queryParams: true},
  redirect: 'error', timeout: 25000
});
let stage = 'login';
async function execute() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const {pack, docs} = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  delete process.env.FIREBASE_TOKEN;
  const auth = pkg('auth');
  const account = auth.getGlobalDefaultAccount();
  if (!account) throw Error();
  const config = {project};
  auth.setActiveAccount(config, account);
  await pkg('requireAuth').requireAuth(config, true);
  const api = new (pkg('apiv2').Client)({
    urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1'
  });
  stage = 'region';
  const database = 'projects/' + project + '/databases/(default)';
  const root = database + '/documents/';
  const location = (await api.get('/' + database, options())).body;
  if (location.name !== database || location.locationId !== 'asia-southeast1') throw Error();
  stage = 'roster';
  const roster = (await api.get('/' + root + 'members', {
    ...options(), queryParams: new URLSearchParams([
      ['pageSize','11'],['mask.fieldPaths','role'],['mask.fieldPaths','course']
    ])
  })).body;
  if (roster.nextPageToken || !Array.isArray(roster.documents)) throw Error();
  const roles = Object.create(null);
  const prefix = root + 'members/';
  for (const member of roster.documents) {
    const uid = member.name.slice(prefix.length);
    const role = member.fields?.role?.stringValue;
    const course = member.fields?.course;
    if (role === 'student' && course?.stringValue === 'g12') continue;
    if (course && course.stringValue !== 'g11') throw Error();
    if (!member.name.startsWith(prefix) || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)
        || !['student','teacher'].includes(role) || Object.hasOwn(roles, uid)) throw Error();
    roles[uid] = {stringValue: role};
  }
  if (Object.keys(roles).length !== 8 || Object.values(roles).filter(v => v.stringValue === 'student').length !== 7) throw Error();
  if (mode === 'preflight') return 'ready';
  docs[pack + '/internal/access'] = {roles: {mapValue: {fields: {...roles}}}};
  if (mode === 'apply') {
    stage = 'commit';
    const writes = Object.entries(docs).map(([name, fields]) => ({
      update: {name: root + name, fields}, currentDocument: {exists: false}
    }));
    const result = await api.post('/' + database + '/documents:commit', {writes}, options());
    if (result.body.writeResults?.length !== writes.length) throw Error();
  }
  stage = 'verify';
  for (const [name, fields] of Object.entries(docs)) {
    const response = (await api.get('/' + root + name, options())).body;
    if (response.name !== root + name || !isDeepStrictEqual(response.fields, fields)) throw Error();
  }
  return 'verified';
}
execute().then(result => process.stdout.write(result))
         .catch(() => {process.stdout.write(stage); process.exitCode = 1;});
"""


def run_remote(docs, firebase_tools, project, mode, confirmation):
    if (mode not in ("preflight", "apply", "verify") or project != confirmation
            or not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project or "")):
        raise ValueError("Provide the project ID again for the requested operation.")
    if not firebase_tools or not (Path(firebase_tools) / "lib" / "apiv2.js").is_file():
        raise ValueError("Specify the local firebase-tools package directory.")
    data = json.dumps({"pack": PACK, "docs": docs}, separators=(",", ":")).encode("utf-8")
    try:
        result = subprocess.run(
            ["node", "-e", BRIDGE, str(Path(firebase_tools).resolve()), project, mode],
            input=data, capture_output=True, timeout=150, check=False,
        )
    except subprocess.TimeoutExpired:
        raise ValueError("Operation timed out. Use --verify to check the pack before retrying.") from None
    expected = b"ready" if mode == "preflight" else b"verified"
    if result.returncode or result.stdout.strip() != expected:
        failures = {
            b"login": "Check the existing Firebase CLI session.",
            b"region": "Could not verify the default database in Singapore.",
            b"roster": "Expected exactly seven rostered students and one teacher.",
            b"commit": "Create was not confirmed. Use --verify before retrying. Existing documents are protected.",
            b"verify": "Could not confirm the stored papers and access map. Check the approved project.",
        }
        raise ValueError(failures.get(result.stdout.strip(), "Could not verify Firebase operation."))
    return "Verified the region and roster." if mode == "preflight" else "Verified all ten private documents."


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--firebase-tools", type=Path)
    parser.add_argument("--project")
    group = parser.add_mutually_exclusive_group()
    for mode in ("preflight", "apply", "verify"):
        group.add_argument("--" + mode, metavar="PROJECT_ID")
    args = parser.parse_args(argv)
    try:
        docs = documents(args.catalog)
        for mode in ("preflight", "apply", "verify"):
            confirmation = getattr(args, mode)
            if confirmation is not None:
                print(run_remote(docs, args.firebase_tools, args.project, mode, confirmation))
                return
    except (OSError, sqlite3.Error):
        parser.error("Check the local catalogue, executable and permissions.")
    except ValueError as error:
        parser.error(str(error))
    print("Offline only. Verified 8 question images worth 52 marks. No online access.")


if __name__ == "__main__":
    main()
