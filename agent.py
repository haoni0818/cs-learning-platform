"""Offline diagnostic harness, not a production grading system."""
from __future__ import annotations
import argparse, json, re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

LABELS = {"index_value", "loop_boundary", "needs_review"}

def timestamp(value: str) -> datetime:
    if not isinstance(value, str):
        raise ValueError('submitted_at must be an ISO timestamp string')
    dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        raise ValueError('submitted_at must include a timezone')
    return dt.astimezone(timezone.utc)

@dataclass(frozen=True)
class Attempt:
    attempt_id: str
    learner_id: str
    question_id: str
    submitted_at: str
    question: str
    answer: str
    gold_label: str | None = None
    gold_source: str | None = None

    @classmethod
    def from_dict(cls, d: dict) -> 'Attempt':
        if not isinstance(d, dict):
            raise ValueError('record must be an object')
        required = ('attempt_id', 'learner_id', 'question_id', 'submitted_at', 'question', 'answer')
        for k in required:
            if not isinstance(d.get(k), str) or (k != 'answer' and not d[k].strip()):
                raise ValueError(f'{k} must be a string' + ('' if k == 'answer' else ' and nonempty'))
        timestamp(d['submitted_at'])
        label = d.get('gold_label')
        source = d.get('gold_source')
        if label is not None and (not isinstance(label, str) or label not in LABELS):
            raise ValueError('unknown gold_label')
        if source not in (None, 'teacher_reviewed', 'ai_generated', 'synthetic'):
            raise ValueError('unknown gold_source')
        if (label is None) != (source is None):
            raise ValueError('gold_label and gold_source must be present together')
        return cls(**{k: d[k] for k in required}, gold_label=label, gold_source=source)

    def public(self) -> dict:
        # Explicit allowlist: model never receives gold labels or historical AI comments.
        # Learner ID is used by the harness for isolation, not passed to a model.
        return {'question_id': self.question_id, 'question': self.question, 'answer': self.answer}


def load(path: str | Path) -> list[Attempt]:
    rows, seen = [], set()
    with open(path, 'rb') as f:
        for n, raw in enumerate(f, 1):
            try:
                line = raw.decode('utf-8')
            except UnicodeDecodeError as e:
                raise ValueError(f'line {n}: file is not valid UTF-8') from e
            if not line.strip():
                continue
            try:
                # Duplicate keys (e.g. two attempt_id values) must not
                # silently fold into whichever value came last.
                def unique(pairs):
                    keys = [key for key, _ in pairs]
                    if len(set(keys)) != len(keys):
                        raise ValueError('duplicate JSON field')
                    return dict(pairs)
                a = Attempt.from_dict(json.loads(line, object_pairs_hook=unique))
                if a.attempt_id in seen:
                    raise ValueError('duplicate attempt_id')
                seen.add(a.attempt_id)
                rows.append(a)
            except (ValueError, TypeError, AttributeError,
                    OverflowError, RecursionError) as e:
                raise ValueError(f'line {n}: {e}') from e
    return sorted(rows, key=lambda a: (timestamp(a.submitted_at), a.attempt_id))


@dataclass(frozen=True)
class Diagnosis:
    label: str
    evidence: str
    next_action: str

class Diagnoser(Protocol):
    def diagnose(self, current: dict, history: list[dict]) -> Diagnosis: ...

class ConservativeBaseline:
    """Deliberately narrow baseline for exercising the harness, not validated teaching logic."""
    def diagnose(self, current: dict, history: list[dict]) -> Diagnosis:
        q, a = current['question'].lower(), current['answer'].lower()
        # Only two explicitly phrased synthetic misconceptions; abstain on other answers.
        if 'index' in q and re.search(r'index\s+(?:is|equals)\s+(?:the\s+)?(?:value|element)', a):
            return Diagnosis('index_value', 'Answer explicitly equates an index with a stored value.', 'ask_diagnostic_question')
        if 'range(5)' in q and re.search(r'\b0\s*(?:to|through)\s*5\b', a):
            return Diagnosis('loop_boundary', 'Answer includes 5 in the output of range(5).', 'ask_diagnostic_question')
        return Diagnosis('needs_review', 'Insufficient evidence for these two narrow rules.', 'teacher_review')


def run(attempts: list[Attempt], diagnoser: Diagnoser, history_limit: int = 3) -> list[tuple[Attempt, Diagnosis]]:
    if type(history_limit) is not int or history_limit < 0:
        raise ValueError('history_limit must be a non-negative integer')
    by_learner: dict[str, list[Attempt]] = defaultdict(list)
    result = []
    for a in sorted(attempts, key=lambda x: (timestamp(x.submitted_at), x.attempt_id)):
        earlier = [p for p in by_learner[a.learner_id] if timestamp(p.submitted_at) < timestamp(a.submitted_at)]
        context = [p.public() for p in earlier[-history_limit:]] if history_limit else []
        d = diagnoser.diagnose(a.public(), context)
        if (getattr(d, 'label', None) not in LABELS
                or getattr(d, 'next_action', None) not in ('ask_diagnostic_question', 'teacher_review')
                or not isinstance(getattr(d, 'evidence', None), str) or not d.evidence.strip()):
            raise ValueError('diagnoser returned an invalid decision')
        if d.label == 'needs_review' and d.next_action != 'teacher_review':
            raise ValueError('uncertain diagnosis must route to teacher review')
        result.append((a, d))
        by_learner[a.learner_id].append(a)
    return result


def evaluate(results: list[tuple[Attempt, Diagnosis]], source: str = 'teacher_reviewed') -> dict:
    if source not in ('teacher_reviewed', 'synthetic'):
        raise ValueError('AI-generated labels are not evaluation gold')
    rows = [(a, d) for a, d in results if a.gold_source == source and a.gold_label is not None]
    answered = [(a, d) for a, d in rows if d.label != 'needs_review']
    correct = sum(a.gold_label == d.label for a, d in answered)
    target_count = sum(a.gold_label != 'needs_review' for a, _ in rows)
    return {'label_source': source, 'evaluated': len(rows), 'excluded': len(results) - len(rows),
            'coverage': len(answered) / len(rows) if rows else None,
            'precision_on_non_abstained': correct / len(answered) if answered else None,
            'recall_on_diagnosable_examples': correct / target_count if target_count else None,
            'predicted_counts': dict(Counter(d.label for _, d in rows))}


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('input', help='de-identified JSONL attempts')
    p.add_argument('--source', choices=['teacher_reviewed', 'synthetic'], default='teacher_reviewed')
    p.add_argument('--history-limit', type=int, default=3)
    p.add_argument('--cutoff', help='evaluate only records at/after an ISO timestamp; earlier records provide context')
    args = p.parse_args()
    attempts = load(args.input)
    rows = run(attempts, ConservativeBaseline(), args.history_limit)
    if args.cutoff:
        cutoff = timestamp(args.cutoff)
        rows = [(a, d) for a, d in rows if timestamp(a.submitted_at) >= cutoff]
    print(json.dumps({'input_count': len(attempts), 'metrics': evaluate(rows, args.source),
                      'note': 'Offline rules baseline; not LLM or validated clinical/educational assessment.'}, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
