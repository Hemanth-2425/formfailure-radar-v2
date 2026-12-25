import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { randomUUID } from "node:crypto";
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