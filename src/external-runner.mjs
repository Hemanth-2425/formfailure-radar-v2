import { auditFormAccessibility } from "./a11y-audit.mjs";
import { createScopedBrowserContext } from "./browser-scope.mjs";

function safeTargetLabel(input) {
  const url = new URL(input);
  if (url.protocol === "about:") return "about:blank";
  return url.origin + url.pathname;
}

async function visibleControlSnapshot(page) {
  return page.locator("input, select, textarea, button").evaluateAll(nodes =>
    nodes.filter(node => node.getClientRects().length > 0).map((node, index) => ({
      id: node.id || null,
      tag: node.tagName.toLowerCase(),
      index
    }))
  );
}

async function exploreSelectStates(page, maxStates = 8) {
  const trace = [];
  const count = await page.locator("select").count();
  let remaining = maxStates;
  for (let index = 0; index < count && remaining > 0; index += 1) {
    const select = page.locator("select").nth(index);
    if (!await select.isVisible().catch(() => false)) continue;
    const details = await select.evaluate(element => ({
      id: element.id || null,
      name: element.getAttribute("name"),
      multiple: element.multiple,
      initialValue: element.value,
      options: [...element.options].map((option, optionIndex) => ({
        index: optionIndex,
        value: option.value,
        disabled: option.disabled
      }))
    }));
    if (details.multiple) continue;

    for (const option of details.options) {
      if (remaining <= 0) break;
      if (option.disabled || !option.value || option.value === details.initialValue) continue;
      remaining -= 1;
      try {
        await select.selectOption(option.value, { timeout: 3000 });
        await page.waitForTimeout(150);
        const [visibleControls, audit] = await Promise.all([
          visibleControlSnapshot(page),
          auditFormAccessibility(page)
        ]);
        trace.push({
          controlId: details.id,
          controlName: details.name,
          selectedOptionIndex: option.index,
          visibleControls,
          accessibilityIssueIds: audit.issues.map(issue => issue.id),
          accessibilityIssues: audit.issues.map(issue => ({
            id: issue.id,
            severity: issue.severity,
            title: issue.title,
            element: issue.element,
            evidence: issue.evidence
          }))
        });
      } catch {
        trace.push({
          controlId: details.id,
          controlName: details.name,
          selectedOptionIndex: option.index,
          interactionStatus: "blocked-or-failed"
        });
      } finally {
        if (details.initialValue !== null) {
          await select.selectOption(details.initialValue, { timeout: 2000 }).catch(() => {});
          await page.waitForTimeout(50).catch(() => {});
        }
      }
    }
  }
  return trace;
}

/**
 * Run a read-only, explicitly authorised browser inspection. This performs
 * GET navigation/resource requests only; all POST/PUT/PATCH/DELETE requests
 * are blocked by the scoped browser route layer.
 */
