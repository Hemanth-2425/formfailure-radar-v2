import test from "node:test";
import assert from "node:assert/strict";
import { buildChecks } from "../src/checks.mjs";

const cleanObservations = {
  conditionalFieldDiscovered: true,
  invalidEmailValidation: { valid: false, typeMismatch: true },
  validSubmissionSucceeded: true,
  validSubmissionMessage: "Registration received",
  accessibilityAudit: { issues: [] },
  postInteractionAccessibilityAudit: { issues: [] }
};

test("builds passing dashboard checks from successful sample evidence", () => {
  const checks = buildChecks(cleanObservations, []);
  assert.equal(checks.length, 6);
  assert.ok(checks.every(check => check.status === "PASS"));
  assert.ok(checks.every(check => check.passed === true));
});

test("marks browser and accessibility observations for human review", () => {
  const observations = {
    ...cleanObservations,
    accessibilityAudit: { issues: [{ id: "A11Y-NAME-001" }] },
    postInteractionAccessibilityAudit: { issues: [{ id: "A11Y-REF-001" }] }
  };
  const checks = buildChecks(observations, [
    { id: "CONSOLE-001", title: "Console error" }
  ]);
  assert.equal(checks.find(check => check.id === "BROWSER-OBS-001").status, "REVIEW");
  assert.equal(checks.find(check => check.id === "A11Y-INITIAL-001").status, "REVIEW");
  assert.equal(checks.find(check => check.id === "A11Y-DYNAMIC-001").status, "REVIEW");
});

test("does not report an accessibility pass when a dynamic state was not audited", () => {
  const observations = { ...cleanObservations };
  delete observations.postInteractionAccessibilityAudit;
  const checks = buildChecks(observations, []);
  assert.equal(checks.find(check => check.id === "A11Y-DYNAMIC-001").status, "REVIEW");
});

test("fails expected sample scenarios when observed evidence contradicts them", () => {
  const checks = buildChecks({
    ...cleanObservations,
    conditionalFieldDiscovered: false,
    invalidEmailValidation: { valid: true, typeMismatch: false },
    validSubmissionSucceeded: false
  }, []);
  assert.equal(checks.find(check => check.id === "FORM-DYNAMIC-001").status, "FAIL");
  assert.equal(checks.find(check => check.id === "FORM-VALIDATION-001").status, "FAIL");
  assert.equal(checks.find(check => check.id === "FORM-SUBMIT-001").status, "FAIL");
});
