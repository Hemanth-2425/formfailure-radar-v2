# F2R Radar — Product Experience Blueprint

**Status:** Design proposal / prototype review  
**Implementation status:** Not integrated into the production application  
**Audience:** Form owners, admissions/recruitment operations, QA engineers, developers and decision-makers

## Product promise

**Find the failure. Explain the cause. Prove the fix.**

F2R should make a complex technical quality process understandable to a non-technical form owner while preserving enough detail for an engineer to reproduce and resolve an issue.

## Information architecture

| Area | Primary user question | Core experience |
|---|---|---|
| Command Centre | What needs attention now? | Health overview, priority queue, recent activity, scan entry |
| Form Scanner | What should we test? | Authorisation, target scope, scenarios, synthetic data policy |
| Journey Explorer | Where does the applicant journey break? | Step map, branch coverage, blocked/unreached states |
| Findings | What is wrong and how urgent is it? | Search, severity, category, ownership and status |
| Evidence Lab | Can I reproduce and trust this finding? | Screenshot/video frame, trace, timestamp, exact steps |
| AI Investigation | What might explain this behaviour? | Observations, hypotheses, confidence, unknowns, suggested checks |
| Regression Lab | Did the fix actually work? | Same scenario comparison, changed outcomes, regression detection |
| Analytics | What patterns should we address? | Trends, repeat failures, form-level quality and fix time |
| Reports | What should I share? | Executive summary plus technical evidence appendix |
| Workspace | Who can do what, and where can scans run? | Roles, authorisation records, scope and privacy controls |

## Interaction model

- The first screen prioritises next actions, not vanity metrics.
- Each metric links to the records behind it.
- Clicking a finding opens a detail view without losing the user's place.
- Findings separate **severity** (impact) from **confidence** (strength of evidence).
- Journey steps use explicit states: passed, failed, blocked, skipped, not reached and not tested.
- AI output is structured as: observed evidence → hypothesis → uncertainty → verification steps.
- A regression pass requires the same scenario and comparable conditions; changed or skipped tests are not passes.
- Demo data is always visibly labelled as illustrative.

## Visual system proposal

- Dark navy workspace with optional accessible light theme.
- Blue/cyan accents for navigation and action, green for verified pass, amber for review, red for confirmed high-impact failure, purple for AI-assisted content.
- High information density in tables, with generous spacing in primary actions and explanations.
- Consistent status chips, severity tags, empty states, inline help and progressive disclosure.
- Avoid decorative animation where it delays or obscures scan status.
- Keyboard-visible focus, semantic headings, labelled controls, reduced-motion support and accessible contrast are required before implementation approval.

## Trust and safety gates

Before any external scan is implemented:
1. Require explicit ownership or written authorisation.
2. Bind each scan to approved domains, paths, methods and a time window.
3. Revalidate DNS and every redirect; block loopback, private, link-local and metadata destinations.
4. Set strict time, size, concurrency and request limits.
5. Never bypass login controls, CAPTCHA, rate limits or access restrictions.
6. Use synthetic data and prevent secrets/PII from entering evidence.
7. Make scan cancellation and audit history available.
8. Keep AI explanations separate from deterministic observations and require human review.

## What this prototype does not prove

The interface does not establish that the scanner can execute these workflows. All sample findings, scores, charts, history and scan results are mock data. External URL scanning, real AI diagnosis, persistence, team access, exports and evidence capture remain implementation work.

## Approval checklist

- [ ] Information architecture and module names accepted
- [ ] Command Centre priorities and metrics accepted
- [ ] Scan setup and authorisation flow accepted
- [ ] Journey states and failure detail accepted
- [ ] Evidence and AI explanation presentation accepted
- [ ] Regression comparison accepted
- [ ] Desktop and mobile behaviour accepted
- [ ] Accessibility review completed
- [ ] Scope, privacy and security gates accepted
