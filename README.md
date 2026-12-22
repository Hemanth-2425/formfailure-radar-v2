# F2R — FormFailure Radar

**Find the failure. Explain the cause. Prove the fix.**

F2R is a form-quality intelligence prototype. It runs controlled browser checks against a bundled local sample form, records observed evidence and exports a report.

## Current working prototype

The repository includes:
- A local web dashboard at `http://127.0.0.1:4173`
- A Playwright runner for the bundled sample registration form
- Conditional-field discovery and synthetic form interactions
- Native invalid-email validation checks
- Browser page-error, console-error and failed-request capture
- Initial and post-interaction deterministic accessibility checks for document language, duplicate IDs, accessible names, ARIA references, heading-level jumps and visible negative tabindex
- Evidence-derived dashboard check statuses (PASS, REVIEW or FAIL)
- JSON and HTML report exports
- A DNS-aware URL policy preflight with tests
- A bounded HTTP GET primitive that pins each request to a validated address, requires an exact host allowlist, revalidates redirects and caps redirect count, timeout and response bytes

**Important integration limitation:** The safe HTTP GET primitive is not yet connected to the Playwright browser runner or dashboard. It does not crawl forms or execute target-site JavaScript. External URL scanning remains disabled. The current runner still scans only the bundled local sample form.

The accessibility checks are an initial deterministic subset, not a complete WCAG conformance audit. Evidence currently consists of structured observations, check results, findings and reproduction steps; screenshot capture and full interaction traces are not implemented. AI-generated root-cause explanations and scan history/regression comparisons are not implemented.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
npm run install:browsers
npm start
```

Open `http://127.0.0.1:4173` and choose **Run sample scan**.

To run the browser checks and unit tests directly:

```bash
npm test
npm run test:headed
```

Reports are written to `artifacts/f2r-report.json` and `artifacts/f2r-report.html`.

## Current sample workflow

1. Open the bundled sample registration form in Chromium.
2. Record the initial title, fields and deterministic accessibility observations.
3. Select Student, verify that the conditional institution field appears, and audit accessibility again in the changed UI state.
4. Submit an invalid synthetic email and verify native browser rejection.
5. Complete a valid synthetic path and verify the confirmation message.
6. Convert collected observations into stable check results and render them in the dashboard.
7. Export the JSON or HTML evidence report.

The PASS/REVIEW/FAIL statuses describe only these bundled sample scenarios. A PASS is not a claim that an arbitrary website is accessible or defect-free.

## Roadmap

- [x] Local sample-form Playwright runner
- [x] Dashboard and report downloads
- [x] Conditional field and native validation checks
- [x] Initial deterministic accessibility checks (limited subset; not a full WCAG audit)
- [x] Re-audit accessibility after the sample's conditional field is revealed
- [x] Evidence-derived dashboard check states
- [x] DNS-aware URL policy preflight tests
- [x] Bounded DNS-pinned HTTP GET primitive and redirect/scope tests (not yet integrated into browser scanning)
- [ ] Browser request interception/proxy that applies the same network policy to every navigation, script, iframe, fetch, XHR and resource request
- [ ] Authorised external URL scanning with explicit ownership/permission confirmation and strict target scope
- [ ] Screenshot evidence and reproducible interaction traces
- [ ] AI-assisted evidence summaries, clearly separated from verified facts
- [ ] Scan history and regression comparisons
- [ ] End-to-end tests for dashboard workflows and deployment

## Safety and privacy

- Test only forms for which the operator has explicit authorisation.
- The current runner is restricted to the bundled local sample form; it does not scan user-supplied or third-party URLs.
- Use synthetic data. Do not enter real personal, financial, authentication or other sensitive data into test forms.
- Reports may contain page text, field labels, validation messages and browser error details. Review and redact reports before sharing them.
- Do not bypass CAPTCHA, authentication, rate limits or access controls.
- Do not interpret deterministic checks as a legal or formal accessibility certification.
- Keep AI-generated explanations labelled as hypotheses if and when that capability is introduced; require human review before acting on recommendations.
- Keep test runs bounded and respect the target service.

The safe HTTP helper is a narrow fetch primitive, not a complete browser isolation boundary. Before external scanning is enabled, every browser-originated network request must be routed through an enforcement layer that validates the exact target scope, resolves and blocks loopback/private/link-local/reserved destinations, pins outbound connections to validated IPs, validates every redirect, restricts protocols and ports, caps requests/timeouts/response sizes, and includes adversarial tests. Browser subresources, scripts, frames, popups, WebSockets and service workers must not be able to bypass that layer. Documentation or preflight validation alone is not a security control.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.
