import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { auditFormAccessibility } from "../src/a11y-audit.mjs";

test("detects missing language, duplicate IDs, broken references and focus issues", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><body>
      <h1>Fixture</h1><h3>Skipped heading</h3>
      <label for="first">First</label><input id="first" aria-describedby="missing">
      <input id="dup"><input id="dup" aria-labelledby="no-such-label">
      <button tabindex="-1">Not tabbable</button>
    </body></html>`);
    const result = await auditFormAccessibility(page);
    const ids = result.issues.map(issue => issue.id);
    for (const id of ["A11Y-LANG-001","A11Y-ID-001","A11Y-REF-001","A11Y-REF-002","A11Y-HEAD-001","A11Y-FOCUS-001","A11Y-NAME-001"]) {
      assert.ok(ids.includes(id), "expected " + id);
    }
  } finally { await browser.close(); }
});

test("accepts a correctly labelled form", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html lang="en"><body>
      <h1>Registration</h1><label for="email">Email</label>
      <input id="email" type="email" required aria-describedby="help">
      <p id="help">Use a test email.</p><button type="submit">Submit</button>
    </body></html>`);
    const result = await auditFormAccessibility(page);
    assert.equal(result.issues.length, 0);
    assert.equal(result.controlsChecked, 2);
  } finally { await browser.close(); }
});

test("re-audits controls revealed by conditional interaction", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html lang="en"><body>
      <label for="kind">Type</label><select id="kind"><option value="person">Person</option><option value="org">Organisation</option></select>
      <div id="conditional" hidden><label for="company">Company</label><input id="company"></div>
      <script>document.querySelector("#kind").addEventListener("change", e => { document.querySelector("#conditional").hidden = e.target.value !== "org"; });</script>
    </body></html>`);
    const before = await auditFormAccessibility(page);
    await page.locator("#kind").selectOption("org");
    const after = await auditFormAccessibility(page);
    assert.equal(before.controlsChecked, 1);
    assert.equal(after.controlsChecked, 2);
    assert.equal(after.issues.length, 0);
  } finally { await browser.close(); }
});
