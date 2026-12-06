// PS STREAM Dropbox storage: enabled for all active artists. Emergency stop: PSMS_DROPBOX_PILOT_DISABLED=true.
// All Dropbox credentials are server-side. This function never returns OAuth tokens.
const ROOT="/PS STREAM";
const ROOT_ID="id:m27tq65f9qsAAAAAAAAVdg";
const API=Deno.env.get("SUPABASE_URL")||"";
const ANON=Deno.env.get("SUPABASE_ANON_KEY")||"";
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const PREFIX=API+"/functions/v1/psms-dropbox?file=";
const MAX=25*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_ID=/^id:[A-Za-z0-9_-]+$/;
const EXISTING:Record<string,string>={
 "b96f310a-6ad8-40f1-9a01-2fd63d5bfb8f":"id:m27tq65f9qsAAAAAAAAVdw",
 "00ec8e13-4109-4a91-8927-c0aaaefad682":"id:m27tq65f9qsAAAAAAAAVeA",
 "37a1ae83-4b1f-4848-9c96-eade81ab0e6c":"id:m27tq65f9qsAAAAAAAAVeQ",
 "378d0154-7ab2-4f89-862a-a81d2c82e27a":"id:m27tq65f9qsAAAAAAAAVeg",
 "0b507e37-3470-442d-908e-aa7c8c510cd6":"id:m27tq65f9qsAAAAAAAAVew",
 "1faefd30-2b81-4fa1-aad8-cf1fea803e3a":"id:m27tq65f9qsAAAAAAAAVfA",
 "b3bf0334-aa0a-45d5-8ee8-a6bc0b7e8070":"id:m27tq65f9qsAAAAAAAAVfQ",
 "862d471e-79ac-4306-bdc2-0b87f122a8af":"id:m27tq65f9qsAAAAAAAAVfg",
 "d16a5cec-af63-4e8d-b69c-24e62f10ada2":"id:m27tq65f9qsAAAAAAAAVfw"
};
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...CORS,"Content-Type":"application/json"}});
class Fail extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
// Upload and folder operations additionally verify the authenticated artist profile.
const enabled=(id:string)=>UUID.test(id)&&Deno.env.get("PSMS_DROPBOX_PILOT_DISABLED")!=="true";
async function storedRefresh(){
 const r=await fetch(API+"/rest/v1/rpc/psms_dropbox_vault_get",{method:"POST",headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json"},body:"{}"});
 if(!r.ok)throw new Fail("Geschützter Dropbox-Speicher nicht erreichbar.",503);
 const value=await r.json();return typeof value==="string"&&value.length>20?value:null;
}
async function credentials(){return !!Deno.env.get("DROPBOX_APP_KEY")&&!!Deno.env.get("DROPBOX_APP_SECRET")&&!!(await storedRefresh());}
let cachedToken="",expiresAt=0;
async function token(){
 if(cachedToken&&Date.now()<expiresAt-60000)return cachedToken;
 const refresh=await storedRefresh();if(!refresh||!Deno.env.get("DROPBOX_APP_KEY")||!Deno.env.get("DROPBOX_APP_SECRET"))throw new Fail("Dropbox ist noch nicht verbunden.",503);
 const form=new URLSearchParams({grant_type:"refresh_token",refresh_token:refresh,client_id:Deno.env.get("DROPBOX_APP_KEY")!,client_secret:Deno.env.get("DROPBOX_APP_SECRET")!});
 const r=await fetch("https://api.dropboxapi.com/oauth2/token",{method:"POST",body:form});
 if(!r.ok)throw new Fail("Dropbox-Verbindung fehlgeschlagen.",502);
 const d=await r.json();cachedToken=d.access_token;expiresAt=Date.now()+Number(d.expires_in||3600)*1000;return cachedToken;
}
async function dbx(t:string,route:string,data:unknown){
 const r=await fetch("https://api.dropboxapi.com/2/"+route,{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:JSON.stringify(data)});
 const d=await r.json().catch(()=>({}));return {ok:r.ok,status:r.status,data:d};
}
function requireDbx(r:any,message:string){if(!r.ok)throw new Fail(message,502);return r.data;}
async function rest(query:string,init:RequestInit={},userToken?:string){
 const k=userToken?ANON:SERVICE;
 const r=await fetch(API+"/rest/v1/"+query,{...init,headers:{apikey:k,Authorization:"Bearer "+(userToken||SERVICE),"Content-Type":"application/json",...init.headers}});
 if(!r.ok)throw new Fail("Datenbankoperation fehlgeschlagen.",r.status===403?403:502);
 return r.status===204?null:r.json();
}
async function artist(id:string){
 const rows=await rest("psms_artists?select=user_id,artist_name,suspended&user_id=eq."+encodeURIComponent(id));
 return rows?.[0]||null;
}
function rootChild(m:any){const p=String(m?.path_lower||"");return p.startsWith(ROOT.toLowerCase()+"/")&&p.slice(ROOT.length+1).length>0&&!p.slice(ROOT.length+1).includes("/");}
async function folder(t:string,id:string,name:string,create:boolean){
 if(!UUID.test(id))throw new Fail("Ungültige Künstler-ID.");
 const root=requireDbx(await dbx(t,"files/get_metadata",{path:ROOT_ID}),"PS STREAM Hauptordner nicht erreichbar.");
 if(root[".tag"]!=="folder"||root.path_lower!==ROOT.toLowerCase())throw new Fail("PS STREAM Hauptordner wurde verschoben.",409);
 if(EXISTING[id]){
  const m=requireDbx(await dbx(t,"files/get_metadata",{path:EXISTING[id]}),"Vorhandener Künstlerordner nicht erreichbar.");
  if(m[".tag"]!=="folder"||!rootChild(m))throw new Fail("Künstlerordner liegt außerhalb von PS STREAM.",409);
  return m;
 }
 const suffix=" -- "+id.toLowerCase();
 let r=requireDbx(await dbx(t,"files/list_folder",{path:ROOT,recursive:false,limit:2000}),"Künstlerordner konnten nicht gelesen werden.");
 const matches:any[]=[];
 for(;;){
  matches.push(...r.entries.filter((m:any)=>m[".tag"]==="folder"&&rootChild(m)&&String(m.name).toLowerCase().endsWith(suffix)));
  if(!r.has_more)break;
  r=requireDbx(await dbx(t,"files/list_folder/continue",{cursor:r.cursor}),"Künstlerordner konnten nicht gelesen werden.");
 }
 if(matches.length>1)throw new Fail("Mehrere Künstlerordner gefunden. Bitte Administrator kontaktieren.",409);
 if(matches.length===1)return matches[0];
 if(!create)throw new Fail("Künstlerordner nicht gefunden.",404);
 const label=String(name||"Künstler").normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().replace(/[. ]+$/g,"").slice(0,65)||"Künstler";
 const path=ROOT+"/"+label+suffix;
 const result=await dbx(t,"files/create_folder_v2",{path,autorename:false});
 if(result.ok)return result.data.metadata;
 const m=await dbx(t,"files/get_metadata",{path});
 if(m.ok&&m.data[".tag"]==="folder"&&rootChild(m.data))return m.data;
 throw new Fail("Künstlerordner konnte nicht erstellt werden.",502);
}
function marker(id:string){return PREFIX+encodeURIComponent(id);}
function parseMarker(value:unknown){
 if(typeof value!=="string"||!value.startsWith(PREFIX))throw new Fail("Ungültige Dropbox-Audioquelle.");
 let id;try{id=decodeURIComponent(value.slice(PREFIX.length));}catch{throw new Fail("Ungültige Dropbox-Audioquelle.");}
 if(!FILE_ID.test(id)||marker(id)!==value)throw new Fail("Ungültige Dropbox-Audioquelle.");
 return id;
}
function headerJSON(obj:unknown){return JSON.stringify(obj).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));}
function validPublic(link:any){
 const p=link?.link_permissions||{};
 const tag=(v:any)=>typeof v==="string"?v:v?.[".tag"];
 return tag(p.resolved_visibility)==="public"&&tag(p.link_access_level)==="viewer"&&p.allow_download!==false;
}
function rawUrl(value:string){
 const u=new URL(value);if(u.protocol!=="https:"||u.hostname!=="www.dropbox.com"||!(/^\/scl\/fi\//.test(u.pathname)||/^\/s\//.test(u.pathname)))throw new Fail("Unerwarteter Dropbox-Link.",502);
 u.searchParams.delete("dl");u.searchParams.delete("st");u.searchParams.set("raw","1");return u.href;
}
async function audioLink(t:string,id:string){
 const listed=await dbx(t,"sharing/list_shared_links",{path:id,direct_only:true});
 if(listed.ok){const x=listed.data.links?.find(validPublic);if(x)return rawUrl(x.url);}
 const made=await dbx(t,"sharing/create_shared_link_with_settings",{path:id,settings:{requested_visibility:"public",audience:"public",access:"viewer"}});
 if(made.ok&&validPublic(made.data))return rawUrl(made.data.url);
 const retry=await dbx(t,"sharing/list_shared_links",{path:id,direct_only:true});
 const x=retry.ok&&retry.data.links?.find(validPublic);
 if(x)return rawUrl(x.url);
 throw new Fail("Kein öffentlicher Nur-Lese-Audiolink verfügbar.",502);
}
// Admin storage migration. No source file deletion, no new song rows.
const SOURCE_PREFIX=API+"/storage/v1/object/public/ps-music-audio/";
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
async function migrationHash(b:Uint8Array){
 const n=Math.ceil(b.length/4194304),hashes=new Uint8Array(n*32);
 for(let i=0;i<n;i++)hashes.set(new Uint8Array(await crypto.subtle.digest("SHA-256",b.slice(i*4194304,Math.min((i+1)*4194304,b.length)))),i*32);
 return hex(await crypto.subtle.digest("SHA-256",hashes));
}
function sourceName(song:any){
 const prefix=SOURCE_PREFIX+song.owner_id+"/";
 if(!UUID.test(String(song.owner_id))||typeof song.audio_url!=="string"||!song.audio_url.startsWith(prefix))return null;
 const name=song.audio_url.slice(prefix.length);
 return /^[a-f0-9-]{36}\.mp3$/i.test(name)&&UUID.test(name.slice(0,-4))?name:null;
}
async function migrateOne(song:any){
 const source=sourceName(song);
 if(!source)throw new Fail("Keine unterstützte Supabase-MP3.",409);
 const a=await artist(song.owner_id);
 if(!a||a.suspended||song.hidden)throw new Fail("Ausgeblendete oder gesperrte Veröffentlichungen werden nicht übertragen.",403);
 const r=await fetch(API+"/storage/v1/object/authenticated/ps-music-audio/"+song.owner_id+"/"+source,{headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE}});
 if(!r.ok)throw new Fail("Originaldatei nicht lesbar.",502);
 const size=Number(r.headers.get("content-length")||0);
 if(size>MAX){await r.body?.cancel();throw new Fail("MP3 größer als 25 MB.",413);}
 const bytes=new Uint8Array(await r.arrayBuffer());
 if(!bytes.length||bytes.length>MAX)throw new Fail("Ungültige Dateigröße.",413);
 const hash=await migrationHash(bytes),t=await token(),f=await folder(t,song.owner_id,a.artist_name,true);
 // Use stable names, include the old source UUID for recovery. Never overwrite.
 let path=f.path_display+"/migrated-"+song.id+"-"+source;
 const oldPath=f.path_display+"/migrated-"+song.id+".mp3";
 const older=await dbx(t,"files/get_metadata",{path:oldPath});
 let saved:any=null;
 if(older.ok){path=oldPath;saved=older.data;}
 else{
  const lookup=await dbx(t,"files/get_metadata",{path});
  if(lookup.ok)saved=lookup.data;
 }
 if(!saved){
  const up=await fetch("https://content.dropboxapi.com/2/files/upload",{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/octet-stream","Dropbox-API-Arg":headerJSON({path,mode:"add",autorename:false,mute:true,strict_conflict:true})},body:bytes});
  if(up.ok)saved=await up.json();
  else{const again=await dbx(t,"files/get_metadata",{path});if(again.ok)saved=again.data;else throw new Fail("Dropbox-Upload fehlgeschlagen.",502);}
 }
 if(!FILE_ID.test(saved.id)||saved[".tag"]&&saved[".tag"]!=="file"||saved.size!==bytes.length||saved.content_hash!==hash||saved.path_lower!==path.toLowerCase())throw new Fail("Prüfsumme oder Zielpfad stimmt nicht. Original bleibt erhalten.",409);
 const latest=await rest("psms_artist_songs?select=id,owner_id,audio_url,hidden&id=eq."+encodeURIComponent(song.id));
 const current=latest?.[0],active=await artist(song.owner_id);
 if(!current||current.hidden||!active||active.suspended||current.owner_id!==song.owner_id)throw new Fail("Veröffentlichung wurde zwischenzeitlich geändert.",409);
 if(current.audio_url===marker(saved.id))return {ok:true,already_migrated:true,title:song.title};
 if(current.audio_url!==song.audio_url)throw new Fail("Audioquelle wurde zwischenzeitlich geändert.",409);
 const raw=await audioLink(t,saved.id);
 const probe=await fetch(raw,{headers:{Range:"bytes=0-31"},redirect:"follow"});
 const mime=(probe.headers.get("content-type")||"").toLowerCase();
 await probe.body?.cancel().catch(()=>{});
 if(!probe.ok||!(/audio\/|application\/octet-stream/.test(mime)))throw new Fail("Dropbox-Wiedergabelink konnte nicht geprüft werden.",502);
 const changed=await rest("psms_artist_songs?id=eq."+encodeURIComponent(song.id)+"&owner_id=eq."+encodeURIComponent(song.owner_id)+"&audio_url=eq."+encodeURIComponent(song.audio_url)+"&hidden=eq.false",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({audio_url:marker(saved.id)})});
 if(!Array.isArray(changed)||changed.length!==1)throw new Fail("Song wurde zwischenzeitlich geändert; Original bleibt erhalten.",409);
 return {ok:true,title:song.title,bytes:bytes.length,hash_verified:true,original_retained:true};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
 if(req.method!=="POST")return json({error:"POST erforderlich"},405);
 try{
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))throw new Fail("Bitte anmelden.",401);
  const u=await fetch(API+"/auth/v1/user",{headers:{apikey:ANON,Authorization:auth}});
  if(!u.ok)throw new Fail("Sitzung abgelaufen.",401);
  const user=await u.json();
  if(!UUID.test(user.id))throw new Fail("Ungültige Sitzung.",401);
  const userToken=auth.slice(7);
  const multipart=(req.headers.get("content-type")||"").startsWith("multipart/form-data");
  if(multipart){
   if(!enabled(user.id))throw new Fail("Dropbox-Uploads sind noch deaktiviert.",409);
   const length=Number(req.headers.get("content-length")||0);
   if(length>MAX+65536)throw new Fail("MP3 maximal 25 MB.",413);
   const a=await artist(user.id);
   if(!a||a.suspended)throw new Fail("Aktives Künstlerprofil erforderlich.",403);
   const form=await req.formData();
   const file=form.get("file");
   if(!(file instanceof File)||!file.size||file.size>MAX||!/\.mp3$/i.test(file.name))throw new Fail("Gültige MP3 bis 25 MB erforderlich.",400);
   const first=new Uint8Array(await file.slice(0,10).arrayBuffer());
   if(!((first[0]===73&&first[1]===68&&first[2]===51)||(first[0]===255&&(first[1]&224)===224)))throw new Fail("Datei ist keine erkennbare MP3.",400);
   let meta:any;try{meta=JSON.parse(String(form.get("metadata")||""));}catch{throw new Fail("Songdaten fehlen.");}
   const title=String(meta.title||"").trim(),album=meta.album_title?String(meta.album_title).trim():null;
   if(!title||title.length>150||album&&album.length>150)throw new Fail("Ungültiger Song- oder Albumtitel.");
   const cover=meta.cover_url||null;
   if(cover&&(typeof cover!=="string"||!cover.startsWith(API+"/storage/v1/object/public/ps-music-images/"+user.id+"/")))throw new Fail("Ungültiges Cover.");
   const row:any={owner_id:user.id,title,album_title:album,cover_url:cover};
   if(["single","ep","album"].includes(meta.release_type))row.release_type=meta.release_type;
   if(meta.track_position==null)row.track_position=null;
   else if(Number.isInteger(meta.track_position)&&meta.track_position>0&&meta.track_position<=1000)row.track_position=meta.track_position;
   const t=await token(),f=await folder(t,user.id,a.artist_name,true);
   const path=f.path_display+"/"+crypto.randomUUID()+".mp3";
   const up=await fetch("https://content.dropboxapi.com/2/files/upload",{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/octet-stream","Dropbox-API-Arg":headerJSON({path,mode:"add",autorename:false,mute:true,strict_conflict:true})},body:file});
   if(!up.ok)throw new Fail("Dropbox-Upload fehlgeschlagen.",502);
   const saved=await up.json();
   if(!FILE_ID.test(saved.id)||saved.size!==file.size||String(saved.path_lower||"")!==path.toLowerCase()){
    if(FILE_ID.test(saved.id))await dbx(t,"files/delete_v2",{path:saved.id}).catch(()=>{});
    throw new Fail("Dropbox-Datei konnte nicht verifiziert werden.",502);
   }
   row.audio_url=marker(saved.id);
   try{
    // Do not publish a file unless a read-only direct media link can be created.
    const raw=await audioLink(t,saved.id);
    const probe=await fetch(raw,{headers:{Range:"bytes=0-31"},redirect:"follow"});
    const mime=(probe.headers.get("content-type")||"").toLowerCase();
    await probe.body?.cancel().catch(()=>{});
    if(!probe.ok||!(/audio\/|application\/octet-stream/.test(mime)))throw new Fail("Dropbox liefert noch keinen verwendbaren MP3-Link.",502);
   }catch(e){await dbx(t,"files/delete_v2",{path:saved.id}).catch(()=>{});throw e;}
   try{
    // Use the artist JWT: existing RLS and track/release-code triggers remain effective.
    const created=await rest("psms_artist_songs",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(row)},userToken);
    return json({created,provider:"dropbox"});
   }catch(e){await dbx(t,"files/delete_v2",{path:saved.id}).catch(()=>{});throw e;}
  }
  const body=await req.json();
  if(["admin_storage_artists","admin_storage_songs","admin_migrate_song"].includes(body.action)){
   // Match the existing PS Control primary-admin rule, using server-verified identity.
   if(user.email?.toLowerCase()!=="psaimusic2024@gmail.com"||!user.email_confirmed_at)throw new Fail("Nur der Hauptadministrator darf Speicherübertragungen verwalten.",403);
   if(body.action==="admin_storage_artists"){
    const rows=await rest("psms_artists?select=user_id,artist_name,suspended&order=artist_name.asc");
    return json({artists:rows||[]});
   }
   const owner=String(body.owner_id||"");
   if(!UUID.test(owner))throw new Fail("Ungültiger Künstler.");
   const a=await artist(owner);if(!a)throw new Fail("Künstler nicht gefunden.",404);
   if(body.action==="admin_storage_songs"){
    const page=Number(body.page??0);
    if(!Number.isInteger(page)||page<0||page>10000)throw new Fail("Ungültige Seite.");
    const rows=await rest("psms_artist_songs?select=id,owner_id,title,audio_url,hidden&owner_id=eq."+encodeURIComponent(owner)+"&order=created_at.asc,id.asc&limit=200&offset="+(page*200));
    const songs=(rows||[]).map((song:any)=>({id:song.id,title:song.title,provider:typeof song.audio_url==="string"&&song.audio_url.startsWith(PREFIX)?"dropbox":sourceName(song)?"supabase":"other",eligible:!a.suspended&&!song.hidden&&!!sourceName(song),hidden:!!song.hidden}));
    return json({songs,has_more:songs.length===200,suspended:!!a.suspended});
   }
   if(!UUID.test(String(body.song_id||"")))throw new Fail("Ungültige Song-ID.");
   const rows=await rest("psms_artist_songs?select=id,owner_id,title,audio_url,hidden&id=eq."+encodeURIComponent(body.song_id)+"&owner_id=eq."+encodeURIComponent(owner));
   const song=rows?.[0];if(!song)throw new Fail("Song nicht gefunden.",404);
   if(typeof song.audio_url==="string"&&song.audio_url.startsWith(PREFIX))return json({ok:true,already_migrated:true,title:song.title});
   return json(await migrateOne(song));
  }
  if(body.action==="status"){
   const a=await artist(user.id);
   if(!a||a.suspended)throw new Fail("Aktives Künstlerprofil erforderlich.",403);
   const active=enabled(user.id),configured=active?await credentials():false;
   if(active&&!configured)throw new Fail("Dropbox-Uploads wurden aktiviert, aber die Zugangsdaten fehlen.",503);
   return json({enabled:active,configured});
  }
  if(body.action==="ensure_folder"){
   if(!enabled(user.id))return json({enabled:false});
   const a=await artist(user.id);if(!a||a.suspended)throw new Fail("Aktives Künstlerprofil erforderlich.",403);
   await folder(await token(),user.id,a.artist_name,true);return json({ok:true});
  }
  if(body.action==="delete_song"){
   if(!UUID.test(String(body.song_id||"")))throw new Fail("Ungültige Song-ID.");
   const a=await artist(user.id);
   if(!a||a.suspended)throw new Fail("Aktives Künstlerprofil erforderlich.",403);
   const rows=await rest("psms_artist_songs?select=id,owner_id,audio_url&id=eq."+encodeURIComponent(body.song_id),{},userToken);
   const song=rows?.[0];
   if(!song||song.owner_id!==user.id)throw new Fail("Song nicht verfügbar.",404);
   const id=parseMarker(song.audio_url),t=await token(),f=await folder(t,user.id,a.artist_name,false);
   const m=await dbx(t,"files/get_metadata",{path:id});
   if(!m.ok||m.data[".tag"]!=="file"||m.data.id!==id||m.data.path_lower!==f.path_lower+"/"+String(m.data.name).toLowerCase())throw new Fail("Datei konnte nicht sicher zugeordnet werden.",409);
   const removed=await rest("psms_artist_songs?id=eq."+encodeURIComponent(song.id)+"&owner_id=eq."+encodeURIComponent(user.id),{method:"DELETE",headers:{Prefer:"return=representation"}},userToken);
   if(!Array.isArray(removed)||removed.length!==1)throw new Fail("Song konnte nicht entfernt werden.",409);
   try{
    const remaining=await rest("psms_artist_songs?select=id&audio_url=eq."+encodeURIComponent(marker(id))+"&limit=1");
    if(remaining?.length)return json({ok:true,file_removed:false,notice:"Datei wird noch von einem anderen Eintrag verwendet."});
    const result=await dbx(t,"files/delete_v2",{path:id});
    return json({ok:true,file_removed:result.ok,notice:result.ok?null:"Song entfernt; Dropbox-Datei muss separat geprüft werden."});
   }catch{return json({ok:true,file_removed:false,notice:"Song entfernt; Dropbox-Datei muss separat geprüft werden."});}
  }
  if(body.action==="resolve"){
   const id=parseMarker(body.audio_url);
   const rows=await rest("psms_artist_songs?select=id,owner_id,hidden&audio_url=eq."+encodeURIComponent(marker(id))+"&limit=30");
   const eligible=(rows||[]).filter((x:any)=>!x.hidden||x.owner_id===user.id);
   if(!eligible.length)throw new Fail("Song nicht verfügbar.",404);
   const t=await token();
   const m=requireDbx(await dbx(t,"files/get_metadata",{path:id}),"Musikdatei nicht erreichbar.");
   if(m[".tag"]!=="file"||m.id!==id||!/\.mp3$/i.test(m.name))throw new Fail("Ungültige Musikdatei.",403);
   let allowed=false;
   for(const x of eligible){
    const a=await artist(x.owner_id);if(!a||a.suspended)continue;
    try{const f=await folder(t,x.owner_id,a.artist_name,false);if(m.path_lower===f.path_lower+"/"+m.name.toLowerCase()){allowed=true;break;}}catch{}
   }
   if(!allowed)throw new Fail("Musikzugriff verweigert.",403);
   return json({url:await audioLink(t,id)});
  }
  throw new Fail("Unbekannte Aktion.");
 }catch(e){if(e instanceof Fail)return json({error:e.message},e.status);console.error("PSMS Dropbox operation failed",e instanceof Error?e.name:"unknown");return json({error:"Dropbox-Operation fehlgeschlagen."},500);}
});
