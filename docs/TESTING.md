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
