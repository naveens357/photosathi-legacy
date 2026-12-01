# Instructions for Claude (PhotoSathi FYP)

Read `README.md` at the start of every session. It holds the goal, scope, rules, the decision log and progress. Follow it.

- The owner is Naveen. This is his Final Year Project (CS6P05NI, Islington College).
- On 23 Nov 2026 the supervisor accepted the proposal and every feature built up to D-079 (README D-080). That is the agreed scope.
- Don't add features outside the agreed scope without asking. New scope should be shown to the supervisor before it is built.
- The supervisor's next requests are the system workflow (how every part works, end to end) and a report on the system. Both are tracked in README §8.
- Comment code as described in README §6: a docstring for every file, class and function; explain *why*; cite decision IDs (D-00x).
- When a decision changes how something is built, add a new entry to the README decision log with its date and reason. Never rewrite old entries.
- Tick off README §8 Progress as work is completed.
- Ask before making any choice that is still marked PROPOSED in the decision log (e.g. D-012).
- Commit little and often with Conventional Commit messages. Ask before pushing.
- Never add AI attribution anywhere: no `Co-Authored-By: Claude`, no "Generated with Claude Code", no "written by Claude" in commits, PRs, code or docs.
- Write commit messages for the supervisor to follow:
  - Subject: `type(scope): what changed`, imperative, max 72 chars.
  - Body: what changed and why in plain sentences, the decision IDs (D-00x) it follows, and how it was tested.
  - One logical change per commit, so the history reads as a step-by-step story of the build.
@AI_ENGINEERING.md