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
- Persistent local scan history with read-only history/detail endpoints and latest-run regression comparison
- Optional AI explanation endpoint using redacted finding evidence, exact evidence quotes and mandatory human-review labels
- A DNS-aware URL policy preflight with tests
- A bounded HTTP GET primitive that pins each request to a validated address, requires an exact host allowlist, revalidates redirects and caps redirect count, timeout and response bytes

**External scanning:** The dashboard now includes an explicit-consent, read-only external scan workflow. It is disabled by default and is enabled only when `F2R_EXTERNAL_SCAN_ENABLED=true` and the Linux runtime successfully permits `unshare --net -- true`. Chromium runs inside a separate network namespace with no network device; the Node.js parent process performs bounded, DNS-pinned GET requests through the exact single-host allowlist. If isolation is unavailable, the external endpoint remains disabled. Forms are never directly submitted. The standard sample runner remains available independently.

The accessibility checks are an initial deterministic subset, not a complete WCAG conformance audit. Evidence currently consists of structured observations, bounded select-state traces, check results, findings and reproduction steps; screenshot capture and full interaction traces are not implemented. AI explanations are optional hypotheses requiring human review. Scan history and regression comparison are implemented using local filesystem storage.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
npm run install:browsers
npm start
```

Open `http://127.0.0.1:4173` and choose **Run sample scan**. The server binds to loopback by default. For a container deployment, set `HOST=0.0.0.0` only behind an authenticated reverse proxy and appropriate request/rate limits; do not expose the prototype dashboard or AI endpoint directly to the public internet.

To run the browser checks and unit tests directly:

```bash
npm test
npm run test:headed
```

Reports are written to `artifacts/f2r-report.json` and `artifacts/f2r-report.html`. Each completed sample run is also stored as an immutable JSON record under `artifacts/history/`.

Read-only history endpoints are available at `GET /api/history`, `GET /api/history/:scanId`, and `GET /api/history/compare`. The dashboard shows recent runs and a comparison of the two newest saved scans.

Optional AI explanations use the OpenAI Responses API. Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the server environment. The service sends only redacted finding summaries and observed snippets, requests structured output, and rejects unknown finding IDs or evidence quotes not present in the scan. AI output is explicitly labelled as a hypothesis and requires human review. The API key is never sent to the browser. If these environment variables are absent, the feature stays disabled.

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
- [x] Bounded DNS-pinned HTTP GET primitive and redirect/scope tests
- [x] Playwright context helper for scoped HTTP routing, non-GET blocking, credential stripping, WebSocket blocking and disabled service workers
- [x] Read-only external page scanner with exact-host scope and opt-in bounded select-state exploration
- [x] Dashboard workflow with explicit ownership/written-permission confirmation
- [x] Chromium network isolation through a separate Linux network namespace; fail closed when unavailable
- [ ] Production-like adversarial end-to-end testing and deployment hardening
- [ ] Screenshot evidence and reproducible interaction traces
- [x] Persistent scan history and check/finding regression comparison (local filesystem storage; no multi-user database)
- [x] Optional AI-assisted evidence summaries with quote validation and human-review boundaries (requires server API configuration)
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

The scoped browser helper and read-only scanner route ordinary HTTP GET requests through the pinned fetch layer, reject non-GET requests, block WebSockets and disable service workers, cap a scan at 100 requests and 10 MB of aggregate response bodies, block downloads, and redact query strings from blocked-request evidence. Playwright routing is defence in depth; the actual browser network boundary is provided by launching Chromium and its child processes inside a separate Linux network namespace with no network device. External scanning requires a runtime where `unshare --net -- true` succeeds. The Node parent retains network access for the pinned fetch layer, while Chromium cannot make direct network connections. The dashboard should still be deployed behind authentication, with least privilege and host-level egress controls. The feature stays disabled when namespace isolation is unavailable.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.


## Authorised external scanning

The dashboard includes an optional external scan workflow. It is disabled by default. On a Linux host where network namespaces are permitted, set:

```bash
F2R_EXTERNAL_SCAN_ENABLED=true npm start
```

The server probes `unshare --net -- true` at runtime. If the probe fails, external scanning remains unavailable. The browser process is launched inside its own network namespace; the Node.js parent process handles the approved GET requests through DNS validation, socket pinning, exact-host checks, redirect revalidation and response limits. The UI requires an explicit ownership/written-permission confirmation and the target's exact hostname. It never directly submits forms. Dynamic select-state exploration is optional and limited to eight non-empty options.

Do not expose the dashboard directly to the public internet. Put it behind authentication and run it as an unprivileged service on a dedicated host/container. Namespace isolation is a runtime prerequisite, not proof that the overall deployment is hardened. Before production use, perform adversarial tests on the actual deployment environment, including direct-IP attempts, DNS rebinding, redirects, IPv6 special ranges, metadata addresses, browser child processes, WebSockets and resource exhaustion.

## Deployment gate (not production-ready)

The app can be bound to a container interface with `HOST=0.0.0.0`, but that setting is **not** permission to expose it publicly. The current server has no authentication or user isolation, exposes scan history and report endpoints, and writes records to the local filesystem. Do not deploy this prototype as a public service until authentication/authorization, rate limiting and abuse controls, per-user data isolation, durable storage/backups, and deployment-specific adversarial tests are implemented and verified.

A hosting provider's free web-service tier may sleep and may use ephemeral storage. In particular, do not treat a successful health check as proof of production readiness. `GET /api/health` reports `publicDeploymentReady: false` and lists the current blockers. External scanning must remain disabled on any public deployment until the deployment host's Linux network-namespace isolation and egress controls have been tested directly.

For a private, temporary demo only, keep the service access-restricted and use synthetic data. Re-run the full test suite and the external-scan security test matrix on the actual host before considering any broader exposure.

## Restricted demo deployment

When binding outside loopback (for example, on a managed host), the server refuses to start unless `F2R_AUTH_USERNAME` is set and `F2R_AUTH_PASSWORD` contains at least 24 characters. All routes except the health check require HTTP Basic authentication. The server also applies process-local request ceilings (180 requests/minute globally and 5 scan/AI actions/minute). These are single-instance demo safeguards, not production-grade per-user rate limiting or a substitute for a WAF.

For a restricted demo, configure `HOST=0.0.0.0`, `F2R_EXTERNAL_SCAN_ENABLED=false`, `F2R_AUTH_USERNAME`, and a strong unique `F2R_AUTH_PASSWORD` in the hosting provider's secret environment settings. Use synthetic data only. Local scan history and reports remain on ephemeral local storage unless a durable volume/database is configured. The health endpoint intentionally continues to report `publicDeploymentReady: false`; multi-user isolation, durable storage, backups and host-specific security verification remain outstanding.
