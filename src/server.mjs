import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { compareLatestScans, getScan, listScans } from "./history.mjs";
import { explainFindings } from "./explanations.mjs";
import { externalScanCapability, runExternalScan } from "./external-service.mjs";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const webRoot=resolve(root,"web");
const artifacts=resolve(root,"artifacts");
const port=Number(process.env.PORT || 4173);
const host=process.env.HOST || "127.0.0.1";
let scanInProgress=false;
let externalScanInProgress=false;
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8"};
function send(res,status,body,type="application/json; charset=utf-8"){res.writeHead(status,{"content-type":type,"x-content-type-options":"nosniff","cache-control":"no-store","content-security-policy":"default-src 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);}
async function readReport(){return JSON.parse(await readFile(resolve(artifacts,"f2r-report.json"),"utf8"));}
function readJson(req,limit=8192){return new Promise((resolveBody,reject)=>{let body="",size=0;req.on("data",chunk=>{size+=chunk.length;if(size>limit){reject(new Error("Request body is too large."));req.destroy();return;}body+=chunk;});req.on("end",()=>{try{resolveBody(JSON.parse(body||"{}"));}catch{reject(new Error("Request body must be valid JSON."));}});req.on("error",reject);});}
function runScan(){return new Promise((resolveRun,reject)=>{const child=spawn(process.execPath,[resolve(root,"src/runner.mjs")],{cwd:root,stdio:["ignore","pipe","pipe"]});let stdout="",stderr="";child.stdout.on("data",d=>stdout+=d);child.stderr.on("data",d=>stderr+=d);child.on("error",reject);child.on("close",code=>code===0?resolveRun(stdout):reject(new Error(stderr||stdout||`Runner exited with code ${code}`)));});}
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://localhost");
  if(req.method==="GET" && url.pathname==="/api/health") return send(res,200,JSON.stringify({ok:true,mode:externalScanCapability()?"authorised-external-scan-enabled":"sample-only",externalScanEnabled:externalScanCapability(),publicDeploymentReady:false,reason:"Authentication, rate limiting, multi-user isolation and durable storage are not implemented."}));
  if(req.method==="GET" && url.pathname==="/api/history") return send(res,200,JSON.stringify(await listScans({historyDir:resolve(artifacts,"history")})));
  if(req.method==="GET" && url.pathname==="/api/history/compare") return send(res,200,JSON.stringify(await compareLatestScans({historyDir:resolve(artifacts,"history")})));
  if(req.method==="GET" && url.pathname.startsWith("/api/history/")) {
   const scanId=url.pathname.slice("/api/history/".length);
   const record=await getScan(scanId,{historyDir:resolve(artifacts,"history")});
   return record ? send(res,200,JSON.stringify(record)) : send(res,404,JSON.stringify({error:"Scan not found"}));
  }
  if(req.method==="POST" && url.pathname==="/api/explain"){
   try { return send(res,200,JSON.stringify(await explainFindings(await readReport()))); }
   catch(error) { return send(res,502,JSON.stringify({error:error.message})); }
  }
  if(req.method==="POST" && url.pathname==="/api/scan"){
   if(scanInProgress) return send(res,409,JSON.stringify({error:"A scan is already running."}));
   scanInProgress=true;
   try{await runScan();return send(res,200,JSON.stringify(await readReport()));}
   catch(error){return send(res,500,JSON.stringify({error:error.message}));}
   finally{scanInProgress=false;}
  }
  if(req.method==="POST" && url.pathname==="/api/external-scan"){
   if(!externalScanCapability()) return send(res,503,JSON.stringify({error:"External scanning is disabled. Enable it only on Linux where unshare --net is permitted."}));
   if(externalScanInProgress) return send(res,409,JSON.stringify({error:"An external scan is already running."}));
   externalScanInProgress=true;
   try {
    const input=await readJson(req);
    const report=await runExternalScan(input,{chromium,historyDir:resolve(artifacts,"history")});
    return send(res,200,JSON.stringify(report));
   } catch(error) {
    return send(res,400,JSON.stringify({error:error.message}));
   } finally { externalScanInProgress=false; }
  }
  if(req.method==="GET" && url.pathname==="/api/report/json"){
   const body=await readFile(resolve(artifacts,"f2r-report.json"));res.writeHead(200,{"content-type":"application/json","content-disposition":"attachment; filename=f2r-report.json","x-content-type-options":"nosniff"});return res.end(body);
  }
  if(req.method==="GET" && url.pathname==="/api/report/html"){
   const body=await readFile(resolve(artifacts,"f2r-report.html"));res.writeHead(200,{"content-type":"text/html; charset=utf-8","content-disposition":"attachment; filename=f2r-report.html","x-content-type-options":"nosniff"});return res.end(body);
  }
  if(req.method==="GET" && url.pathname==="/prototype"){
   const body=await readFile(resolve(root,"prototype/index.html"));return send(res,200,body,"text/html; charset=utf-8");
  }
  if(req.method==="GET"){
   const requested=url.pathname==="/index.html"||url.pathname==="/"? "index.html":decodeURIComponent(url.pathname.slice(1));
   const file=resolve(webRoot,requested);
   if(file!==webRoot && !file.startsWith(webRoot+sep)) return send(res,403,JSON.stringify({error:"Forbidden"}));
   const info=await stat(file);if(!info.isFile()) return send(res,404,JSON.stringify({error:"Not found"}));
   return send(res,200,await readFile(file),mime[extname(file)]||"application/octet-stream");
  }
  return send(res,405,JSON.stringify({error:"Method not allowed"}));
 }catch(error){return send(res,400,JSON.stringify({error:error.message||"Request failed"}));}
});
server.listen(port,host,()=>console.log(`F2R dashboard: http://${host}:${port}`));
