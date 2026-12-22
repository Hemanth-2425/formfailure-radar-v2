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
- GitHub Actions smoke-test workflow

**Scope limitations:** The runner currently scans only the bundled local sample form. It does not accept arbitrary website URLs or crawl external pages. The accessibility checks are an initial deterministic subset, not a complete WCAG conformance audit. Evidence currently consists of structured observations, check results, findings and reproduction steps; screenshot capture and full interaction traces are not implemented. AI-generated root-cause explanations and scan history/regression comparisons are not implemented.

The `src/url-policy.mjs` module is a DNS-aware URL policy preflight with unit tests. It is not connected to the browser runner, does not pin the browser's network connections to validated IPs, and must not be treated as a complete SSRF boundary or as permission to enable external scanning.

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
- [x] DNS-aware URL policy preflight tests (not connected to external scanning)
- [ ] Screenshot evidence and reproducible interaction traces
- [ ] Authorised external URL scanning with connection-pinned DNS, SSRF protections and strict scope controls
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

External URL scanning is intentionally not enabled. Before it can be introduced, the implementation must enforce explicit target scope, resolve and block loopback/private/link-local/reserved destinations, pin outbound connections to validated IPs to prevent DNS rebinding, validate every redirect destination, restrict protocols and ports, cap requests/timeouts/response sizes, and include adversarial tests. Documentation or preflight validation alone is not a security control.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.
