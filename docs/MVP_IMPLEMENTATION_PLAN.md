# F2R MVP implementation plan

## Goal
Deliver a verifiable vertical slice before expanding into a general-purpose form testing platform.

## Milestone 1 — Scope and sample target
- Create a local sample form with required, conditional, and multi-step fields.
- Document authorised testing boundaries.
- Define expected defects and pass/fail outcomes.

## Milestone 2 — Browser runner
- Launch the sample form with Playwright.
- Capture page URL, title, visible fields, console errors, failed requests, and screenshots.
- Use synthetic inputs only.
- Add run timeouts and a strict allowlist for target origins.

## Milestone 3 — Deterministic checks
- Check required-field behaviour.
- Check invalid and valid input handling.
- Detect fields revealed after interactions.
- Record each finding with a reproducible step sequence and evidence.

## Milestone 4 — Report
- Export a JSON result and a readable HTML report.
- Separate observed facts from inferred causes.
- Include severity, evidence, reproduction steps, and confidence.

## Milestone 5 — Human-reviewed AI assistance
- Provide only collected, redacted evidence to the model.
- Label explanations as hypotheses.
- Require human review before recommendations are accepted.

## Definition of done
- A fresh checkout can install dependencies and run the sample test.
- Tests produce deterministic results in repeated runs.
- No real personal data or unauthorised third-party targets are used.
- Documentation describes exactly what is implemented and what remains planned.
