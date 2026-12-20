import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const webRoot=resolve(root,"web");
const artifacts=resolve(root,"artifacts");
const port=Number(process.env.PORT || 4173);
let scanInProgress=false;
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8"};
function send(res,status,body,type="application/json; charset=utf-8"){res.writeHead(status,{"content-type":type,"x-content-type-options":"nosniff","cache-control":"no-store"});res.end(body);}
async function readReport(){return JSON.parse(await readFile(resolve(artifacts,"f2r-report.json"),"utf8"));}
function runScan(){return new Promise((resolveRun,reject)=>{
 const child=spawn(process.execPath,[resolve(root,"src/runner.mjs")],{cwd:root,stdio:["ignore","pipe","pipe"]});
 let stdout="",stderr="";child.stdout.on("data",d=>stdout+=d);child.stderr.on("data",d=>stderr+=d);
 child.on("error",reject);child.on("close",code=>code===0?resolveRun(stdout):reject(new Error(stderr||stdout||`Runner exited with code ${code}`)));
});}
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://localhost");
  if(req.method==="GET" && url.pathname==="/api/health") return send(res,200,JSON.stringify({ok:true,mode:"local-sample-only"}));
  if(req.method==="GET" && url.pathname==="/api/progress"){
   const response=await fetch("https://api.github.com/repos/Hemanth-2425/formfailure-radar-v2/actions/runs?per_page=1",{headers:{"Accept":"application/vnd.github+json","User-Agent":"F2R-progress-dashboard"}});
   if(!response.ok) throw new Error("GitHub status request failed");
   const payload=await response.json();
   const run=payload.workflow_runs?.[0] ?? null;
   const commitsResponse=await fetch("https://api.github.com/repos/Hemanth-2425/formfailure-radar-v2/commits?per_page=6",{headers:{"Accept":"application/vnd.github+json","User-Agent":"F2R-progress-dashboard"}});
   if(!commitsResponse.ok) throw new Error("GitHub commit activity request failed");
   const commits=await commitsResponse.json();
   const recentActivity=commits.map(item=>({sha:item.sha.slice(0,7),message:item.commit.message.split("\\n")[0],date:item.commit.author?.date ?? item.commit.committer?.date,url:item.html_url}));
   return send(res,200,JSON.stringify({percent:50,stage:"Working MVP prototype · 3 of 6 milestone groups complete",updatedAt:new Date().toISOString(),latestRun:run?{name:run.name,run_number:run.run_number,status:run.status,conclusion:run.conclusion,updated_at:run.updated_at,html_url:run.html_url}:null,recentActivity}));
  }
  if(req.method==="POST" && url.pathname==="/api/scan"){
   if(scanInProgress) return send(res,409,JSON.stringify({error:"A scan is already running."}));
   scanInProgress=true;
   try{await runScan();return send(res,200,JSON.stringify(await readReport()));}
   catch(error){return send(res,500,JSON.stringify({error:error.message}));}
   finally{scanInProgress=false;}
  }
  if(req.method==="GET" && url.pathname==="/api/report/json"){
   const body=await readFile(resolve(artifacts,"f2r-report.json"));res.writeHead(200,{"content-type":"application/json","content-disposition":"attachment; filename=f2r-report.json"});return res.end(body);
  }
  if(req.method==="GET" && url.pathname==="/api/report/html"){
   const body=await readFile(resolve(artifacts,"f2r-report.html"));res.writeHead(200,{"content-type":"text/html; charset=utf-8","content-disposition":"attachment; filename=f2r-report.html"});return res.end(body);
  }
  if(req.method==="GET"){
   const requested=url.pathname==="/"?"index.html":decodeURIComponent(url.pathname.slice(1));
   const file=resolve(webRoot,requested);
   if(file!==webRoot && !file.startsWith(webRoot+sep)) return send(res,403,JSON.stringify({error:"Forbidden"}));
   const info=await stat(file);if(!info.isFile()) return send(res,404,JSON.stringify({error:"Not found"}));
   return send(res,200,await readFile(file),mime[extname(file)]||"application/octet-stream");
  }
  return send(res,405,JSON.stringify({error:"Method not allowed"}));
 }catch(error){return send(res,404,JSON.stringify({error:"Resource not found"}));}
});
server.listen(port,"0.0.0.0",()=>console.log(`F2R local dashboard: http://127.0.0.1:${port}`));