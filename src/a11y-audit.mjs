/**
 * Deterministic accessibility checks for form controls and document structure.
 * This module inspects the supplied Playwright page and never submits data.
 */
export async function auditFormAccessibility(page) {
  return page.evaluate(() => {
    const issues = [];
    const controls = [...document.querySelectorAll("input, select, textarea, button")];
    const visible = element => {
      const style = getComputedStyle(element);
      return !element.hidden && style.display !== "none" && style.visibility !== "hidden" &&
        element.getClientRects().length > 0;
    };
    const accessibleName = element => {
      const ariaLabel = element.getAttribute("aria-label")?.trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = element.getAttribute("aria-labelledby");
      if (labelledBy) return labelledBy.split(/\\s+/)
        .map(id => document.getElementById(id)?.textContent?.trim() ?? "").join(" ").trim();
      if (element.labels?.length) return [...element.labels].map(label => label.textContent.trim()).join(" ").trim();
      if (element.tagName === "BUTTON") return element.textContent.trim();
      return element.getAttribute("title")?.trim() ?? "";
    };
    if (!document.documentElement.lang?.trim()) issues.push({
      id: "A11Y-LANG-001", severity: "medium", title: "Document language is missing",
      element: "html", evidence: "The root html element has no lang attribute."
    });
    const ids = [...document.querySelectorAll("[id]")].map(node => node.id);
    for (const id of [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]) {
      issues.push({ id: "A11Y-ID-001", severity: "high", title: "Duplicate element ID",
        element: "#" + id, evidence: "More than one element uses this ID." });
    }
    for (const control of controls) {
      if (!visible(control)) continue;
      const name = accessibleName(control);
      const selector = control.id ? "#" + control.id : control.tagName.toLowerCase();
      if (!name) issues.push({ id: "A11Y-NAME-001", severity: "high",
        title: "Form control has no accessible name", element: selector,
        evidence: "No associated label, aria-label, aria-labelledby, button text, or title was found." });
      for (const [attribute, issueId, title, severity] of [
        ["aria-describedby", "A11Y-REF-001", "Broken description reference", "medium"],
        ["aria-labelledby", "A11Y-REF-002", "Broken accessible-name reference", "high"]
      ]) {
        const value = control.getAttribute(attribute);
        if (!value) continue;
        for (const ref of value.trim().split(/\\s+/).filter(Boolean)) {
          if (!document.getElementById(ref)) issues.push({ id: issueId, severity, title,
            element: selector, evidence: attribute + ' references missing ID "' + ref + '".' });
        }
      }
    }
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible);
    let previous = 0;
    for (const heading of headings) {
      const level = Number(heading.tagName.slice(1));
      if (previous && level > previous + 1) issues.push({ id: "A11Y-HEAD-001", severity: "low",
        title: "Heading level skipped", element: heading.tagName.toLowerCase(),
        evidence: "Heading level jumps from h" + previous + " to h" + level + "." });
      previous = level;
    }
    const focusable = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')]
      .filter(element => visible(element) && !element.disabled && element.tabIndex >= 0);
    for (const element of [...document.querySelectorAll("[tabindex]")].filter(element =>
      visible(element) && Number(element.getAttribute("tabindex")) < 0 && !element.hasAttribute("aria-hidden"))) {
      issues.push({ id: "A11Y-FOCUS-001", severity: "low", title: "Visible element removed from tab order",
        element: element.id ? "#" + element.id : element.tagName.toLowerCase(),
        evidence: 'Visible element has tabindex="' + element.getAttribute("tabindex") + '".' });
    }
    return { checkedAt: new Date().toISOString(), controlsChecked: controls.filter(visible).length,
      focusableElements: focusable.length, issueCount: issues.length, issues };
  });
}
