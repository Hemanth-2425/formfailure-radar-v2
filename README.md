# F2R — FormFailure Radar

**Find the failure. Explain the cause. Prove the fix.**

F2R is a form-quality intelligence prototype. It runs controlled browser checks, records observed evidence and exports a report.

## Current working prototype

The repository now includes:
- A local web dashboard at `http://127.0.0.1:4173`
- A Playwright runner for the bundled sample registration form
- Conditional-field discovery and synthetic form interactions
- Native invalid-email validation checks
- Browser page-error, console-error and failed-request capture
- JSON and HTML report exports
- GitHub Actions smoke-test workflow

**Scope limitation:** The dashboard currently scans only the bundled local sample form. It does not yet accept arbitrary website URLs, crawl external pages, run a complete accessibility audit, or provide AI-generated root-cause explanations. Those features must not be represented as implemented.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
npm run install:browsers
npm start
```

Open `http://127.0.0.1:4173` and choose **Run sample scan**.

To run the browser checks directly:

```bash
npm test
npm run test:headed
```

Reports are written to `artifacts/f2r-report.json` and `artifacts/f2r-report.html`.

## Intended workflow

1. **Authorise** — confirm permission and scope before testing a form.
2. **Configure** — select scenarios and use synthetic test data.
3. **Observe** — inspect rendered fields, browser events and network outcomes.
4. **Detect** — apply deterministic checks to observable failures.
5. **Explain** — generate evidence-linked diagnostic hypotheses.
6. **Review** — let a human validate findings and proposed actions.
7. **Verify** — rerun the scenario to check whether a fix resolved the issue.

## Roadmap

- [x] Local sample-form Playwright runner
- [x] Dashboard and report downloads
- [x] Conditional field and native validation checks
- [ ] Accessibility audit and keyboard/focus checks
- [ ] Screenshot evidence and reproducible interaction traces
- [ ] Authorised external URL scanning with SSRF protections and strict scope controls
- [ ] AI-assisted evidence summaries, clearly separated from verified facts
- [ ] Scan history and regression comparisons
- [ ] End-to-end tests for the dashboard and deployment

## Safety and privacy

- Test only forms for which the operator has explicit authorisation.
- Prefer synthetic data; avoid real personal or sensitive data.
- Redact secrets and personal data from logs and screenshots.
- Do not bypass CAPTCHA, authentication, rate limits or access controls.
- Keep AI-generated explanations labelled as hypotheses until reviewed.
- Use bounded test runs and respect the target service.

External URL scanning is intentionally not enabled until authorisation, destination validation, private-network blocking, redirect validation, request limits and data-redaction controls are implemented and tested.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.
