const runButton = document.querySelector("#run-scan");
const progress = document.querySelector("#progress");
const empty = document.querySelector("#empty");
const report = document.querySelector("#report");
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));

function render(data) {
  empty.hidden = true;
  report.hidden = false;
  document.querySelector("#last-scan").textContent = new Date(data.startedAt).toLocaleTimeString();
  document.querySelector("#finding-count").textContent = data.summary.findings;
  document.querySelector("#test-status").textContent = data.summary.failedChecks
    ? "Failed" : data.summary.reviewChecks ? "Review" : "Passed";

  const checks = Array.isArray(data.checks) ? data.checks : [];
  document.querySelector("#summary").innerHTML = [
    ["Checks", checks.length],
    ["Passed", data.summary.passedChecks ?? 0],
    ["Review", data.summary.reviewChecks ?? 0],
    ["Failed", data.summary.failedChecks ?? 0],
    ["Findings", data.summary.findings]
  ].map(([label, value]) => `<div class="metric">${esc(label)}<b>${esc(value)}</b></div>`).join("");

  const rows = checks.map(check => [
    check.name,
    check.status,
    check.detail
  ]);
  for (const finding of data.findings ?? []) {
    rows.push([
      `${finding.id}: ${finding.title}`,
      "REVIEW",
      finding.observed
    ]);
  }
  document.querySelector("#finding-rows").innerHTML = rows.map(([name, result, detail]) =>
    `<tr><td>${esc(name)}</td><td class="${result === "PASS" ? "result-ok" : "result-warn"}">${esc(result)}</td><td>${esc(detail)}</td></tr>`
  ).join("");

  const explainButton = document.querySelector("#explain-findings");
  if (explainButton) explainButton.disabled = !(Array.isArray(data.findings) && data.findings.length > 0);
  const explanationStatus = document.querySelector("#explanation-status");
  const explanationList = document.querySelector("#explanations");
  if (explanationStatus) explanationStatus.textContent = "";
  if (explanationList) explanationList.innerHTML = "";

  document.querySelector("#evidence").textContent = JSON.stringify({
    checks: data.checks ?? [],
    observations: data.observations ?? {},
    findings: data.findings ?? []
  }, null, 2);

  for (const [id, kind] of [["json-link", "json"], ["html-link", "html"]]) {
    const link = document.querySelector("#" + id);
    link.href = "/api/report/" + kind;
    link.classList.remove("disabled");
  }
}

async function loadHistory() {
  const status = document.querySelector("#history-status");
  const emptyHistory = document.querySelector("#history-empty");
  const rows = document.querySelector("#history-rows");
  const comparison = document.querySelector("#history-comparison");
  if (!status || !rows || !comparison) return;
  status.textContent = "Loading saved scans…";
  try {
    const [historyResponse, compareResponse] = await Promise.all([
      fetch("/api/history"),
      fetch("/api/history/compare")
    ]);
    if (!historyResponse.ok || !compareResponse.ok) throw new Error("History could not be loaded.");
    const history = await historyResponse.json();
    const delta = await compareResponse.json();
    rows.innerHTML = history.map(item => {
      const when = item.savedAt ? new Date(item.savedAt).toLocaleString() : "—";
      const findings = item.summary?.findings ?? "—";
      return `<tr><td>${esc(when)}</td><td>${esc(item.target || "—")}</td><td>${esc(findings)}</td><td><a class="secondary" href="/api/history/${encodeURIComponent(item.scanId)}" target="_blank" rel="noopener">JSON</a></td></tr>`;
    }).join("");
    emptyHistory.hidden = history.length !== 0;
    comparison.textContent = delta
      ? JSON.stringify(delta, null, 2)
      : "Run at least two scans to compare changes.";
    status.textContent = history.length
      ? `${history.length} saved scan(s) · newest first`
      : "No saved scans yet.";
  } catch (error) {
    status.textContent = error.message;
  }
}

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  progress.textContent = "Launching Chromium and running controlled sample scenarios…";
  document.querySelector("#test-status").textContent = "Running";
  try {
    const response = await fetch("/api/scan", { method: "POST" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Scan failed");
    render(body);
    progress.textContent = "Scan completed. Review the evidence and download the report.";
    await loadHistory();
  } catch (error) {
    progress.textContent = "Could not complete scan: " + error.message;
    document.querySelector("#test-status").textContent = "Error";
  } finally {
    runButton.disabled = false;
  }
});


const refreshHistory = document.querySelector("#refresh-history");
refreshHistory?.addEventListener("click", async () => {
  refreshHistory.disabled = true;
  try { await loadHistory(); }
  finally { refreshHistory.disabled = false; }
});

loadHistory();


const explainButton = document.querySelector("#explain-findings");
explainButton?.addEventListener("click", async () => {
  const status = document.querySelector("#explanation-status");
  const list = document.querySelector("#explanations");
  explainButton.disabled = true;
  status.textContent = "Preparing redacted evidence for AI review…";
  list.innerHTML = "";
  try {
    const response = await fetch("/api/explain", { method: "POST" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Explanation request failed.");
    if (result.status === "not-configured") {
      status.textContent = "AI is not configured. Set OPENAI_API_KEY and OPENAI_MODEL on the server to enable it.";
      return;
    }
    if (result.status === "no-findings") {
      status.textContent = "No findings need explanation.";
      return;
    }
    status.textContent = "AI hypotheses generated. Human review is required before accepting any diagnosis or action.";
    list.innerHTML = (result.explanations ?? []).map(item => `
      <article class="explanation-card">
        <div class="explanation-meta">${esc(item.findingId)} · ${esc(item.confidence)} confidence · HUMAN REVIEW</div>
        <h4>${esc(item.likelyCause)}</h4>
        <p><b>Why it matters:</b> ${esc(item.whyItMatters)}</p>
        <p><b>Suggested next step:</b> ${esc(item.nextStep)}</p>
        <p class="help"><b>Evidence quoted:</b> ${(item.evidenceQuotes ?? []).map(quote => `“${esc(quote)}”`).join(" · ")}</p>
        <p class="help">${esc(item.classification)}. Not a verified fact.</p>
      </article>
    `).join("");
  } catch (error) {
    status.textContent = "Could not generate explanations: " + error.message;
  } finally {
    explainButton.disabled = false;
  }
});
