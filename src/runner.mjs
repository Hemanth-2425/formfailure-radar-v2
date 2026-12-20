import { chromium } from "playwright";
import { auditFormAccessibility } from "./a11y-audit.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const target = new URL("../sample-form.html", import.meta.url).href;
const headed = process.argv.includes("--headed");
const outDir = resolve(root, "artifacts");
const findings = [];
const evidence = {
  target: "local sample form",
  authorisedScope: "Bundled local sample-form.html only",
  startedAt: new Date().toISOString(),
  observations: {},
  findings
};

function addFinding({ id, severity, title, observed, steps }) {
  findings.push({ id, severity, title, observed, steps, status: "observed" });
}

const browser = await chromium.launch({ headless: !headed });
try {
  const page = await browser.newPage();
  page.on("pageerror", error => addFinding({
    id: "JS-001", severity: "high", title: "Uncaught page JavaScript error",
    observed: error.message, steps: ["Open the sample form"]
  }));
  page.on("console", message => {
    if (message.type() === "error") addFinding({
      id: "CONSOLE-001", severity: "medium", title: "Browser console error",
      observed: message.text(), steps: ["Open the sample form"]
    });
  });
  page.on("requestfailed", request => addFinding({
    id: "NET-001", severity: "medium", title: "Network request failed",
    observed: request.url() + " — " + (request.failure()?.errorText ?? "unknown"),
    steps: ["Open the sample form"]
  }));

  await page.goto(target, { waitUntil: "domcontentloaded" });
  evidence.observations.title = await page.title();
  const accessibilityAudit = await auditFormAccessibility(page);
  evidence.observations.accessibilityAudit = accessibilityAudit;
  for (const issue of accessibilityAudit.issues) {
    addFinding({ id: issue.id, severity: issue.severity, title: issue.title,
      observed: issue.element + ": " + issue.evidence, steps: ["Open the sample form", "Inspect the reported element"] });
  }
  evidence.observations.initialFields = await page.locator("input, select, textarea, button").evaluateAll(nodes =>
    nodes.map(node => ({
      tag: node.tagName.toLowerCase(),
      name: node.getAttribute("name"),
      id: node.id || null,
      type: node.getAttribute("type"),
      required: Boolean(node.required),
      label: node.labels?.[0]?.innerText?.trim() ?? null
    }))
  );

  // Exercise a conditional path using synthetic data only.
  await page.locator("#applicant").selectOption("student");
  const conditionalVisible = await page.locator("#institution").isVisible();
  evidence.observations.conditionalFieldDiscovered = conditionalVisible;
  if (conditionalVisible) {
    evidence.observations.conditionalField = {
      id: "institution",
      label: await page.locator('label[for="institution"]').innerText(),
      required: await page.locator("#institution").evaluate(el => el.required)
    };
  } else {
    addFinding({
      id: "DYNAMIC-001", severity: "medium",
      title: "Expected conditional field did not appear",
      observed: "Selecting Student did not reveal the institution field.",
      steps: ["Open sample form", "Select Student in Applicant type"]
    });
  }

  // Verify deterministic native required-field validation.
  await page.locator("#name").fill("F2R Synthetic Tester");
  await page.locator("#email").fill("not-an-email");
  await page.locator("#registration button[type=submit]").click();
  const emailValidity = await page.locator("#email").evaluate(el => ({
    valid: el.validity.valid,
    typeMismatch: el.validity.typeMismatch,
    validationMessage: el.validationMessage
  }));
  evidence.observations.invalidEmailValidation = emailValidity;
  if (emailValidity.valid || !emailValidity.typeMismatch) {
    addFinding({
      id: "VALIDATION-001", severity: "high",
      title: "Invalid email was not rejected",
      observed: JSON.stringify(emailValidity),
      steps: ["Enter synthetic invalid email", "Submit the form"]
    });
  }

  // Complete a valid synthetic path.
  await page.locator("#email").fill("tester@example.invalid");
  await page.locator("#institution").fill("Example Institute");
  await page.locator("#registration button[type=submit]").click();
  const successText = await page.locator("#status").innerText();
  evidence.observations.validSubmissionMessage = successText;
  evidence.observations.validSubmissionSucceeded = successText === "Registration received";
  if (!evidence.observations.validSubmissionSucceeded) {
    addFinding({
      id: "SUBMIT-001", severity: "high",
      title: "Valid synthetic submission did not complete",
      observed: successText || "No confirmation message appeared.",
      steps: ["Complete all required fields with synthetic valid data", "Submit the form"]
    });
  }

  evidence.finishedAt = new Date().toISOString();
  evidence.summary = {
    findings: findings.length,
    critical: findings.filter(item => item.severity === "critical").length,
    high: findings.filter(item => item.severity === "high").length,
    medium: findings.filter(item => item.severity === "medium").length,
    low: findings.filter(item => item.severity === "low").length
  };

  await mkdir(outDir, { recursive: true });
  await writeFile(resolve(outDir, "f2r-report.json"), JSON.stringify(evidence, null, 2));
  const rows = findings.map(item =>
    `<tr><td>${item.id}</td><td>${item.severity}</td><td>${item.title}</td><td>${item.observed}</td></tr>`
  ).join("");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>F2R Test Report</title>
  <style>body{font:15px system-ui;max-width:1000px;margin:40px auto;padding:0 20px;color:#17243b}table{border-collapse:collapse;width:100%}td,th{padding:10px;border:1px solid #d8e0eb;text-align:left}th{background:#edf3fb}.ok{color:#16835d}</style>
  <h1>F2R — Form Quality Report</h1><p>Target: local bundled sample form</p>
  <p>Run: ${evidence.startedAt}</p><h2>Summary</h2><pre>${JSON.stringify(evidence.summary, null, 2)}</pre>
  <h2>Findings</h2><table><thead><tr><th>ID</th><th>Severity</th><th>Finding</th><th>Evidence</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="ok">No defects observed in this run.</td></tr>'}</tbody></table>
  <h2>Observed checks</h2><pre>${JSON.stringify(evidence.observations, null, 2)}</pre></html>`;
  await writeFile(resolve(outDir, "f2r-report.html"), html);
  console.log(JSON.stringify(evidence.summary, null, 2));
  console.log("Reports written to artifacts/f2r-report.json and artifacts/f2r-report.html");
} finally {
  await browser.close();
}
