import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { randomUUID, timingSafeEqual } from "node:crypto";
const PORT=process.env.PORT||8080, HOST="0.0.0.0";
const ROOT=process.env.DATA_DIR||"./data", UP=join(ROOT,"uploads"), DB=join(ROOT,"items.json");
await mkdir(UP,{recursive:true});
async function load(){try{return JSON.parse(await readFile(DB,"utf8"))}catch{return []}}
async function save(items){await writeFile(DB,JSON.stringify(items,null,2))}
const mime={".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".pdf":"application/pdf",".txt":"text/plain",".json":"application/json",".html":"text/html",".zip":"application/zip"};
function send(res,status,data){res.writeHead(status,{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-headers":"content-type,x-file-name","access-control-allow-methods":"GET,POST,PATCH,OPTIONS","cache-control":"no-store"});res.end(JSON.stringify(data))}
async function body(req,limit=7*1024*1024){const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>limit)throw Error("Payload too large (7 MB max)");chunks.push(c)}return Buffer.concat(chunks)}
const server=createServer(async(req,res)=>{try{

 const u=new URL(req.url,"http://localhost");
 // Private, stateless MCP endpoint. The bearer token is never exposed to the browser.
 if(u.pathname==="/mcp" && req.method==="POST"){
  const expected=process.env.F2R_MCP_TOKEN||"", supplied=String(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");
  if(!expected || supplied.length!==expected.length || !timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) return send(res,401,{error:"Unauthorized"});
  const rpc=JSON.parse((await body(req,256*1024)).toString()||"{}");
  const reply=(result)=>{res.writeHead(200,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify({jsonrpc:"2.0",id:rpc.id??null,result}))};
  const fail=(code,message)=>{res.writeHead(200,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify({jsonrpc:"2.0",id:rpc.id??null,error:{code,message}}))};
  if(rpc.method==="initialize") return reply({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"f2r-team-connect",version:"1.0.0"}});
  if(rpc.method==="notifications/initialized") {res.writeHead(202);return res.end()}
  if(rpc.method==="ping") return reply({});
  if(rpc.method==="tools/list") return reply({tools:[
   {name:"get_reports",description:"Read tester reports from the F2R team board.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
   {name:"get_tasks",description:"Read tasks from the F2R team board.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
   {name:"get_updates",description:"Read developer updates from the F2R team board.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
   {name:"post_update",description:"Post a developer update to the F2R team board.",inputSchema:{type:"object",properties:{title:{type:"string",maxLength:160},description:{type:"string",maxLength:5000},author:{type:"string",maxLength:80}},required:["title","description"],additionalProperties:false}},
   {name:"update_task",description:"Change a task status and optionally append a note.",inputSchema:{type:"object",properties:{id:{type:"string"},status:{type:"string",enum:["open","in-progress","blocked","done"]},note:{type:"string",maxLength:1000}},required:["id","status"],additionalProperties:false}}
  ]});
  if(rpc.method==="tools/call"){
   const {name,arguments:args={}}=rpc.params||{}, items=await load(); let result;
   if(["get_reports","get_tasks","get_updates"].includes(name)){
    const type={"get_reports":"tester-report","get_tasks":"task","get_updates":"developer-update"}[name];
    result={items:items.filter(x=>x.type===type)};
   } else if(name==="post_update"){
    if(typeof args.title!=="string"||!args.title.trim()||typeof args.description!=="string") return fail(-32602,"title and description are required");
    const item={id:randomUUID(),type:"developer-update",title:args.title.trim().slice(0,160),description:args.description.slice(0,5000),author:String(args.author||"ChatGPT").slice(0,80),role:"developer",priority:"normal",status:"open",attachment:null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
    items.unshift(item);await save(items);result={item};
   } else if(name==="update_task"){
    const i=items.findIndex(x=>x.id===args.id&&x.type==="task");if(i<0)return fail(-32602,"Task not found");
    if(!["open","in-progress","blocked","done"].includes(args.status))return fail(-32602,"Invalid task status");
    items[i].status=args.status;if(args.note)items[i].description=(items[i].description+"\\n\\nChatGPT update: "+String(args.note).slice(0,1000)).slice(0,6000);
    items[i].updatedAt=new Date().toISOString();await save(items);result={item:items[i]};
   } else return fail(-32602,"Unknown tool");
   return reply({content:[{type:"text",text:JSON.stringify(result)}],structuredContent:result});
  }
  return fail(-32601,"Method not found");
 }
 if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-origin":"*","access-control-allow-headers":"content-type,x-file-name","access-control-allow-methods":"GET,POST,PATCH,OPTIONS"});return res.end()}
 if(req.method==="GET"&&u.pathname==="/api/health")return send(res,200,{ok:true,service:"F2R Team Portal API",storage:"local-filesystem",productionReady:false});
 if(req.method==="GET"&&u.pathname==="/api/items"){const items=await load();return send(res,200,{items})}
 if(req.method==="POST"&&u.pathname==="/api/items"){
  const x=JSON.parse((await body(req,128*1024)).toString()||"{}");
  if(!["tester-report","developer-update","task"].includes(x.type))return send(res,400,{error:"Invalid item type"});
  if(typeof x.title!=="string"||!x.title.trim()||x.title.length>160)return send(res,400,{error:"Title is required (160 characters max)"});
  const item={id:randomUUID(),type:x.type,title:x.title.trim(),description:String(x.description||"").slice(0,5000),author:String(x.author||"Anonymous").slice(0,80),role:String(x.role||"team").slice(0,30),priority:["low","normal","high","urgent"].includes(x.priority)?x.priority:"normal",status:"open",attachment:x.attachment||null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  if(item.attachment && !String(item.attachment.url||"").startsWith("/uploads/"))return send(res,400,{error:"Invalid attachment reference"});
  const items=await load();items.unshift(item);await save(items);return send(res,201,{item})
 }
 if(req.method==="PATCH"&&u.pathname.startsWith("/api/items/")){
  const id=u.pathname.split("/").pop(), x=JSON.parse((await body(req,32*1024)).toString()||"{}"), items=await load(), i=items.findIndex(v=>v.id===id);
  if(i<0)return send(res,404,{error:"Item not found"});
  if(x.status&&!["open","in-progress","blocked","done"].includes(x.status))return send(res,400,{error:"Invalid status"});
  if(x.status)items[i].status=x.status;if(x.note)items[i].description=(items[i].description+"\n\nUpdate: "+String(x.note).slice(0,1000)).slice(0,6000);
  items[i].updatedAt=new Date().toISOString();await save(items);return send(res,200,{item:items[i]})
 }
 if(req.method==="POST"&&u.pathname==="/api/uploads"){
  const b=await body(req,5*1024*1024);if(!b.length)return send(res,400,{error:"Empty file"});
  const raw=decodeURIComponent(req.headers["x-file-name"]||"attachment.bin").replace(/[\\/]/g,"_"),name=basename(raw).replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,100)||"attachment.bin";
  const id=randomUUID(),file=id+"-"+name;await writeFile(join(UP,file),b);
  return send(res,201,{attachment:{name,url:"/uploads/"+file,size:b.length}})
 }
 if(req.method==="GET"&&u.pathname.startsWith("/uploads/")){
  const name=basename(u.pathname),p=join(UP,name);try{const b=await readFile(p);res.writeHead(200,{"content-type":mime[extname(name).toLowerCase()]||"application/octet-stream","content-length":b.length,"content-disposition":'attachment; filename="'+name.replace(/"/g,"")+'"',"x-content-type-options":"nosniff","access-control-allow-origin":"*"});return res.end(b)}catch{return send(res,404,{error:"File not found"})}
 }
 return send(res,404,{error:"Not found"});
 }catch(e){return send(res,e.message.includes("too large")?413:400,{error:e.message||"Request failed"})}});
server.listen(PORT,HOST,()=>console.log("F2R Team Portal API listening on "+PORT));