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

**Important integration limitation:** The repository now also includes an explicitly authorised, read-only external page scanner module. It can optionally explore up to eight non-empty options across single-select controls, records visible control changes and re-audits accessibility after each state. This interaction is off by default and requires explicit opt-in; forms are never directly submitted. It requires an explicit authorisation flag and exact hostname allowlist, creates a Playwright context with service workers disabled, routes HTTP GET requests through the DNS-pinned fetch layer, blocks non-GET and out-of-scope requests, strips browser credentials, and closes WebSockets. The module is covered by tests but is not yet wired into a user-facing dashboard workflow or deployed as an external scanning feature. It is not an OS-level network sandbox. The current production runner still scans only the bundled local sample form.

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
- [x] Read-only external page scanner module with explicit authorisation, exact host scope and opt-in bounded select-driven state exploration (not yet exposed in the dashboard)
- [ ] Wire the scanner into a user-facing workflow with consent UX, strict target scope and deployment-level network isolation
- [ ] Authorised external URL scanning with explicit ownership/permission confirmation and strict target scope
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

The scoped browser helper and read-only scanner route ordinary HTTP GET requests through the pinned fetch layer, reject non-GET requests, block WebSockets and disable service workers, cap a scan at 100 requests and 10 MB of aggregate response bodies, block downloads, and redact query strings from blocked-request evidence. This is useful defence in depth, but it is not a complete browser or OS network isolation boundary: browser features and implementation mistakes must not be assumed contained by Playwright routing alone. External scanning requires a Linux runtime where `unshare --net -- true` succeeds. The browser is launched inside that network namespace while the Node parent retains network access for the pinned fetch layer. This prevents browser-originated direct network access even if a page attempts to bypass Playwright routing. The dashboard should still be deployed behind authentication, with least privilege and host-level egress controls. The feature stays disabled when namespace isolation is unavailable.

## Evaluation approach

Measure detection precision and recall against a labelled test set, reproducibility across repeated runs, evidence completeness, supported journey completion and time required to diagnose a known defect. Publish measured results with sample sizes and test conditions; do not present targets as achieved results.


## Authorised external scanning

The dashboard includes an optional external scan workflow. It is disabled by default. On a Linux host where network namespaces are permitted, set:

```bash
F2R_EXTERNAL_SCAN_ENABLED=true npm start
```

The server probes `unshare --net -- true` at runtime. If the probe fails, external scanning remains unavailable. The browser process is launched inside its own network namespace; the Node.js parent process handles the approved GET requests through DNS validation, socket pinning, exact-host checks, redirect revalidation and response limits. The UI requires an explicit ownership/written-permission confirmation and the target's exact hostname. It never directly submits forms. Dynamic select-state exploration is optional and limited to eight non-empty options.

Do not expose the dashboard directly to the public internet. Put it behind authentication and run it as an unprivileged service on a dedicated host/container. Namespace isolation is a runtime prerequisite, not proof that the overall deployment is hardened. Before production use, perform adversarial tests on the actual deployment environment, including direct-IP attempts, DNS rebinding, redirects, IPv6 special ranges, metadata addresses, browser child processes, WebSockets and resource exhaustion.
