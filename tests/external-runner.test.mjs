import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { scanAuthorisedPage } from "../src/external-runner.mjs";

const html = `<!doctype html><html lang="en"><head><title>Authorised fixture</title></head><body>
  <h1>Contact</h1>
  <form id="contact"><label for="email">Email</label><input id="email" type="email" required>
  <button type="submit">Send</button></form>
</body></html>`;

test("requires explicit authorisation and exact host scope before creating a browser context", async () => {
  let created = false;
  const browser = { async newContext() { created = true; throw new Error("must not create"); } };
  await assert.rejects(scanAuthorisedPage({
    browser, url: "https://forms.example", allowedHosts: ["forms.example"]
  }), /Explicit confirmation/);
  await assert.rejects(scanAuthorisedPage({
    browser, url: "https://sub.forms.example", allowedHosts: ["forms.example"], authorised: true
  }), /exact authorised host allowlist/);
  assert.equal(created, false);
});

test("loads and inspects an authorised page through the scoped browser fetch layer", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const report = await scanAuthorisedPage({
      browser,
      url: "https://forms.example/contact?tracking=private",
      allowedHosts: ["forms.example"],
      authorised: true,
      fetchImpl: async (url, options) => {
        assert.equal(url, "https://forms.example/contact?tracking=private");
        assert.deepEqual(options.allowedHosts, ["forms.example"]);
        return {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
          body: Buffer.from(html)
        };
      },
      now: (() => { let n = 0; return () => (++n === 1 ? "start" : "finish"); })()
    });
    assert.equal(report.target, "https://forms.example/contact");
    assert.equal(report.httpStatus, 200);
    assert.equal(report.observations.title, "Authorised fixture");
    assert.equal(report.observations.forms.length, 1);
    assert.equal(report.observations.controls.length, 2);
    assert.equal(report.observations.accessibilityAudit.issueCount, 0);
    assert.equal(report.startedAt, "start");
    assert.equal(report.finishedAt, "finish");
  } finally {
    await browser.close();
  }
});

test("rejects credentials and unsupported protocols before starting a browser context", async () => {
  const browser = { async newContext() { throw new Error("must not create"); } };
  await assert.rejects(scanAuthorisedPage({
    browser, url: "https://user:pass@forms.example", allowedHosts: ["forms.example"], authorised: true
  }), /credentials/);
  await assert.rejects(scanAuthorisedPage({
    browser, url: "file:///etc/passwd", allowedHosts: ["forms.example"], authorised: true
  }), /Only HTTP and HTTPS/);
});

test("returns a partial report when the target navigation is blocked by policy", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const report = await scanAuthorisedPage({
      browser,
      url: "https://forms.example/contact",
      allowedHosts: ["forms.example"],
      authorised: true,
      fetchImpl: async () => { throw new Error("blocked private address"); }
    });
    assert.equal(report.navigationError, true);
    assert.ok(report.findings.some(item => item.id === "NAV-001"));
    assert.equal(report.summary.forms, 0);
  } finally {
    await browser.close();
  }
});


test("explores a conditional select state without submitting the form", async () => {
  const browser = await chromium.launch({ headless: true });
  const dynamicHtml = `<!doctype html><html lang="en"><head><title>Dynamic fixture</title></head><body>
    <h1>Application</h1>
    <label for="applicant">Applicant type</label>
    <select id="applicant"><option value="person">Person</option><option value="student">Student</option></select>
    <div id="school" hidden><input id="institution" required></div>
    <form><button type="submit">Submit</button></form>
    <script>
      document.querySelector("#applicant").addEventListener("change", event => {
        document.querySelector("#school").hidden = event.target.value !== "student";
      });
    </script>
  </body></html>`;
  try {
    const report = await scanAuthorisedPage({
      browser,
      url: "https://forms.example/application",
      allowedHosts: ["forms.example"],
      authorised: true,
      exploreDynamicStates: true,
      fetchImpl: async () => ({
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
        body: Buffer.from(dynamicHtml)
      })
    });
    assert.equal(report.summary.dynamicStatesTested, 1);
    assert.equal(report.summary.dynamicAccessibilityIssues, 1);
    assert.ok(report.observations.dynamicStateTrace[0].visibleControls.some(item => item.id === "institution"));
    const initialInstitution = report.observations.controls.find(item => item.id === "institution");
    assert.ok(initialInstitution);
    assert.equal(initialInstitution.visible, false);
    assert.equal(report.observations.accessibilityAudit.issueCount, 0);
    assert.ok(report.observations.dynamicStateTrace[0].accessibilityIssueIds.includes("A11Y-NAME-001"));
    assert.ok(report.findings.some(item => item.id === "A11Y-NAME-001" && item.observed.includes("option index 1")));
  } finally {
    await browser.close();
  }
});

test("keeps dynamic UI interactions disabled unless explicitly opted in", async () => {
  const browser = await chromium.launch({ headless: true });
  const html = `<!doctype html><html lang="en"><body>
    <label for="kind">Type</label><select id="kind"><option value="a">A</option><option value="b">B</option></select>
    <div hidden><label for="extra">Extra</label><input id="extra"></div>
  </body></html>`;
  try {
    const report = await scanAuthorisedPage({
      browser,
      url: "https://forms.example/",
      allowedHosts: ["forms.example"],
      authorised: true,
      fetchImpl: async () => ({
        status: 200,
        headers: { "content-type": "text/html" },
        body: Buffer.from(html)
      })
    });
    assert.equal(report.mode, "read-only-get-only");
    assert.equal(report.summary.dynamicStatesTested, 0);
  } finally {
    await browser.close();
  }
});


test("rejects invalid exploration settings before creating a browser context", async () => {
  let created = false;
  const browser = { async newContext() { created = true; throw new Error("must not create"); } };
  await assert.rejects(scanAuthorisedPage({
    browser,
    url: "https://forms.example",
    allowedHosts: ["forms.example"],
    authorised: true,
    exploreDynamicStates: "yes"
  }), /exploreDynamicStates must be a boolean/);
  assert.equal(created, false);
});
