const runButton = document.querySelector("#run-scan");
const progress = document.querySelector("#progress");
const empty = document.querySelector("#empty");
const report = document.querySelector("#report");
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
function render(data) {
  empty.hidden = true; report.hidden = false;
  document.querySelector("#last-scan").textContent = new Date(data.startedAt).toLocaleTimeString();
  document.querySelector("#finding-count").textContent = data.summary.findings;
  document.querySelector("#test-status").textContent = data.summary.findings ? "Review" : "Passed";
  document.querySelector("#summary").innerHTML = [
    ["Checks","4"],["Findings",data.summary.findings],["High",data.summary.high],["Medium",data.summary.medium]
  ].map(([label,value]) => `<div class="metric">${esc(label)}<b>${esc(value)}</b></div>`).join("");
  const checks = [
    ["Conditional field discovery",data.observations.conditionalFieldDiscovered ? "PASS" : "CHECK",data.observations.conditionalField?.label ?? "Conditional field was not found."],
    ["Invalid email validation",data.observations.invalidEmailValidation?.valid === false ? "PASS" : "CHECK",data.observations.invalidEmailValidation?.validationMessage ?? "No validation message captured."],
    ["Valid synthetic submission",data.observations.validSubmissionSucceeded ? "PASS" : "CHECK",data.observations.validSubmissionMessage ?? "No confirmation."],
    ["Browser findings",data.findings.length ? "REVIEW" : "PASS",data.findings.map(f=>f.title).join("; ") || "No browser errors observed."]
  ];
  document.querySelector("#finding-rows").innerHTML = checks.map(([name,result,detail])=>`<tr><td>${esc(name)}</td><td class="${result==="PASS"?"result-ok":"result-warn"}">${esc(result)}</td><td>${esc(detail)}</td></tr>`).join("");
  document.querySelector("#evidence").textContent = JSON.stringify(data.observations,null,2);
  for (const [id,kind] of [["json-link","json"],["html-link","html"]]) {
    const link=document.querySelector("#"+id); link.href="/api/report/"+kind; link.classList.remove("disabled");
  }
}
runButton.addEventListener("click", async () => {
  runButton.disabled=true; progress.textContent="Launching Chromium and running controlled sample scenarios…";
  document.querySelector("#test-status").textContent="Running";
  try {
    const response=await fetch("/api/scan",{method:"POST"});
    const body=await response.json();
    if(!response.ok) throw new Error(body.error || "Scan failed");
    render(body); progress.textContent="Scan completed. Review the evidence and download the report.";
  } catch(error) {
    progress.textContent="Could not complete scan: "+error.message;
    document.querySelector("#test-status").textContent="Error";
  } finally { runButton.disabled=false; }
});
