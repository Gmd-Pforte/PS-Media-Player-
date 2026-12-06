const API="https://idzooeltxxbnepzkqrbg.supabase.co";const ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlkem9vZWx0eHhibmVwemtxcmJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MjU4NzQ4MDAsImV4cCI6MjA0MTQ1MDgwMH0.RU497dGmyJw1Y0FMEMpxMMp82x7rv8djTL-wnwe_pjs";const HEAD={"apikey":ANON,"Content-Type":"application/json"};const PSMS_SESSION_KEY=location.pathname.endsWith("/ps-admin.html")?"psms_admin_session":(location.pathname.endsWith("/artist.html")||location.pathname.endsWith("/artist-account.html"))?"psms_artist_session":location.pathname.endsWith("/listener.html")?"psms_listener_session":location.pathname.endsWith("/recovery.html")?"psms_recovery_session":"psms_public_session";let session=JSON.parse(localStorage.getItem(PSMS_SESSION_KEY)||"null");function authHeads(){return {...HEAD,"Authorization":"Bearer "+(session?.access_token||ANON)}}async function request(path,opts={}){await ensureSession();const res=await fetch(API+"/rest/v1/"+path,{...opts,headers:{...authHeads(),...opts.headers}});if(!res.ok)throw Error((await res.text()).slice(0,300));return res.status===204?null:res.json()}async function catalog(){const [albums,tracks]=await Promise.all([request("psms_albums?select=*&order=created_at.desc"),request("psms_tracks?select=*&order=position.asc")]);return{albums:albums.map(a=>({key:a.id,title:a.title,artist:a.artist,url:a.suno_url||"",tracks:tracks.filter(t=>t.album_id===a.id).map(t=>({key:t.id,title:t.title,artist:t.artist,url:t.suno_url}))})),singles:tracks.filter(t=>!t.album_id).map(t=>({key:t.id,title:t.title,artist:t.artist,url:t.suno_url}))}}async function signIn(email){const r=await fetch(API+"/auth/v1/otp",{method:"POST",headers:HEAD,body:JSON.stringify({email,create_user:true})});if(!r.ok)throw Error(await r.text())}let psmsRefreshPending=null;
function psmsSessionExpiresSoon(){if(!session?.access_token)return false;let exp=session.expires_at;if(exp>1e12)exp=Math.floor(exp/1000);if(!exp){try{const payload=JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));exp=payload.exp}catch{}}return !exp||exp<Date.now()/1000+120}
async function refreshSession(force=false){if(!session?.refresh_token)return false;if(!force&&!psmsSessionExpiresSoon())return true;if(psmsRefreshPending)return psmsRefreshPending;psmsRefreshPending=(async()=>{const r=await fetch(API+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:HEAD,body:JSON.stringify({refresh_token:session.refresh_token})});if(!r.ok)throw Error("Deine Anmeldung ist abgelaufen. Bitte erneut anmelden.");const next=await r.json();session={...session,...next,expires_at:Math.floor(Date.now()/1000)+(next.expires_in||3600)};localStorage.setItem(PSMS_SESSION_KEY,JSON.stringify(session));return true})();try{return await psmsRefreshPending}finally{psmsRefreshPending=null}}
async function ensureSession(){const u=new URL(location.href),hash=new URLSearchParams(u.hash.replace(/^#/,""));if(hash.get("access_token")){session={access_token:hash.get("access_token"),refresh_token:hash.get("refresh_token"),expires_at:Math.floor(Date.now()/1000)+3600};localStorage.setItem(PSMS_SESSION_KEY,JSON.stringify(session));if(location.pathname.endsWith("/index.html")||location.pathname.endsWith("/PS-Media-Player-/"))localStorage.setItem("psms_listener_session",JSON.stringify(session));history.replaceState({},"",u.pathname)}else if(session?.refresh_token)await refreshSession()}
async function isAdmin(){const x=await request("psms_admins?select=user_id&limit=1");return x.length>0}async function writeTable(table,obj){return request(table,{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify(obj)})}async function deleteRow(table,id){return request(table+"?id=eq."+encodeURIComponent(id),{method:"DELETE"})}
async function verifyEmailCode(email,token){const r=await fetch(API+"/auth/v1/verify",{method:"POST",headers:HEAD,body:JSON.stringify({type:"email",email,token})});const data=await r.json();if(!r.ok)throw Error(data.msg||data.error_description||data.message||"Code ungültig");if(!data.access_token)throw Error("Keine Sitzung erhalten");session=data;localStorage.setItem(PSMS_SESSION_KEY,JSON.stringify(data));return data}


/* PS STREAM storage adapter – Dropbox feature flag lives on the server. */
const PSMS_DROPBOX_ENDPOINT=API+'/functions/v1/psms-dropbox';
const PSMS_DROPBOX_PILOT_ID='0b507e37-3470-442d-908e-aa7c8c510cd6';
function psmsIsDropboxAudio(raw){return typeof raw==='string'&&raw.startsWith(PSMS_DROPBOX_ENDPOINT+'?file=');}
async function psmsDropboxCall(token,payload){
 if(!token)throw Error('Bitte anmelden.');
 const multipart=payload instanceof FormData;
 const response=await fetch(PSMS_DROPBOX_ENDPOINT,{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+token,...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?payload:JSON.stringify(payload)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Dropbox-Verbindung fehlgeschlagen.');
 return data;
}
async function psmsDropboxEnsureFolder(token,ownerId){
 if(ownerId!==PSMS_DROPBOX_PILOT_ID)return;
 const state=await psmsDropboxCall(token,{action:'status'});
 if(state.enabled)await psmsDropboxCall(token,{action:'ensure_folder'});
}
async function psmsDropboxResolve(raw,token){
 if(!psmsIsDropboxAudio(raw))throw Error('Ungültige Dropbox-Audioquelle.');
 const data=await psmsDropboxCall(token,{action:'resolve',audio_url:raw});
 const url=new URL(data.url);
 if(url.protocol!=='https:'||url.hostname!=='www.dropbox.com'||!/^\/(?:scl\/fi|s)\//.test(url.pathname)||url.searchParams.get('raw')!=='1')throw Error('Ungültiger Dropbox-Wiedergabelink.');
 return url.href;
}
async function psmsPublishAudio(file,row,token){
 if(!(file instanceof File)||!file.size||file.size>25*1024*1024||!/\.mp3$/i.test(file.name))throw Error('Bitte eine MP3 bis 25 MB wählen.');
 const state=row.owner_id===PSMS_DROPBOX_PILOT_ID?await psmsDropboxCall(token,{action:'status'}):{enabled:false};
 if(state.enabled){
  const form=new FormData();
  form.append('file',file,file.name);
  form.append('metadata',JSON.stringify(row));
  const result=await psmsDropboxCall(token,form);
  if(!Array.isArray(result.created)||!result.created[0]?.id)throw Error('Dropbox-Song konnte nicht bestätigt werden. Bitte deine Veröffentlichungen prüfen.');
  return result.created;
 }
 const path=row.owner_id+'/'+crypto.randomUUID()+'.mp3';
 const heads={apikey:ANON,Authorization:'Bearer '+token};
 const upload=await fetch(API+'/storage/v1/object/ps-music-audio/'+path,{method:'POST',headers:{...heads,'Content-Type':'audio/mpeg'},body:file});
 if(!upload.ok)throw Error('MP3-Upload fehlgeschlagen: '+(await upload.text()).slice(0,140));
 const r=await fetch(API+'/rest/v1/psms_artist_songs',{method:'POST',headers:{...heads,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({...row,audio_url:API+'/storage/v1/object/public/ps-music-audio/'+path})});
 if(!r.ok)throw Error('Song konnte nicht veröffentlicht werden: '+(await r.text()).slice(0,140));
 return r.json();
}

async function psmsDeleteArtistSong(song,token){
 if(psmsIsDropboxAudio(song.audio_url))return psmsDropboxCall(token,{action:'delete_song',song_id:song.id});
 await deleteRow('psms_artist_songs',song.id);return {ok:true};
}
