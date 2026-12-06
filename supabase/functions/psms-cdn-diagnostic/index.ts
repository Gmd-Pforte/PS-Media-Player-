import { createHash } from "node:crypto";
const API=Deno.env.get("SUPABASE_URL")!, ANON=Deno.env.get("SUPABASE_ANON_KEY")!;
const DOMAIN="ps-stream-audio.gcorecdn.com", RESOURCE=1842963;
const CORS={"Access-Control-Allow-Origin":"https://stream.psaimusic2024.de","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
function json(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{...CORS,"Content-Type":"application/json"}})}
async function timed(url:string,init:RequestInit={}){return fetch(url,{...init,redirect:"manual",signal:AbortSignal.timeout(12000)})}
function enabled(x:any){return typeof x?.enabled==="boolean"?x.enabled:null}
async function probe(url:string,range=true){
 const t=Date.now();
 try {
  const r=await timed(url,{headers:range?{Range:"bytes=0-4095"}:{}});
  const result={status:r.status,type:r.headers.get("content-type"),range:r.headers.get("content-range"),cache:r.headers.get("cache")||r.headers.get("x-cache"),cache_control:r.headers.get("cache-control"),redirect_host:null as string|null,ms:Date.now()-t};
  const loc=r.headers.get("location");if(loc){try{result.redirect_host=new URL(loc,url).hostname}catch{}}
  let error_source:string|null=null;
  if(r.status>=400 && r.body && /html|text/i.test(result.type||"")){
   const reader=r.body.getReader();
   try{
    const chunk=await reader.read();
    const sample=new TextDecoder().decode(chunk.value?.slice(0,8192)||new Uint8Array());
    if(/dropbox/i.test(sample))error_source="Dropbox";
    else if(/gcore|g-core|gcdn/i.test(sample))error_source="Gcore";
    else if(/nginx/i.test(sample))error_source="nginx";
    else error_source="unbekannt";
   }finally{await reader.cancel().catch(()=>{});}
  }else await r.body?.cancel();
  return {...result,error_source,server:r.headers.get("server")};
 }catch(e){return {status:null,error:e instanceof Error?e.name:"Netzwerkfehler",ms:Date.now()-t}}
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
 if(req.method!=="POST")return json({error:"Methode nicht erlaubt"},405);
 try{
  const auth=req.headers.get("Authorization");
  if(!auth?.startsWith("Bearer "))return json({error:"Anmeldung erforderlich"},401);
  const a=await timed(API+"/auth/v1/user",{headers:{apikey:ANON,Authorization:auth}});
  if(!a.ok)return json({error:"Anmeldung ungültig"},401);
  const user=await a.json();
  if(user.email?.toLowerCase()!=="psaimusic2024@gmail.com"||!user.email_confirmed_at)return json({error:"Nur Hauptadministrator"},403);
  const body=await req.json();
  if(!["status","test"].includes(body.action))return json({error:"Unbekannte Aktion"},400);
  const token=Deno.env.get("GCORE_API_TOKEN");if(!token)return json({error:"GCORE_API_TOKEN fehlt"},503);
  const r=await timed("https://api.gcore.com/cdn/resources/"+RESOURCE,{headers:{Authorization:"APIKey "+token,Accept:"application/json"}});
  if(!r.ok){await r.body?.cancel();return json({error:"Gcore API HTTP "+r.status},502)}
  const data=await r.json();const o=data.options||{};
  if(Number(data.id)!==RESOURCE||data.cname!==DOMAIN)return json({error:"Unerwartete CDN-Ressource; Prüfung abgebrochen"},502);
  const info={id:data.id,domain:data.cname,active:data.active??null,origin_protocol:data.originProtocol??null,origin_group:typeof data.originGroup==="number"?data.originGroup:null,host_header:typeof (o.hostHeader??o.host_header)?.value==="string"?(o.hostHeader??o.host_header).value:null,host_header_enabled:enabled(o.hostHeader??o.host_header),forward_host_header:enabled(o.forward_host_header),secure_token:enabled(o.secure_key),follow_redirect:enabled(o.follow_origin_redirect),edge_cache:enabled(o.edge_cache_settings),ignore_query:enabled(o.ignoreQueryString??o.ignore_query_string),always_online:enabled(o.stale),https_redirect:enabled(o.redirect_http_to_https)};
  if(body.action==="status")return json({ok:true,api_status:r.status,resource:info});
  let src:URL;try{src=new URL(body.dropbox_url)}catch{return json({error:"Gültigen Dropbox-Dateilink eingeben"},400)}
  if(src.protocol!=="https:"||src.hostname!=="www.dropbox.com"||src.port||src.username||src.password||!/^\/scl\/fi\/[a-zA-Z0-9]+\/[a-zA-Z0-9_.%-]+\.mp3$/i.test(src.pathname)||!src.searchParams.get("rlkey"))return json({error:"Nur Dropbox-MP3-Freigabelinks werden getestet"},400);
  const key=Deno.env.get("GCORE_SECURE_TOKEN")||(typeof o.secure_key?.key==="string"?o.secure_key.key:null);
  if(!key||/^\*+$/.test(key))return json({ok:true,api_status:r.status,resource:info,test_error:"CDN-Signierschlüssel fehlt im Backend (GCORE_SECURE_TOKEN)."});
  const expires=Math.floor(Date.now()/1000)+600;
  const md5=createHash("md5").update(expires+src.pathname+" "+key).digest("base64url");
  const url=new URL("https://"+DOMAIN+src.pathname);
  url.searchParams.set("rlkey",src.searchParams.get("rlkey")!);url.searchParams.set("raw","1");url.searchParams.set("md5",md5);url.searchParams.set("expires",String(expires));
  const direct=new URL("https://www.dropbox.com"+src.pathname);
  direct.searchParams.set("rlkey",src.searchParams.get("rlkey")!);direct.searchParams.set("raw","1");
  const content=new URL(direct.href);content.hostname="dl.dropboxusercontent.com";
  const extra=new URL(content.href);
  extra.searchParams.set("md5","AAAAAAAAAAAAAAAAAAAAAA");extra.searchParams.set("expires",String(expires));
  const [dropbox_content,dropbox_extra_parameters,cdn_range,cdn_without_range]=await Promise.all([probe(content.href),probe(extra.href),probe(url.href),probe(url.href,false)]);
  let origin_group:unknown=null;
  try{
   const group=await timed("https://api.gcore.com/cdn/origin_groups/1539065",{headers:{Authorization:"APIKey "+token,Accept:"application/json"}});
   if(group.ok){const g=await group.json();origin_group={status:group.status,origins:Array.isArray(g.origins)?g.origins.map((x:any)=>({source:x.source==="dl.dropboxusercontent.com"||x.source==="www.dropbox.com"?x.source:"other",host_header_override:x.host_header_override==="dl.dropboxusercontent.com"||x.host_header_override==="www.dropbox.com"?x.host_header_override:null,enabled:x.enabled??null})):null};}
   else{await group.body?.cancel();origin_group={status:group.status};}
  }catch{origin_group={error:"Abfrage fehlgeschlagen"}}
  return json({ok:true,diagnostic_version:3,api_status:r.status,resource:info,origin_group,dropbox_content,dropbox_extra_parameters,cdn_range,cdn_without_range});
 }catch(e){return json({error:"Diagnose fehlgeschlagen: "+(e instanceof Error?e.name:"Unbekannt")},502)}
});