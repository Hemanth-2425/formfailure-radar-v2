import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, renderHtmlReport } from "../src/html-report.mjs";

test("escapes all HTML-significant characters", () => {
  assert.equal(escapeHtml(`<script a="b">&'x'</script>`),
    "&lt;script a=&quot;b&quot;&gt;&amp;&#39;x&#39;&lt;/script&gt;");
});

test("renders untrusted finding and observation content as text", () => {
  const payload = '<img src=x onerror="alert(1)">';
  const html = renderHtmlReport({
    startedAt: payload,
    summary: { findings: 1 },
    checks: [{ id: "A11Y-OBS-001", status: "REVIEW", detail: payload }],
    observations: { note: payload },
    findings: [{ id: "X", severity: "high", title: payload, observed: payload }]
  });
  assert.equal(html.includes(payload), false);
  assert.equal(html.includes("&lt;img"), true);
  assert.equal(html.includes("&quot;alert(1)&quot;"), true);
  assert.equal(html.includes("Deterministic check results"), true);
  assert.equal(html.includes("A11Y-OBS-001"), true);
});
