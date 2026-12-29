# Running the F2R MVP

## Requirements
- Node.js 20 or later
- npm

## Setup
```bash
npm install
npm run install:browsers
```

## Run
```bash
npm test
```

Use `npm run test:headed` to watch the browser.

The runner is intentionally restricted to the bundled local `sample-form.html`. It uses synthetic values and writes JSON and HTML reports into `artifacts/`, which are ignored by Git.

This is an initial smoke-test vertical slice, not a general-purpose remote website scanner. Do not point it at third-party forms without explicit authorisation and a separately reviewed scope-control implementation.


## External scan isolation and tests

External scans require Linux network namespaces and are disabled unless `F2R_EXTERNAL_SCAN_ENABLED=true` and `unshare --net -- true` succeeds. The dashboard asks for explicit ownership/written-permission confirmation and scopes each scan to the exact hostname in the submitted URL. Only GET requests are allowed; the browser is launched in a separate network namespace while the parent process performs the validated, pinned fetches.

Run the full suite with `npm test`. The CI workflow verifies unit tests and the bundled local browser scan. External-scan browser execution must additionally be tested on a Linux deployment host where network namespace creation is permitted; the standard CI runner may deny that capability. Before production deployment, verify direct-IP, DNS-rebinding, redirect, IPv6, metadata-network, WebSocket, browser-child-process and resource-exhaustion cases on the actual runtime.
