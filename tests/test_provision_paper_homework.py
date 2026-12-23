"""Offline uploader tests and synthetic permission cases for the Firebase rules evaluator."""

from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from unittest.mock import patch

from scripts import provision_paper_homework as ops


ROOT = Path(__file__).resolve().parents[1]
RULES = (ROOT / "deploy/firebase/firestore.rules").read_text(encoding="utf-8")
PACK = ops.PACK
IDS = list(ops.QUESTIONS)
SAMPLE = {
    "items": [
        {"id": qid, "marks": marks, "images": ["data:image/png;base64,AA=="]}
        for qid, marks in ops.QUESTIONS.items()
    ]
}


def rule_cases():
    """Return label and TestCase pairs with simulated users and database lookups."""
    prefix = "/databases/(default)/documents/"
    timestamp = "2026-12-25T10:00:00Z"
    owner, peer, staff = "sample-A", "sample-B", "sample-T"
    roles = {owner: "student", peer: "student", staff: "teacher"}
    item = PACK + "/items/" + IDS[0]
    access = PACK + "/internal/access"
    path = PACK + "/handins/" + owner + "_"
    answers = dict.fromkeys(IDS, "Worked answer")
    receipt = {"uid": owner, "version": 1, "submitted": 1798192800000, "received": timestamp, "answers": answers}
    suites = []

    def mock(method, key, value):
        return {"function": method, "args": [{"exactValue": prefix + key}], "result": {"value": value}}

    def check(label, allow, method, key, user, old=None, new=None, extra=(), revoked=False):
        request = {"method": method, "path": prefix + key, "time": timestamp,
                   "auth": {"uid": user, "token": {}} if user else None}
        mocks = list(extra)
        if user:
            if method == "create" and key.startswith(PACK + "/handins/"):
                mocks.append(mock("existsAfter", PACK + "/studentDrafts/" + user, False))
            member = "members/" + user
            mocks.append(mock("exists", member, not revoked))
            if not revoked:
                mocks.append(mock("get", member, {"data": {"role": roles.get(user, "student")}}))
                mocks.append(mock("get", access, {"data": {"roles": roles}}))
        if new is not None:
            request["resource"] = {"data": new}
        case = {"expectation": "ALLOW" if allow else "DENY", "request": request,
                "pathEncoding": "PLAIN", "functionMocks": mocks}
        if old is not None:
            case["resource"] = {"data": old}
        suites.append([label, case])

    check("student opens paper set", True, "get", PACK, owner)
    check("teacher opens question", True, "get", item, staff)
    check("student opens question", True, "get", item, peer)
    check("guest access denied", False, "get", item, None)
    check("later member excluded", False, "get", item, "new-member")
    check("revoked member excluded", False, "get", item, owner, revoked=True)
    check("different pack", False, "get", "paperPacks/other", staff)
    check("unknown question", False, "get", PACK + "/items/9618_s21_11_q2", staff)
    check("pack listing closed", False, "list", PACK, staff)
    check("question listing closed", False, "list", item, owner)
    check("roster is internal", False, "get", access, staff)
    check("roster editing denied", False, "update", access, staff, {}, {"roles": {}})
    check("teacher cannot upload via client", False, "create", item, staff, new={"id": IDS[0]})
    check("student cannot delete item", False, "delete", item, owner, old={"id": IDS[0]})
    check("first version", True, "create", path + "1", owner, new=receipt)
    check("teacher list", True, "list", path + "1", staff, old=receipt)
    check("teacher read", True, "get", path + "1", staff, old=receipt)
    check("own version", True, "get", path + "1", owner, old=receipt)
    check("own next path", True, "get", path + "2", owner)
    check("path outside history", False, "get", path + "11", owner)
    check("owner cannot list class", False, "list", path + "1", owner, old=receipt)
    check("peer cannot read", False, "get", path + "1", peer, old=receipt)
    check("guest cannot read", False, "get", path + "1", None, old=receipt)
    check("revoked owner", False, "get", path + "1", owner, old=receipt, revoked=True)
    check("peer cannot submit for owner", False, "create", path + "1", peer, new=receipt)
    check("teacher cannot submit", False, "create", path + "1", staff, new=receipt)
    check("owner cannot edit", False, "update", path + "1", owner, receipt, receipt)
    check("teacher cannot erase", False, "delete", path + "1", staff, old=receipt)
    check("mismatched ID", False, "create", path + "2", owner, new=receipt)
    for number, exists, allow in [(2, True, True), (2, False, False), (10, True, True), (11, True, False)]:
        check(f"version {number} prior {exists}", allow, "create", path + str(number), owner,
              new=dict(receipt, version=number), extra=[mock("exists", path + str(number - 1), exists)])
    for label, change in [
        ("untrusted received time", {"received": "2026-12-24T10:00:00Z"}),
        ("invalid submitted time", {"submitted": "yesterday"}),
        ("wrong owner field", {"uid": peer}),
        ("extra grade field", {"score": 52}),
        ("too long", {"answers": {**answers, IDS[0]: "a" * 4001}}),
        ("all answers empty", {"answers": dict.fromkeys(IDS, "")}),
        ("only whitespace", {"answers": dict.fromkeys(IDS, " \n ")}),
        ("only wide spaces", {"answers": dict.fromkeys(IDS, "\u3000")}),
        ("control characters", {"answers": {**answers, IDS[0]: "line\x00break"}}),
        ("wrong answer type", {"answers": {**answers, IDS[0]: 22}}),
        ("missing answer", {"answers": {x: "ok" for x in IDS[:-1]}}),
        ("extra answer", {"answers": {**answers, "other": "ok"}}),
    ]:
        check(label, False, "create", path + "1", owner, new={**receipt, **change})
    check("maximum multiline answer", True, "create", path + "1", owner,
          new=dict(receipt, answers={**answers, IDS[0]: "a\n" * 2000}))
    check("only last question answered", True, "create", path + "1", owner,
          new=dict(receipt, answers={**dict.fromkeys(IDS, ""), IDS[-1]: "One answer"}))
    return suites


