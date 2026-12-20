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

const milestones = [
 ["Foundation & CI","done","Repository scaffold and GitHub Actions smoke-test workflow."],
 ["Local scan engine","done","Playwright runs the bundled sample form and exercises core scenarios."],
 ["Dashboard & reports","done","Dashboard, scan controls, findings view and JSON/HTML exports."],
 ["Accessibility audit","working","Deterministic checks are integrated into the runner; dedicated fixtures and broader evidence tests remain."],
 ["Secure URL scanning","next","Authorised target scope, SSRF/private-network checks, redirect validation and bounded requests."],
 ["AI diagnosis & history","next","Evidence-grounded explanations, human review, persistent history and regression comparison."]
];
function renderProgress(data) {
 const pct=data.percent;
 document.querySelector("#overall-progress").textContent=data.stage;
 document.querySelector("#progress-percent").textContent=pct+"%";
 document.querySelector("#progress-fill").style.width=pct+"%";
 document.querySelector("#milestones").innerHTML=milestones.map(([name,state,desc],i)=>`<div class="milestone"><span class="milestone-mark ${state}">${state==="done"?"✓":i+1}</span><div><strong>${esc(name)}</strong><p>${esc(desc)}</p></div><span class="milestone-state">${state==="done"?"DONE":state==="next"?"PLANNED":"IN PROGRESS"}</span></div>`).join("");
 const ci=data.latestRun;
 document.querySelector("#ci-status").textContent=ci ? (ci.conclusion==="success"?"All checks passed":ci.conclusion==="failure"?"Checks failed":ci.status==="in_progress"?"Tests running":ci.status==="queued"?"Tests queued":ci.status) : "No run found";
 document.querySelector("#ci-detail").textContent=ci ? `Run #${ci.run_number} · ${ci.name} · ${new Date(ci.updated_at).toLocaleString()}` : "Waiting for the first workflow run.";
 document.querySelector("#ci-link").href=ci?.html_url || "https://github.com/Hemanth-2425/formfailure-radar-v2/actions";
 document.querySelector("#refresh-label").textContent="Updated "+new Date(data.updatedAt).toLocaleTimeString();
 const feed=document.querySelector("#activity-feed");
 const activity=data.recentActivity || [];
 feed.innerHTML=activity.length ? activity.map(item=>`<a class="activity-item" href="${esc(item.url)}" target="_blank" rel="noreferrer"><span class="activity-dot"></span><span class="activity-copy"><strong>${esc(item.message)}</strong><small>${esc(new Date(item.date).toLocaleString())} · ${esc(item.sha)}</small></span><span class="activity-open">View ↗</span></a>`).join("") : '<p class="muted">No recent commit activity returned by GitHub.</p>';
}
async function refreshProgress(){
 try {const r=await fetch("/api/progress");if(!r.ok)throw new Error("Progress endpoint unavailable");renderProgress(await r.json());}
 catch(e){document.querySelector("#refresh-label").textContent="Live status unavailable";}
}
const refreshButton = document.querySelector("#refresh-dashboard");
refreshButton.addEventListener("click", async () => {
 refreshButton.disabled = true;
 refreshButton.textContent = "↻ Refreshing…";
 await refreshProgress();
 refreshButton.disabled = false;
 refreshButton.textContent = "↻ Refresh";
});
refreshProgress(); setInterval(refreshProgress,30000);
