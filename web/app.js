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
  } catch (error) {
    progress.textContent = "Could not complete scan: " + error.message;
    document.querySelector("#test-status").textContent = "Error";
  } finally {
    runButton.disabled = false;
  }
});
