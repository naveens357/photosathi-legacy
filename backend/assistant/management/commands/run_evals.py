"""
`python manage.py run_evals`: score the assistant against its eval sets.

Part of the AI engineering playbook (AI_ENGINEERING.md, Phase 2): no
change to how the assistant reads text (rules, prompts, model) is kept
unless this runner shows its effect. It calls the real code paths the
API uses (search.understand and team.suggest_team), so the scores
describe what users get.

Datasets live in backend/evals/datasets/ (one JSON case per line):
- search_golden.jsonl, search_adversarial.jsonl: a sentence and the
  search filters it should become ("expected"), plus keys that must not
  appear ("must_not").
- team_roles.jsonl: a project brief and the roles it needs.

Scoring is exact (functional correctness), no AI judge: a search case
passes only when the filters equal the expected ones exactly; each
expected field is also scored on its own. A team case passes when the
role set matches.

Usage (inside Docker):
    python manage.py run_evals --sha <git sha> [--save] [--today 2026-11-24]
"""

import json
import time
from collections import defaultdict
from datetime import date
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from assistant import llm
from assistant.search import understand
from assistant.team import suggest_team

DATASETS = Path(settings.BASE_DIR) / "evals" / "datasets"
RESULTS = Path(settings.BASE_DIR) / "evals" / "results"
# The day the expected dates were written for: "tomorrow", "12 Mangsir"
# and "next Saturday" are relative, so evals pin the day.
EVAL_DAY = "2026-11-24"


def load(name: str) -> list[dict]:
    """The cases in one dataset file."""
    lines = (DATASETS / name).read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def percentile(values: list[float], share: float) -> float:
    """The value below which `share` of the values fall (nearest rank)."""
    if not values:
        return 0.0
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, round(share * len(ordered)) - 1))
    return round(ordered[index], 2)


def score_search(cases: list[dict], today: date) -> dict:
    """Run search cases and score them field by field and as a whole."""
    rows = []
    for case in cases:
        start = time.perf_counter()
        intent, engine = understand(case["input"], today)
        elapsed = (time.perf_counter() - start) * 1000
        got = intent.params()
        expected = case["expected"]
        fields = {key: got.get(key) == value for key, value in expected.items()}
        violations = [key for key in case.get("must_not", []) if key in got]
        rows.append(
            {
                "id": case["id"],
                "slice": case["slice"],
                "input": case["input"],
                "expected": expected,
                "got": got,
                "engine": engine,
                "fields_ok": sum(fields.values()),
                "fields_total": len(fields),
                "must_not_violations": violations,
                "pass": got == expected and not violations,
                "ms": round(elapsed, 2),
            }
        )
    return summarize(rows)


def score_team(cases: list[dict], today: date) -> dict:
    """Run team cases and compare the suggested role sets."""
    rows = []
    for case in cases:
        start = time.perf_counter()
        plan = suggest_team(case["input"], today)
        elapsed = (time.perf_counter() - start) * 1000
        got = sorted(role["role"] for role in plan["roles"])
        expected = sorted(case["expected_roles"])
        hits = len(set(got) & set(expected))
        rows.append(
            {
                "id": case["id"],
                "slice": case["slice"],
                "input": case["input"],
                "expected": expected,
                "got": got,
                "engine": plan["engine"],
                "fields_ok": hits,
                "fields_total": max(len(expected), len(got), 1),
                "must_not_violations": [],
                "pass": got == expected,
                "ms": round(elapsed, 2),
            }
        )
    return summarize(rows)


def summarize(rows: list[dict]) -> dict:
    """Pass rate overall and per slice, field accuracy and latency."""
    by_slice: dict[str, list[bool]] = defaultdict(list)
    for row in rows:
        by_slice[row["slice"]].append(row["pass"])
    latencies = [row["ms"] for row in rows]
    total_fields = sum(row["fields_total"] for row in rows) or 1
    return {
        "cases": len(rows),
        "pass_rate": round(sum(row["pass"] for row in rows) / len(rows), 3),
        "field_accuracy": round(
            sum(row["fields_ok"] for row in rows) / total_fields, 3
        ),
        "by_slice": {
            name: round(sum(passes) / len(passes), 3)
            for name, passes in sorted(by_slice.items())
        },
        "latency_ms": {
            "p50": percentile(latencies, 0.5),
            "p95": percentile(latencies, 0.95),
        },
        "engines": dict(
            sorted(
                {
                    e: sum(r["engine"] == e for r in rows)
                    for e in {r["engine"] for r in rows}
                }.items()
            )
        ),
        "rows": rows,
    }


class Command(BaseCommand):
    """Run every eval set and print (and optionally save) the scores."""

    help = "Score smart search and the team matcher against their eval sets."

    def add_arguments(self, parser) -> None:
        """--sha, --today and --save."""
        parser.add_argument("--sha", default="unknown", help="Git commit being tested.")
        parser.add_argument(
            "--today", default=EVAL_DAY, help="Pinned day for relative dates."
        )
        parser.add_argument(
            "--save", action="store_true", help="Write results to evals/results/."
        )
        parser.add_argument(
            "--label", default="run", help="File name prefix, e.g. baseline."
        )

    def handle(self, *args, **options) -> None:
        """Run, print a summary table and the failures, maybe save."""
        today = date.fromisoformat(options["today"])
        report = {
            "sha": options["sha"],
            "eval_day": today.isoformat(),
            "model": settings.AI_MODEL if llm.enabled() else "none (rules only)",
            "prompt_versions": "inline in assistant/search.py and assistant/team.py "
            "(unversioned)",
            "search_golden": score_search(load("search_golden.jsonl"), today),
            "search_adversarial": score_search(load("search_adversarial.jsonl"), today),
            "team_roles": score_team(load("team_roles.jsonl"), today),
        }
        self.stdout.write(f"Model: {report['model']}   eval day: {report['eval_day']}")
        for name in ("search_golden", "search_adversarial", "team_roles"):
            part = report[name]
            self.stdout.write(
                f"\n{name}: pass {part['pass_rate']:.1%} of {part['cases']} | "
                f"field accuracy {part['field_accuracy']:.1%} | "
                f"p50 {part['latency_ms']['p50']} ms, "
                f"p95 {part['latency_ms']['p95']} ms | "
                f"engines {part['engines']}"
            )
            for slice_name, rate in part["by_slice"].items():
                self.stdout.write(f"    {slice_name:<18} {rate:.0%}")
            for row in part["rows"]:
                if not row["pass"]:
                    self.stdout.write(
                        f"  FAIL {row['id']} {row['input'][:60]!r}\n"
                        f"       expected {row['expected']}\n"
                        f"       got      {row['got']}"
                        + (
                            f"\n       must_not {row['must_not_violations']}"
                            if row["must_not_violations"]
                            else ""
                        )
                    )
        if options["save"]:
            RESULTS.mkdir(parents=True, exist_ok=True)
            path = RESULTS / f"{options['label']}_{options['sha']}.json"
            path.write_text(json.dumps(report, indent=1, default=str), encoding="utf-8")
            self.stdout.write(f"\nSaved {path.relative_to(settings.BASE_DIR)}")