# This local replacement records simulated Firestore calls inside a single
# process. It never loads firebase-tools or contacts a service.
FAKE_CLIENT = r"""
const store = new Map();
const root = 'projects/demo-class/databases/(default)';
const docs = root + '/documents/';
const pack = docs + 'paperPacks/ch1-week-01-original';
function check(ok) {if (!ok) throw Error('Invalid simulated request');}
exports.Client = class {
  async get(path, opts) {
    check(opts.skipLog.resBody && opts.skipLog.body);
    if (path === '/' + root) return {body: {name: root, locationId: 'REGION'}};
    if (path === '/' + docs + 'members') {
      check(opts.queryParams.getAll('mask.fieldPaths').join() === 'role,course');
      const documents = Array.from({length: COUNT}, (_, i) => ({
        name: docs + 'members/fake-' + i, fields: {role:{stringValue:i === 0 ? 'teacher':'student'}}
      }));
      documents.push({name:docs+'members/senior',fields:{role:{stringValue:'student'},course:{stringValue:'g12'}}});
      return {body:{documents}};
    }
    check(store.has(path.slice(1)));
    return {body:store.get(path.slice(1))};
  }
  async post(path, body, opts) {
    check(path === '/' + root + '/documents:commit' && opts.skipLog.body && opts.skipLog.resBody);
    check(body.writes.length === 10);
    for (const record of body.writes) {
      const {name, fields} = record.update;
      check(record.currentDocument.exists === false && !store.has(name));
      if (name === pack + '/internal/access') {
        const roles = fields.roles.mapValue.fields;
        check(Object.keys(roles).length === 8 && roles['fake-0'].stringValue === 'teacher');
      } else if (name === pack) {
        check(Object.keys(fields).length === 3 && fields.ids.arrayValue.values.length === 8);
      } else {
        check(name === pack + '/items/' + fields.id.stringValue && Object.keys(fields).length === 3);
        check(fields.images.arrayValue.values.length === 1);
      }
      store.set(name, JSON.parse(JSON.stringify(record.update)));
    }
    return {body:{writeResults:body.writes.map(() => ({}))}};
  }
};
"""