export async function scanAuthorisedPage({
  browser,
  url,
  allowedHosts,
  authorised = false,
  exploreDynamicStates = false,
  timeoutMs = 15000,
  maxBytes = 1_000_000,
  fetchImpl,
  now = () => new Date().toISOString()
} = {}) {
  if (authorised !== true) {
    throw new Error("Explicit confirmation of ownership or written permission is required.");
  }
  if (typeof exploreDynamicStates !== "boolean") {
    throw new Error("exploreDynamicStates must be a boolean.");
  }
  if (!browser) throw new Error("A Playwright browser instance is required.");
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) {
    throw new Error("An explicit authorised host allowlist is required.");
  }
  const target = new URL(String(url));
  if (!["http:", "https:"].includes(target.protocol)) throw new Error("Only HTTP and HTTPS targets are allowed.");
  if (target.username || target.password) throw new Error("URLs containing credentials are not allowed.");
  const hostname = target.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  const scope = new Set(allowedHosts.map(host => String(host).toLowerCase().replace(/\.$/, "")));
  if (!scope.has(hostname)) throw new Error("The target hostname must be included in the exact authorised host allowlist.");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) {
    throw new Error("timeoutMs must be between 1000 and 30000.");
  }

  const findings = [];
  const blockedRequests = [];
  const report = {
    target: safeTargetLabel(target.href),
    authorisedScope: [...scope],
    mode: exploreDynamicStates ? "authorised-ui-state-exploration-no-direct-submit" : "read-only-get-only",
    startedAt: now(),
    observations: {},
    findings,
    blockedRequests
  };

  const context = await createScopedBrowserContext(browser, {
    allowedHosts: [...scope],
    fetchImpl,
    maxBytes,
    timeoutMs,
    onBlocked: event => blockedRequests.push(event)
  });

  try {
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(timeoutMs);
    page.setDefaultTimeout(Math.min(timeoutMs, 10000));
    page.on("pageerror", error => findings.push({
      id: "JS-001", severity: "high", title: "Uncaught page JavaScript error",
      observed: error.message
    }));
    page.on("console", message => {
      if (message.type() === "error") findings.push({
        id: "CONSOLE-001", severity: "medium", title: "Browser console error",
        observed: message.text()
      });
    });
    page.on("requestfailed", request => findings.push({
      id: "REQUEST-001", severity: "medium", title: "Browser request did not complete",
      observed: request.url().split("?")[0] + " — " + (request.failure()?.errorText ?? "blocked or failed")
    }));

    let response = null;
    try {
      response = await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    } catch {
      report.navigationError = true;
      findings.push({
        id: "NAV-001", severity: "high", title: "Target page could not be loaded safely",
        observed: "Navigation failed, timed out, or was blocked by the authorised network policy."
      });
    }
    // A blocked navigation can destroy Chromium's execution context even
    // when page.goto rejects. Reset to a local blank document before collecting
    // partial evidence so a network-policy failure remains a report, not a crash.
    if (report.navigationError) {
      await page.goto("about:blank", { waitUntil: "domcontentloaded", timeout: 3000 }).catch(() => {});
    }
    report.httpStatus = response?.status() ?? null;
    report.finalUrl = safeTargetLabel(page.url());
    report.observations.title = await page.title().catch(() => "Unavailable after blocked navigation");
    report.observations.forms = await page.locator("form").evaluateAll(forms =>
      forms.map(form => {
        let actionHost = null;
        try { actionHost = new URL(form.action, document.baseURI).hostname; } catch {}
        return {
          id: form.id || null,
          method: (form.method || "get").toUpperCase(),
          actionHost
        };
      })
    );
    report.observations.controls = await page.locator("input, select, textarea, button").evaluateAll(nodes =>
      nodes.map(node => ({
        tag: node.tagName.toLowerCase(),
        id: node.id || null,
        name: node.getAttribute("name"),
        type: node.getAttribute("type"),
        required: Boolean(node.required),
        disabled: Boolean(node.disabled),
        visible: Boolean(node.getClientRects().length),
        label: node.labels?.[0]?.innerText?.trim() ?? node.getAttribute("aria-label") ?? null
      }))
    );
    if (typeof exploreDynamicStates !== "boolean") {
      throw new Error("exploreDynamicStates must be a boolean.");
    }
    report.observations.dynamicStateTrace = exploreDynamicStates
      ? await exploreSelectStates(page, 8)
      : [];
    for (const state of report.observations.dynamicStateTrace) {
      for (const issue of state.accessibilityIssues ?? []) {
        findings.push({
          id: issue.id,
          severity: issue.severity,
          title: issue.title,
          observed: `After select option index ${state.selectedOptionIndex} on ${state.controlId || state.controlName || "select"}: ${issue.element}: ${issue.evidence}`
        });
      }
    }
    report.observations.accessibilityAudit = await auditFormAccessibility(page);
    for (const issue of report.observations.accessibilityAudit.issues) {
      findings.push({
        id: issue.id,
        severity: issue.severity,
        title: issue.title,
        observed: issue.element + ": " + issue.evidence
      });
    }
    report.finishedAt = now();
    const dynamicAccessibilityIssues = report.observations.dynamicStateTrace
      .reduce((total, state) => total + (state.accessibilityIssues?.length ?? 0), 0);
    report.summary = {
      forms: report.observations.forms.length,
      controls: report.observations.controls.length,
      dynamicStatesTested: report.observations.dynamicStateTrace.length,
      accessibilityIssues: report.observations.accessibilityAudit.issueCount + dynamicAccessibilityIssues,
      dynamicAccessibilityIssues,
      findings: findings.length,
      blockedRequests: blockedRequests.length
    };
    return report;
  } finally {
    await context.close();
  }
}
