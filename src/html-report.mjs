const HTML_ESCAPES = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
});

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => HTML_ESCAPES[character]);
}

export function renderHtmlReport(evidence) {
  const rows = evidence.findings.map(item =>
    `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.severity)}</td><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.observed)}</td></tr>`
  ).join("");
  const summary = escapeHtml(JSON.stringify(evidence.summary, null, 2));
  const checks = escapeHtml(JSON.stringify(evidence.checks ?? [], null, 2));
  const observations = escapeHtml(JSON.stringify(evidence.observations, null, 2));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>F2R Test Report</title>
  <style>body{font:15px system-ui;max-width:1000px;margin:40px auto;padding:0 20px;color:#17243b}table{border-collapse:collapse;width:100%}td,th{padding:10px;border:1px solid #d8e0eb;text-align:left}th{background:#edf3fb}.ok{color:#16835d}</style>
  <h1>F2R — Form Quality Report</h1><p>Target: local bundled sample form</p>
  <p>Run: ${escapeHtml(evidence.startedAt)}</p><h2>Summary</h2><pre>${summary}</pre>
  <h2>Deterministic check results</h2><pre>${checks}</pre>\n  <h2>Findings</h2><table><thead><tr><th>ID</th><th>Severity</th><th>Finding</th><th>Evidence</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="ok">No defects observed in this run.</td></tr>'}</tbody></table>
  <h2>Observed checks</h2><pre>${observations}</pre></html>`;
}