class PrivatePaperProvisioning(unittest.TestCase):
    def setUp(self):
        self.build = self.enterContext(patch.object(ops, "pack", return_value=json.dumps(SAMPLE).encode()))

    def test_offline_default_never_starts_node(self):
        with patch.object(ops.subprocess, "run") as launch, redirect_stdout(io.StringIO()):
            ops.main(["--catalog", "synthetic"])
        launch.assert_not_called()
        self.build.assert_called_once_with(Path("synthetic"), IDS, "Week 1")

    def test_contract_and_bounds(self):
        docs = ops.documents(None)
        self.assertEqual(set(docs), {PACK, *(PACK + "/items/" + qid for qid in IDS)})
        self.assertEqual(sum(ops.QUESTIONS.values()), 52)
        self.assertEqual([x["stringValue"] for x in docs[PACK]["ids"]["arrayValue"]["values"]], IDS)
        for qid, marks in ops.QUESTIONS.items():
            item = docs[PACK + "/items/" + qid]
            self.assertEqual(set(item), {"id", "marks", "images"})
            self.assertEqual(item["marks"]["integerValue"], str(marks))
        for change in ({"marks": 2}, {"images": ["a" * 400001]}, {"id": "other"}):
            altered = json.loads(json.dumps(SAMPLE))
            altered["items"][0].update(change)
            self.build.return_value = json.dumps(altered).encode()
            with self.assertRaises(ValueError):
                ops.documents(None)

    def test_rules_contract_matches_pinned_task(self):
        self.assertIn(PACK.split("/")[1], RULES)
        scope = RULES.split("function paperIds()", 1)[1].split("function paperAnswer(", 1)[0]
        self.assertEqual(re.findall(r"'(9618_[a-z0-9_]+)'", scope), IDS)
        self.assertEqual(re.findall(r"paperAnswer\(answers\['([^']+)'\]\)", RULES), IDS)
        self.assertEqual(re.findall(r"hasPaperText\(answers\['([^']+)'\]\)", RULES), IDS)
        self.assertIn("data.version <= 10", RULES)
        self.assertIn("value.size() <= 4000", RULES)
        cases = rule_cases()
        self.assertEqual(len(cases), len({name for name, _ in cases}))
        self.assertEqual(set(t["expectation"] for _, t in cases), {"ALLOW", "DENY"})

    def test_rejects_unconfirmed_project(self):
        with patch.object(ops.subprocess, "run") as launch, self.assertRaises(ValueError):
            ops.run_remote({}, None, "demo-class", "apply", "wrong-project")
        launch.assert_not_called()

    @unittest.skipUnless(shutil.which("node"), "Node required for the simulated CLI")
    def test_local_simulator_checks_region_roster_and_atomic_create(self):
        with tempfile.TemporaryDirectory() as folder:
            lib = Path(folder) / "lib"
            lib.mkdir()
            (lib / "auth.js").write_text(
                "exports.getGlobalDefaultAccount = () => ({}); exports.setActiveAccount = () => {};", encoding="utf-8")
            (lib / "requireAuth.js").write_text("exports.requireAuth = async () => {};", encoding="utf-8")
            docs = ops.documents(None)

            def run(mode, count=8, region="asia-southeast1"):
                source = FAKE_CLIENT.replace("COUNT", str(count)).replace("REGION", region)
                (lib / "apiv2.js").write_text(source, encoding="utf-8")
                return ops.run_remote(docs, folder, "demo-class", mode, "demo-class")

            self.assertIn("roster", run("preflight"))
            self.assertIn("ten private", run("apply"))
            with self.assertRaisesRegex(ValueError, "Singapore"):
                run("apply", region="elsewhere")
            with self.assertRaisesRegex(ValueError, "seven"):
                run("apply", count=9)
            with self.assertRaisesRegex(ValueError, "confirm"):
                run("verify")


if __name__ == "__main__":
    unittest.main()
