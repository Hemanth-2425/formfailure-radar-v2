# F2R — FormFailure Radar

**Find the failure. Explain the cause. Prove the fix.**

F2R is an authorised form-quality intelligence prototype. It runs controlled browser checks, records observed evidence and exports reports. The bundled sample workflow is available independently of the optional external scanner.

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
- Persistent local scan history with read-only history/detail endpoints and latest-run regression comparison
- Optional AI explanation endpoint using redacted finding evidence, exact evidence quotes and mandatory human-review labels
- DNS-aware URL policy preflight with tests
- Bounded HTTP GET with validated-IP socket pinning, exact-host allowlists, redirect revalidation, timeouts and response-size limits
- Scoped Playwright routing that restricts browser requests to bounded GET traffic, blocks out-of-scope hosts and WebSockets, strips credentials, blocks downloads and caps request/response budgets
- Optional authorised external page scanning with exact-host scope and read-only form inspection

**External scanning:** The dashboard includes an explicit-consent, read-only external scan workflow. It is disabled by default. It is enabled only when `F2R_EXTERNAL_SCAN_ENABLED=true` and the Linux runtime successfully permits `unshare --net -- true`. Chromium is launched inside a separate network namespace; the Node.js parent process performs bounded, DNS-pinned GET requests through the exact single-host allowlist. If isolation is unavailable, the external endpoint remains disabled. Forms are never directly submitted. Dynamic select-state exploration is optional, off by default, and limited to eight non-empty options.

The accessibility checks are an initial deterministic subset, not a complete WCAG conformance audit. Evidence currently consists of structured observations, bounded select-state traces, check results, findings and reproduction steps; screenshot capture and full interaction traces are not implemented. AI explanations are optional hypotheses requiring human review. Scan history and regression comparison use local filesystem storage.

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

Reports are written to `artifacts/f2r-report.json` and `artifacts/f2r-report.html`. Each completed sample run is also stored as an immutable JSON record under `artifacts/history/`.

Read-only history endpoints are available at `GET /api/history`, `GET /api/history/:scanId`, and `GET /api/history/compare`.

Optional AI explanations use the OpenAI Responses API. Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the server environment. The service sends only redacted finding summaries and observed snippets, requests structured output, and rejects unknown finding IDs or evidence quotes not present in the scan. AI output is explicitly labelled as a hypothesis and requires human review. The API key is never sent to the browser. If these environment variables are absent, the feature stays disabled.

## Current sample workflow

1. Open the bundled sample registration form in Chromium.
2. Record the initial title, fields and deterministic accessibility observations.
3. Select Student, verify that the conditional institution field appears, and audit accessibility again in the changed UI state.
4. Submit an invalid synthetic email and verify native browser rejection.
5. Complete a valid synthetic path and verify the confirmation message.
6. Convert collected observations into stable check results and render them in the dashboard.
7. Export the JSON or HTML evidence report.

The PASS/REVIEW/FAIL statuses describe only the bundled sample scenarios. A PASS is not a claim that an arbitrary website is accessible or defect-free.

## Roadmap

- [x] Local sample-form Playwright runner
- [x] Dashboard and report downloads
- [x] Conditional field and native validation checks
- [x] Initial deterministic accessibility checks (limited subset; not a full WCAG audit)
- [x] Re-audit accessibility after the sample's conditional field is revealed
- [x] Evidence-derived dashboard check states
- [x] DNS-aware URL policy preflight tests
- [x] Bounded DNS-pinned HTTP GET primitive and redirect/scope tests
- [x] Playwright context helper for scoped HTTP routing, non-GET blocking, credential stripping, WebSocket blocking and disabled service workers
- [x] Read-only external page scanner with exact-host scope and opt-in bounded select-state exploration
- [x] Dashboard workflow with explicit ownership/written-permission confirmation
- [x] Chromium network isolation through a separate Linux network namespace; fail closed when unavailable
- [ ] Production-host adversarial end-to-end testing and deployment hardening
- [ ] Screenshot evidence and reproducible interaction traces
- [x] Persistent scan history and check/finding regression comparison (local filesystem storage; no multi-user database)
- [x] Optional AI-assisted evidence summaries with quote validation and human-review boundaries (requires server API configuration)
- [ ] End-to-end tests for dashboard workflows and deployment

## Safety and privacy

- Test only forms for which the operator has explicit authorisation.
- Use synthetic data. Do not enter real personal, financial, authentication or other sensitive data into test forms.
- Reports may contain page text, field labels, validation messages and browser error details. Review and redact reports before sharing them.
- Do not bypass CAPTCHA, authentication, rate limits or access controls.
- Do not interpret deterministic checks as a legal or formal accessibility certification.
- Keep AI-generated explanations labelled as hypotheses; require human review before acting on recommendations.
- Keep test runs bounded and respect the target service.

The scoped browser helper and read-only scanner route ordinary HTTP GET requests through the pinned fetch layer, reject non-GET requests, block WebSockets and disable service workers, cap a scan at 100 requests and 10 MB of aggregate response bodies, block downloads, and redact query strings from blocked-request evidence. Playwright routing is defence in depth; the intended browser network boundary is provided by launching Chromium and its child processes inside a separate Linux network namespace with no network device. External scanning requires a runtime where the namespace probe succeeds. The Node parent retains network access for the pinned fetch layer, while Chromium is intended to have no direct network path.

**Important verification limitation:** automated unit tests and GitHub Actions passing do not prove that network isolation works on a particular hosting provider. Before enabling external scanning on a deployed host, verify the namespace capability and run adversarial tests on that actual host, including direct-IP attempts, DNS rebinding, redirects, IPv6 special ranges, metadata addresses, browser child processes, WebSockets and resource exhaustion. If isolation cannot be demonstrated, keep external scanning disabled.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.

## Deployment gate — not production-ready

The app can be bound to a container interface with `HOST=0.0.0.0`, but that setting is **not** permission to expose it publicly. The current server provides single-user HTTP Basic authentication for non-loopback binds and process-local request ceilings. These are restricted-demo safeguards, not production-grade per-user security.

Do not deploy this prototype as a public multi-user service until authentication/authorization, per-user data isolation, durable storage/backups, robust abuse controls, and deployment-specific adversarial tests are implemented and verified. Scan history and reports use local filesystem storage and may be lost on ephemeral hosting filesystems or restarts. A successful health check is not proof of production readiness. `GET /api/health` intentionally reports `publicDeploymentReady: false`.

For a restricted temporary demo only, configure `HOST=0.0.0.0`, `F2R_EXTERNAL_SCAN_ENABLED=false`, `F2R_AUTH_USERNAME`, and a strong unique `F2R_AUTH_PASSWORD` (at least 24 characters) in the hosting provider's secret environment settings. Keep access restricted and use synthetic data only. External scanning must remain disabled until the deployment host's Linux network-namespace isolation and egress controls have been tested directly.
