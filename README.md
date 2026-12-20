# F2R — FormFailure Radar

**Find the failure. Explain the cause. Prove the fix.**

F2R is an AI-assisted form quality intelligence project intended to help teams test online forms, identify reproducible failures, understand likely causes, and verify fixes.

> **Repository status:** Initial project documentation only. The application, integrations, automated checks, and demo are not yet present in this repository. Do not treat planned capabilities as implemented.

## Intended workflow

1. **Authorise** — Confirm permission and scope before testing a form.
2. **Configure** — Select scenarios and use synthetic test data.
3. **Observe** — Inspect rendered fields, browser events, network outcomes, and navigation.
4. **Detect** — Apply deterministic checks to observable failures.
5. **Explain** — Generate evidence-linked diagnostic hypotheses with AI.
6. **Review** — Let a human validate findings and proposed actions.
7. **Verify** — Rerun the scenario to check whether a fix resolved the issue.

## Planned capabilities

- Dynamic and conditional field discovery
- Multi-step form journey testing
- Validation and submission-path checks
- Accessibility checks
- Browser console and network evidence capture
- Evidence-linked defect reports
- AI-assisted explanations kept distinct from verified facts
- Repeatable regression scenarios

## Proposed technology direction

- Frontend: React + TypeScript
- API/orchestration: Python + FastAPI
- Browser automation: Playwright
- Accessibility checks: axe-core
- Persistence: PostgreSQL
- AI: LLM-assisted interpretation of collected evidence

These are proposed choices, not claims that these components are already integrated.

## Safety and privacy principles

- Test only forms for which the operator has explicit authorisation.
- Prefer synthetic data; avoid collecting real personal or sensitive data.
- Redact secrets and personal data from logs and screenshots.
- Do not bypass CAPTCHA, authentication, rate limits, or access controls.
- Keep AI-generated explanations labelled as hypotheses until reviewed.
- Use bounded test runs and respect the target service.

## Development roadmap

- [ ] Define MVP scope and acceptance criteria
- [ ] Create the application scaffold
- [ ] Implement an authorised Playwright test runner
- [ ] Add deterministic field and validation checks
- [ ] Capture structured evidence
- [ ] Add accessibility checks
- [ ] Add AI-assisted evidence summaries
- [ ] Build a results dashboard
- [ ] Add repeatable regression runs
- [ ] Test end-to-end and publish a verified demo

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion, and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.

## Current next step

Build a small, working vertical slice: an authorised test of a sample form that discovers fields, performs safe synthetic interactions, records a deterministic validation failure, and exports an evidence-backed report.
