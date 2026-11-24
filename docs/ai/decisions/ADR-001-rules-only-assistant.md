# ADR-001: Keep the assistant rules-only for now

Date: 24 Nov 2026 · Status: accepted (Naveen) · README decision: D-081

## Context

Smart search and the team matcher (D-077) can call an optional language model through `backend/assistant/llm.py`, but no model has been configured or evaluated. The AI audit (`docs/ai/AUDIT.md`) built an eval set and found the rule parser already passed 96.7% of normal search cases. Its misses were a small influencer bug, Devanagari text, and a guessed role for off-topic briefs. None of these needed a model.

## Decision

Keep both features rules-only. Fix the gaps in the rules and measure each fix with `python manage.py run_evals`. Leave the model path in the code, switched off, as an experiment that must not be turned on without first:

1. choosing a model and recording why (playbook Phase 3);
2. moving its two prompts into versioned files;
3. logging each call (model, prompt version, latency, tokens, cost);
4. masking phone numbers and emails before text leaves the server;
5. beating the rules on the eval set, including real users' searches.

## Evidence

| Run | Search | Adversarial | Team roles |
|---|---|---|---|
| Baseline v2 (`3140626`) | 88.2% (34) | 90.0% (10) | 85.7% (14) |
| Influencer niche fix (`34dc348`) | 91.2% | 90.0% | 85.7% |
| No guessed roles (`22377d1`) | 91.2% | 90.0% | 100% |
| Devanagari (`1f443ba`) | 100% | 100% | 100% |

Results are in `backend/evals/results/`. Latency stayed at about 1–3 ms per search.

## Consequences

- **Pros:** free; no data sent to third parties; predictable, explainable and testable; works offline.
- **Cons:** new wording, places or Nepali words must be added to the rule tables by hand.
- **Limit of the evidence:** the eval cases were written by the developer, so 100% means the known gaps are fixed, not that real users will always be understood. Collecting real searches (audit gap 3) is the next way to find what's missing. It needs Naveen's approval because it would store what people type.
