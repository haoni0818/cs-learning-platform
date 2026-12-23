"""Private paper marking cases for the Firebase rules evaluator, using synthetic data only."""

from pathlib import Path
import re
import unittest

from scripts.provision_paper_homework import PACK, QUESTIONS


def rule_cases():
    """Return label and TestCase pairs with mocked role, roster and handin lookups."""
    prefix = "/databases/(default)/documents/"
    timestamp = "2026-12-25T10:00:00Z"
    owner, peer, staff = "sample-A", "sample-B", "sample-T"
    roles = {owner: "student", peer: "student", staff: "teacher"}
    items = {qid: {"mark": maximum, "comment": ""} for qid, maximum in QUESTIONS.items()}
    first, second = list(items)[:2]
    complete = {"uid": owner, "version": 1, "received": timestamp, "items": items}
    draft = dict(complete, items={**items, first: {"mark": None, "comment": "Check this step."}})
    assigned = dict(complete, items={
        qid: {"mark": maximum - 1 if i else 0, "comment": "", "skill": 23 if i == 7 else i}
        for i, (qid, maximum) in enumerate(QUESTIONS.items())
    })
    suites = []

    def mock(method, key, value):
        return {"function": method, "args": [{"exactValue": prefix + key}], "result": {"value": value}}

    def check(label, allow, method, collection, user, old=None, new=None, *,
              uid=owner, version=1, handin=True, revoked=False, pack=PACK):
        doc = f"{uid}_{version}"
        request = {"method": method, "path": f"{prefix}{pack}/{collection}/{doc}", "time": timestamp,
                   "auth": {"uid": user, "token": {}} if user else None}
        mocks = []
        if user:
            member = "members/" + user
            mocks.append(mock("exists", member, not revoked))
            if not revoked:
                role = roles.get(user, "teacher" if user == "new-teacher" else "student")
                mocks.append(mock("get", member, {"data": {"role": role}}))
                mocks.append(mock("get", pack + "/internal/access", {"data": {"roles": roles}}))
        if new is not None:
            request["resource"] = {"data": new}
            key = pack + "/handins/" + doc
            mocks.append(mock("exists", key, bool(handin)))
            if handin:
                receipt = {"uid": uid, "version": version} if handin is True else handin
                mocks.append(mock("get", key, {"data": receipt}))
        case = {"expectation": "ALLOW" if allow else "DENY", "request": request,
                "pathEncoding": "PLAIN", "functionMocks": mocks}
        if old is not None:
            case["resource"] = {"data": old}
        suites.append([collection + " " + label, case])

    for group, value in [("markDrafts", draft), ("feedback", complete)]:
        published = group == "feedback"
        check("teacher reads", True, "get", group, staff, value)
        check("teacher lists", True, "list", group, staff, value)
        check("teacher creates", True, "create", group, staff, new=value)
        check("teacher revises", True, "update", group, staff, value, complete)
        check("teacher deletes", not published, "delete", group, staff, value)
        check("student reads", published, "get", group, owner, value)
        check("student reads absent", published, "get", group, owner, version=10)
        check("student reads outside history", False, "get", group, owner, version=11)
        check("student lists", False, "list", group, owner, value)
        check("student creates", False, "create", group, owner, new=value)
        check("student edits", False, "update", group, owner, value, complete)
        check("student deletes", False, "delete", group, owner, value)
        check("peer reads", False, "get", group, peer, value)
        check("guest reads", False, "get", group, None, value)
        check("revoked owner", False, "get", group, owner, value, revoked=True)
        check("new teacher", False, "get", group, "new-teacher", value)
        check("revoked teacher", False, "update", group, staff, value, complete, revoked=True)
        check("other pack", False, "create", group, staff, new=value, pack="paperPacks/other")
        for uid in ["new-member", staff]:
            check("not a roster student " + uid, False, "create", group, staff, uid=uid, new=dict(value, uid=uid))
        for n in [0, 10, 11]:
            check(f"version {n}", n == 10, "create", group, staff, version=n, new=dict(value, version=n))
        for label, receipt in [("missing", False), ("wrong uid", {"uid": peer, "version": 1}),
                               ("wrong version", {"uid": owner, "version": 2})]:
            check("handin " + label, False, "create", group, staff, new=value, handin=receipt)
        for label, change in [
            ("wrong uid", {"uid": peer}),
            ("wrong version", {"version": 2}),
            ("old time", {"received": "2026-12-24T10:00:00Z"}),
            ("extra field", {"total": 52}),
            ("missing question", {"items": {k: v for k, v in items.items() if k != first}}),
            ("extra question", {"items": {**items, "other": items[first]}}),
        ]:
            check(label, False, "update", group, staff, value, {**value, **change})
        for qid, maximum in QUESTIONS.items():
            too_high = {**items, qid: {"mark": maximum + 1, "comment": ""}}
            check("above maximum " + qid, False, "create", group, staff, new=dict(value, items=too_high))
        check("all eight skills assigned", True, "create", group, staff, new=assigned)
        check("remove assigned skills", True, "update", group, staff, assigned, complete)
        check("student assigns skills", False, "update", group, owner, value, assigned)
        check("student reads skills", published, "get", group, owner, assigned)
        check("peer reads skills", False, "get", group, peer, assigned)
        for label, extra in [
            ("unmarked", {"mark": None}),
            ("full marks", {"mark": QUESTIONS[first]}),
            ("negative", {"skill": -1}),
            ("out of range", {"skill": 24}),
            ("fractional", {"skill": 1.5}),
            ("null", {"skill": None}),
            ("text", {"skill": "0"}),
            ("boolean", {"skill": False}),
            ("extra key", {"name": "other"}),
        ]:
            changed = {**assigned["items"], first: {**assigned["items"][first], **extra}}
            check("skill " + label, False, "update", group, staff, value, dict(value, items=changed))

    mixed = {**items, first: assigned["items"][first]}
    check("add one skill", True, "update", "feedback", staff, complete, dict(complete, items=mixed))
    mixed_draft = {**draft["items"], second: assigned["items"][second]}
    check("skill alongside unmarked", True, "update", "markDrafts", staff, draft, dict(draft, items=mixed_draft))

    check("unmarked create", False, "create", "feedback", staff, new=draft)
    check("unmarked edit", False, "update", "feedback", staff, complete, draft)
    for label, allow, item in [
        ("zero and 400 characters", True, {"mark": 0, "comment": "x" * 397 + "\n\r\t"}),
        ("negative", False, {"mark": -1, "comment": ""}),
        ("fraction", False, {"mark": 1.5, "comment": ""}),
        ("string", False, {"mark": "1", "comment": ""}),
        ("boolean", False, {"mark": True, "comment": ""}),
        ("missing comment", False, {"mark": 1}),
        ("missing mark", False, {"comment": ""}),
        ("extra item field", False, {"mark": 1, "comment": "", "private": True}),
        ("non-text comment", False, {"mark": 1, "comment": 0}),
        ("long comment", False, {"mark": 1, "comment": "x" * 401}),
        ("control character", False, {"mark": 1, "comment": "a\n\x00b"}),
        ("C1 control", False, {"mark": 1, "comment": "a\x9fb"}),
    ]:
        check(label, allow, "create", "feedback", staff, new=dict(complete, items={**items, first: item}))
    return suites


class PaperMarkRules(unittest.TestCase):
    def test_per_question_limits_match_provisioned_pack(self):
        path = Path(__file__).resolve().parents[1] / "deploy/firebase/firestore.rules"
        limits = re.findall(r"paperMark\(items\['([^']+)'\], (\d+), draft\)", path.read_text(encoding="utf-8"))
        self.assertCountEqual([(qid, int(n)) for qid, n in limits], QUESTIONS.items())

    def test_cases_identify_collection_and_decision(self):
        cases = rule_cases()
        self.assertEqual(len(cases), len({label for label, _ in cases}))
        for group in ("feedback", "markDrafts"):
            decisions = {case["expectation"] for _, case in cases if f"/{group}/" in case["request"]["path"]}
            self.assertEqual(decisions, {"ALLOW", "DENY"})
