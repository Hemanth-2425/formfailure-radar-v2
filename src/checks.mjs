/**
 * Convert observed runner evidence into stable, data-driven dashboard checks.
 * These statuses describe only the bundled local sample scenarios.
 */
export function buildChecks(observations, findings = []) {
  const checks = [
    {
      id: "FORM-DYNAMIC-001",
      name: "Conditional field discovery",
      passed: observations.conditionalFieldDiscovered === true,
      detail: observations.conditionalFieldDiscovered
        ? "The expected conditional field appeared after selecting Student."
        : "The expected conditional field did not appear."
    },
    {
      id: "FORM-VALIDATION-001",
      name: "Invalid email validation",
      passed: observations.invalidEmailValidation?.valid === false &&
        observations.invalidEmailValidation?.typeMismatch === true,
      detail: observations.invalidEmailValidation?.typeMismatch
        ? "The browser rejected the synthetic invalid email."
        : "The browser did not report the expected email type mismatch."
    },
    {
      id: "FORM-SUBMIT-001",
      name: "Valid synthetic submission",
      passed: observations.validSubmissionSucceeded === true,
      detail: observations.validSubmissionMessage || "No submission confirmation was observed."
    }
  ].map(check => ({ ...check, status: check.passed ? "PASS" : "FAIL" }));

  const browserFindings = findings.filter(item =>
    ["JS-001", "CONSOLE-001", "NET-001"].includes(item.id)
  );
  checks.push({
    id: "BROWSER-OBS-001",
    name: "Browser runtime and network",
    status: browserFindings.length ? "REVIEW" : "PASS",
    passed: browserFindings.length === 0,
    detail: browserFindings.length
      ? `${browserFindings.length} browser/runtime/network observation(s) need review.`
      : "No page errors, console errors or failed requests were observed."
  });

  const accessibilityIssues = observations.accessibilityAudit?.issues ?? [];
  checks.push({
    id: "A11Y-OBS-001",
    name: "Initial accessibility checks",
    status: accessibilityIssues.length ? "REVIEW" : "PASS",
    passed: accessibilityIssues.length === 0,
    detail: accessibilityIssues.length
      ? `${accessibilityIssues.length} deterministic accessibility issue(s) were observed.`
      : "No issues were reported by the currently implemented deterministic checks."
  });

  return checks;
}
