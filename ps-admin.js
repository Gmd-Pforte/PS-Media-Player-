const $=id=>document.getElementById(id);const notice=s=>$('status').textContent=s;let page=1,users=[];const endpoint=API+'/functions/v1/psms-admin';async function invoke(action,extra={}){if(!session?.access_token)throw Error('Bitte anmelden');const r=await fetch(endpoint,{method:'POST',headers:{...authHeads()},body:JSON.stringify({action,...extra})});const d=await r.json();if(!r.ok)throw Error([d.error,d.detail].filter(Boolean).join(': ')||'Verbindung fehlgeschlagen');return d}async function load(){try{const role=await invoke('admin_role');$('admin-storage-nav').classList.toggle('hidden',!role.primary);$('primary-admin-controls').classList.toggle('hidden',!role.primary);$('primary-password-reset').classList.toggle('hidden',!role.primary);const d=await invoke('list',{page});users=d.users||[];document.getElementById('stat-users').textContent=users.length+(users.length===50?'+':'');$('login').classList.add('hidden');$('dashboard').classList.remove('hidden');render();await moderation();await activity();switchView(sessionStorage.getItem('psms_admin_view')||'overview');loadSupportTickets();notice('Administratorzugriff bestätigt')}catch(e){notice(e.message);$('dashboard').classList.add('hidden')}}function render(){const q=$('search').value.toLowerCase();$('users').replaceChildren();for(const u of users.filter(x=>(x.email+' '+x.artist_name).toLowerCase().includes(q))){const el=document.createElement('div');el.className='item';const info=document.createElement('div');info.className='info';const name=document.createElement('strong');name.textContent=u.email;const meta=document.createElement('small');meta.textContent=(u.is_admin?'Administrator':'Benutzer')+(u.artist_name?' · Künstler: '+u.artist_name:'')+' · Registriert: '+new Date(u.created_at).toLocaleDateString('de-DE');info.append(name,meta);el.append(info);const details=document.createElement('button');details.type='button';details.className='btn small secondary';details.textContent='Kontoakte öffnen';details.onclick=()=>openUserDetail(u);el.append(details);if(!u.is_admin){
 const role=document.createElement('select');role.setAttribute('aria-label','Kontotyp');for(const [value,label] of [['listener','🎧 Hörer'],['artist','🎤 Künstler']]){const o=document.createElement('option');o.value=value;o.textContent=label;role.append(o)}role.value=u.role|| (u.artist_name?'artist':'listener');
 const saveRole=document.createElement('button');saveRole.className='btn small secondary';saveRole.textContent='Rolle speichern';saveRole.onclick=async()=>{if(!confirm('Kontotyp für '+u.email+' auf '+role.options[role.selectedIndex].text+' ändern?'))return;saveRole.disabled=true;try{await invoke('admin_set_user_role',{id:u.id,role:role.value});notice('Kontotyp gespeichert.');await load()}catch(e){notice(e.message);saveRole.disabled=false}};
 const reset=document.createElement('button');reset.className='btn small secondary';reset.textContent='Passwort neu setzen';reset.onclick=()=>{const box=document.createElement('div');box.className='ps-admin-reset-box';const input=document.createElement('input');input.type='password';input.placeholder='Neues Passwort (mind. 12 Zeichen)';input.autocomplete='new-password';const show=document.createElement('button');show.type='button';show.className='btn secondary small';show.textContent='👁 Anzeigen';show.onclick=()=>{input.type=input.type==='password'?'text':'password';show.textContent=input.type==='password'?'👁 Anzeigen':'🙈 Verbergen'};const apply=document.createElement('button');apply.className='btn small';apply.textContent='Neues Passwort speichern';const cancel=document.createElement('button');cancel.className='btn secondary small';cancel.textContent='Abbrechen';const note=document.createElement('small');note.textContent='Das bisherige Passwort kann nicht ausgelesen werden. Das neue Passwort musst du dem Kontoinhaber sicher mitteilen.';cancel.onclick=()=>box.remove();apply.onclick=async()=>{if(input.value.length<12)return notice('Passwort muss mindestens 12 Zeichen haben.');if(!confirm('Passwort für '+u.email+' wirklich ersetzen?'))return;apply.disabled=true;try{await invoke('admin_set_user_password',{id:u.id,password:input.value});input.value='';box.remove();notice('Neues Passwort gespeichert. Bitte dem Benutzer sicher mitteilen.')}catch(e){notice(e.message);apply.disabled=false}};box.append(note,input,show,apply,cancel);el.append(box)};el.append(role,saveRole,reset);
 }if(!u.is_admin){const remove=document.createElement('button');remove.className='btn danger small';remove.textContent='Konto löschen';remove.onclick=()=>openDeleteDialog({type:'account',id:u.id,name:u.email});el.append(remove)}$('users').append(el)}$('page').textContent='Seite '+page;$('previous').disabled=page<=1;$('next').disabled=users.length<50}async function check(){await ensureSession();if(session?.access_token)await load();else notice('Melde dich als Administrator an.')} $('send').onclick=async()=>{try{await signIn($('email').value.trim());notice('Code per E-Mail angefordert.')}catch(e){notice(e.message)}};$('verify').onclick=async()=>{try{const code=$('otp').value.trim();if(!/^[0-9]{6,8}$/.test(code))throw Error('Bitte sechsstelligen Code eingeben');await verifyEmailCode($('email').value.trim(),code);await load()}catch(e){notice(e.message)}};$('passwordlogin').onclick=async()=>{try{const email=$('email').value.trim(),password=$('password').value;if(!password)throw Error('Passwort eingeben');const r=await fetch(API+'/auth/v1/token?grant_type=password',{method:'POST',headers:HEAD,body:JSON.stringify({email,password})});const d=await r.json();if(!r.ok||!d.access_token)throw Error(d.msg||d.error_description||d.message||'E-Mail oder Passwort falsch');session=d;localStorage.setItem(PSMS_SESSION_KEY,JSON.stringify(d));$('password').value='';await load()}catch(e){notice(e.message)}};$('setpassword').onclick=async()=>{try{const p=$('newpassword').value,c=$('confirmpassword').value;if(p.length<12)throw Error('Bitte mindestens 12 Zeichen verwenden');if(p!==c)throw Error('Passwörter stimmen nicht überein');const r=await fetch(API+'/auth/v1/user',{method:'PUT',headers:authHeads(),body:JSON.stringify({password:p})});const d=await r.json();if(!r.ok)throw Error(d.msg||d.message||d.error_description||'Speichern fehlgeschlagen');$('newpassword').value='';$('confirmpassword').value='';notice('Passwort gespeichert. Beim nächsten Mal mit E-Mail und Passwort anmelden.')}catch(e){notice(e.message)}};$('grant').onclick=async()=>{const email=$('grantemail').value.trim();if(!email)return notice('E-Mail-Adresse fehlt');if(!confirm('Adminrechte für '+email+' vergeben?'))return;try{await invoke('grant_admin',{email});notice('Administrator freigeschaltet: '+email);await load()}catch(e){notice(e.message)}};$('revoke').onclick=async()=>{const email=$('grantemail').value.trim();if(!email)return notice('E-Mail-Adresse fehlt');if(!confirm('Adminrechte für '+email+' entziehen?'))return;try{await invoke('revoke_admin',{email});notice('Adminrechte entfernt: '+email);await load()}catch(e){notice(e.message)}};async function adminEditSong(song){
 const modal=$('ps-user-detail-overlay'),root=$('ps-user-detail-content');root.replaceChildren();modal.classList.remove('hidden');document.body.classList.add('ps-admin-user-open');$('ps-user-detail-title').textContent='Song bearbeiten';
 const form=document.createElement('form');form.className='ps-admin-song-editor';
 const title=document.createElement('input');title.value=song.title||'';title.maxLength=180;title.required=true;
 const album=document.createElement('select');const albums=await invoke('moderation_list');const names=[...new Set((albums.songs||[]).filter(x=>x.owner_id===song.owner_id&&x.album_title).map(x=>x.album_title.trim()))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'de'));for(const [value,label] of [['','— Als Single belassen —'],...names.map(n=>[n,n]),['__new__','＋ Neues Album / EP anlegen …']]){const o=document.createElement('option');o.value=value;o.textContent=label;album.append(o)}if(song.album_title&&!names.includes(song.album_title)){const o=document.createElement('option');o.value=song.album_title;o.textContent=song.album_title;album.add(o,album.lastElementChild)}album.value=song.album_title||'';const newAlbum=document.createElement('input');newAlbum.maxLength=180;newAlbum.placeholder='Neuer Albumname';newAlbum.hidden=true;album.onchange=()=>{newAlbum.hidden=album.value!=='__new__';if(!newAlbum.hidden)newAlbum.focus()};
 const position=document.createElement('input');position.type='number';position.min='1';position.max='10000';position.value=song.track_position||1;
 const field=(label,input)=>{const row=document.createElement('label');row.textContent=label;row.append(input);return row};
 const explanation=document.createElement('p');explanation.textContent='Albenamen korrigieren oder einen Song zu einem bestehenden Album verschieben. Albumname und Reihenfolge müssen bei allen zugehörigen Titeln zusammenpassen.';
 const feedback=document.createElement('p');feedback.setAttribute('role','status');
 const save=document.createElement('button');save.type='submit';save.className='btn';save.textContent='Änderungen speichern';form.append(explanation,field('Songtitel',title),field('Vorhandenes Album wählen',album),newAlbum,field('Reihenfolge im Album',position),save,feedback);root.append(form);
 form.onsubmit=async e=>{e.preventDefault();if(!title.value.trim())return;const selectedAlbum=(album.value==='__new__'?newAlbum.value:album.value).trim();if(album.value==='__new__'&&!selectedAlbum)return feedback.textContent='Bitte einen neuen Albumnamen eingeben.';const p=selectedAlbum?Number(position.value):null;if(p!==null&&(!Number.isInteger(p)||p<1||p>10000))return feedback.textContent='Bitte gültige Position eingeben.';if(!confirm('Songdaten wirklich ändern?'))return;save.disabled=true;try{await invoke('admin_update_song_metadata',{id:song.id,title:title.value.trim(),album_title:selectedAlbum,track_position:p});closeUserDetail();$('ps-user-detail-title').textContent='Kontodetails';await moderation();notice('Songdaten gespeichert.')}catch(err){feedback.textContent=err.message}finally{save.disabled=false}};
}
async function moderation(){try{const d=await invoke('moderation_list');$('stat-artists').textContent=d.artistAccounts?.length??d.artists?.length??0;$('stat-songs').textContent=d.songs?.length||0;$('stat-blocked').textContent=(d.artists||[]).filter(a=>a.suspended).length;$('artistslist').replaceChildren();$('songlist').replaceChildren();for(const a of d.artistAccounts||[]){const row=document.createElement('div');row.className='item adminrow';const info=document.createElement('div');info.className='info';const name=document.createElement('strong');name.textContent=a.artist_name||a.email||'Künstlerkonto';const meta=document.createElement('small');const labels={registered:'Registriert · Profil noch nicht eingerichtet',ready:'Profil eingerichtet · noch keine Songs',published:'Songs veröffentlicht',blocked:'Gesperrt'};meta.textContent=(labels[a.status]||'Registriert')+' · '+a.song_count+' Songs · Anmeldung: '+new Date(a.registered_at).toLocaleDateString('de-DE')+(a.last_sign_in_at?' · Zuletzt: '+new Date(a.last_sign_in_at).toLocaleDateString('de-DE'):' · Noch nicht angemeldet');const email=document.createElement('small');email.textContent=a.email;info.append(name,email,meta);row.append(info);if(a.profile_exists){const details=document.createElement('button');details.className='btn secondary small';details.textContent='Profil ansehen';details.onclick=()=>inspectArtist(a.id);row.append(details);const lock=document.createElement('button');lock.className='btn secondary small';lock.textContent=a.suspended?'Entsperren':'Sperren';lock.onclick=async()=>{if(!confirm((a.suspended?'Entsperren':'Sperren')+' für '+(a.artist_name||a.email)+'?'))return;try{await invoke('moderate_artist',{id:a.id,suspended:!a.suspended});await moderation()}catch(e){notice(e.message)}};row.append(lock);const del=document.createElement('button');del.className='btn danger small';del.textContent='Künstler löschen';del.onclick=()=>openDeleteDialog({type:'artist',id:a.id,name:a.artist_name||a.email});row.append(del)}else{const help=document.createElement('span');help.textContent='Profil noch ausstehend';help.className='ps-admin-pending';row.append(help)}$('artistslist').append(row)}
for(const s of d.songs||[]){const row=document.createElement('div');row.className='item adminrow';const t=document.createElement('div');t.className='info';const name=document.createElement('strong');name.textContent=s.title;const sub=document.createElement('small');sub.textContent=s.hidden?'Ausgeblendet':'Öffentlich';t.append(name,sub);const btn=document.createElement('button');btn.className='btn secondary';btn.textContent=s.hidden?'Wieder anzeigen':'Ausblenden';btn.onclick=async()=>{try{await invoke('moderate_song',{id:s.id,hidden:!s.hidden});await moderation()}catch(e){notice(e.message)}};const del=document.createElement('button');del.className='btn danger';del.textContent='Song löschen';del.onclick=async()=>{openDeleteDialog({type:'song',id:s.id,name:s.title})};const edit=document.createElement('button');edit.type='button';edit.className='btn secondary small';edit.textContent='✎ Bearbeiten';edit.onclick=()=>adminEditSong(s);row.append(t,edit,btn,del);$('songlist').append(row)}}catch(e){notice('Moderation: '+e.message)}}$('refreshmoderation').onclick=moderation;$('reload').onclick=load;$('search').oninput=render;$('previous').onclick=()=>{if(page>1){page--;load()}};$('next').onclick=()=>{if(users.length===50){page++;load()}};$('logout').onclick=async()=>{if(session?.access_token)await fetch(API+'/auth/v1/logout',{method:'POST',headers:authHeads()}).catch(()=>{});session=null;localStorage.removeItem(PSMS_SESSION_KEY);$('login').classList.remove('hidden');$('dashboard').classList.add('hidden');notice('Abgemeldet')};check().catch(e=>notice(e.message));const sectionNames={overview:'Übersicht',activity:'Aktivitäten',artists:'Künstler',songs:'Veröffentlichungen',users:'Benutzer',playlists:'Playlists',streams:'Streams',editorial:'Redaktion',support:'Support · Alle Konten',storage:'Speicherverwaltung',settings:'Einstellungen'};function switchView(name){if(!sectionNames[name])return;if(name==='storage'&&$('admin-storage-nav').classList.contains('hidden'))name='overview';sessionStorage.setItem('psms_admin_view',name);if(name==='storage'&&!storageBusy)loadStorageArtists();if(name==='playlists')loadAdminPlaylists();if(name==='streams')loadStreamStats();if(name==='editorial')loadEditorial();if(name==='support')loadSupportTickets();for(const k of Object.keys(sectionNames)){$('view-'+k).classList.toggle('hidden',k!==name)}document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('viewtitle').textContent=sectionNames[name]}document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>switchView(b.dataset.view));$('quickactivity').onclick=()=>switchView('activity');$('reloadall').onclick=()=>load();let userDetailPreviousFocus=null;
function closeUserDetail(){const modal=$('ps-user-detail-overlay');modal.classList.add('hidden');document.body.classList.remove('ps-admin-user-open');userDetailPreviousFocus?.focus()}
$('ps-user-detail-close').onclick=closeUserDetail;
$('ps-user-detail-overlay').addEventListener('click',e=>{if(e.target===$('ps-user-detail-overlay'))closeUserDetail()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ps-user-detail-overlay').classList.contains('hidden'))closeUserDetail()});
async function openUserDetail(u){
 userDetailPreviousFocus=document.activeElement;
 const modal=$('ps-user-detail-overlay'),root=$('ps-user-detail-content');root.replaceChildren();modal.classList.remove('hidden');document.body.classList.add('ps-admin-user-open');$('ps-user-detail-close').focus();
 const n=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const head=n('div',undefined,'ps-user-profile-head');
 head.append(n('span',u.artist_name?'🎤':'◉','ps-user-profile-icon'));
 const id=n('div');id.append(n('h3',u.artist_name||u.email||'Privatkonto'),n('p',u.email||'E-Mail nicht verfügbar'));head.append(id);root.append(head);
 const data=n('div',undefined,'ps-user-facts');for(const [label,value] of [['Kontotyp',u.is_admin?'Administrator':u.artist_name||u.role==='artist'?'Künstlerkonto':'Privatkonto'],['Registriert',u.created_at?new Date(u.created_at).toLocaleString('de-DE'):'Nicht verfügbar'],['Letzte Anmeldung',u.last_sign_in_at?new Date(u.last_sign_in_at).toLocaleString('de-DE'):'Nicht verfügbar'],['Konto-ID',u.id]]){const tile=n('div',undefined,'ps-user-fact');tile.append(n('small',label),n('strong',value));data.append(tile)}root.append(data);
 const buttons=n('div',undefined,'ps-user-detail-actions');
 if(u.artist_name){const b=n('button','Künstlerprofil öffnen','btn');b.onclick=()=>{closeUserDetail();switchView('artists');inspectArtist(u.id)};buttons.append(b)}
 const go=n('button','Kontoverwaltung','btn secondary');go.onclick=()=>{closeUserDetail();switchView('users');$('search').value=u.email||'';render()};buttons.append(go);root.append(buttons);
 const activities=n('section',undefined,'ps-user-activity');activities.append(n('h3','Protokollierte Kontoaktivitäten'));const log=n('div','Aktivitäten werden geladen …');activities.append(log);root.append(activities);
 const note=n('section',undefined,'ps-user-privacy-note');note.append(n('h3','Wiedergaben, Reaktionen und Playlists'),n('p','Hier werden ausschließlich bereits gespeicherte, eindeutig diesem Konto zuordenbare Daten angezeigt. Individuelle Hörverläufe, Suchanfragen oder Seitenbesuche werden nicht nachträglich rekonstruiert. Für diese Vorgänge gibt es aktuell keine vollständige geprüfte Kontohistorie.'));root.append(note);
 try{const d=await invoke('activity');const entries=(d.events||[]).filter(ev=>[ev.user_id,ev.actor_id,ev.owner_id,ev.target_user_id].some(id=>id&&id===u.id));log.replaceChildren();if(!entries.length){log.textContent='Keine eindeutig zugeordneten Aktivitäten in den vorhandenen Admin-Protokollen.'}else for(const ev of entries.slice(0,100)){const row=n('div',undefined,'ps-user-event');row.append(n('strong',ev.action||'Aktion'),n('span',ev.created_at?new Date(ev.created_at).toLocaleString('de-DE'):'Zeit unbekannt'),n('p',ev.detail||''));log.append(row)}}catch(e){log.textContent='Aktivitätsdaten derzeit nicht verfügbar: '+e.message}
}
async function activity(){try{const d=await invoke('activity');const build=(container,events)=>{container.replaceChildren();for(const ev of events){const row=document.createElement('div');row.className='adm-event';const stamp=document.createElement('span');stamp.className='adm-eventtime';stamp.textContent=new Date(ev.created_at).toLocaleString('de-DE');const info=document.createElement('div');const title=document.createElement('strong');const labels={artist_registered:'Künstler registriert',profile_updated:'Profil bearbeitet',song_published:'Song veröffentlicht',song_deleted:'Song gelöscht',song_hidden:'Song ausgeblendet',song_unhidden:'Song wieder sichtbar',song_updated:'Song bearbeitet',artist_suspended:'Künstler gesperrt',artist_unsuspended:'Künstler entsperrt',artist_deleted:'Künstler entfernt'};title.textContent=labels[ev.action]||ev.action;const detail=document.createElement('small');detail.textContent=ev.detail||'';info.append(title,detail);row.append(info,stamp);container.append(row)}if(!events.length)container.textContent='Noch keine protokollierten Aktivitäten.'};build($('activitylist'),d.events||[]);build($('activitypreview'),(d.events||[]).slice(0,9))}catch(e){notice('Aktivitätsprotokoll: '+e.message)}}$('refreshactivity').onclick=activity;
let deleteTarget=null;function openDeleteDialog(target){deleteTarget=target;const modal=$('delete-dialog');$('delete-name').textContent=target.name;$('delete-description').textContent=target.type==='account'?'ACHTUNG: Das Benutzerkonto wird endgültig gelöscht. Playlists, Künstlerprofil, Songs und verknüpfte Datenbankeinträge werden entfernt. Externe Musikdateien müssen separat geprüft werden.':target.type==='artist'?'Das Profil und alle zugehörigen Songs werden gelöscht. Das Anmeldekonto bleibt vorerst bestehen.':'Dieser Song wird von PS MUSIC STREAM gelöscht.';$('delete-error').textContent='';modal.classList.remove('hidden')}function closeDeleteDialog(){deleteTarget=null;$('delete-dialog').classList.add('hidden')}$('delete-cancel').onclick=closeDeleteDialog;$('delete-dialog').addEventListener('click',e=>{if(e.target===$('delete-dialog'))closeDeleteDialog()});$('delete-confirm').onclick=async()=>{if(!deleteTarget)return;const check=deleteTarget.name;const btn=$('delete-confirm');btn.disabled=true;btn.textContent='Wird gelöscht …';try{const result=deleteTarget.type==='account'?await invoke('delete_user_account',{id:deleteTarget.id,confirm_email:check,confirm_text:'KONTO LÖSCHEN'}):await invoke(deleteTarget.type==='artist'?'remove_artist':'remove_song',{id:deleteTarget.id,confirm:check});closeDeleteDialog();if(result.ok&&result.removed){await load();notice(result.removed+' wurde gelöscht. '+(result.notice||''));}else{await moderation();await activity();notice('Löschung abgeschlossen.')}}catch(e){$('delete-error').textContent='Löschen fehlgeschlagen: '+e.message;notice('Löschen fehlgeschlagen: '+e.message)}finally{btn.disabled=false;btn.textContent='Endgültig löschen'}};

$('reset-create').onclick=async()=>{try{const email=$('reset-email').value.trim();if(!email.includes('@'))throw Error('Bitte gueltige E-Mail eingeben.');$('reset-link').value='';const d=await invoke('password_recovery_link',{email});$('reset-link').value=d.link;notice('Persoenlichen Passwort-Link erstellt. Nur an die betroffene Person weitergeben.')}catch(e){notice(e.message)}};$('reset-copy').onclick=async()=>{const value=$('reset-link').value;if(!value)return notice('Erst einen Link erstellen.');try{await navigator.clipboard.writeText(value);notice('Passwort-Link kopiert.')}catch(e){$('reset-link').focus();$('reset-link').select();notice('Link markiert. Bitte kopieren.')}};

async function loadPaySettings(){try{const d=await invoke('payment_settings_get'),p=d.settings;$('pay-provider').value=p.provider||'none';$('pay-checkout').value=p.checkout_url||'';$('pay-artist').value=(p.artist_fee_cents/100).toFixed(2);$('pay-listener').value=(p.listener_monthly_cents/100).toFixed(2);$('pay-notes').value=p.notes||'';$('pay-status').textContent='Konfiguration geladen. Zahlungsabwicklung: deaktiviert.'}catch(e){$('pay-status').textContent=e.message}}
$('pay-load').onclick=loadPaySettings;
$('pay-save').onclick=async()=>{try{const cents=id=>Math.round(Number($(id).value)*100);const d=await invoke('payment_settings_save',{provider:$('pay-provider').value,checkout_url:$('pay-checkout').value.trim(),artist_fee_cents:cents('pay-artist'),listener_monthly_cents:cents('pay-listener'),notes:$('pay-notes').value});$('pay-status').textContent=d.message||'Entwurf gespeichert.'}catch(e){$('pay-status').textContent='Speichern fehlgeschlagen: '+e.message}};
loadPaySettings();

const detailsRoot=()=>document.getElementById('artist-inspector');
const safeAsset=url=>{try{const u=new URL(url);return u.protocol==='https:'?u.href:null}catch{return null}};
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined&&text!==null)el.textContent=String(text);if(cls)el.className=cls;return el}
function picture(url,cls){const src=safeAsset(url);if(!src)return node('div','♫','adm-empty-art');const im=document.createElement('img');im.src=src;im.alt='Künstlerbild';im.className=cls;im.loading='lazy';return im}
const artistModal=$('ps-artist-details-modal');function closeArtistDetails(){artistModal.classList.add('hidden');document.body.classList.remove('ps-artist-modal-open');}
$('ps-close-artist-details').onclick=closeArtistDetails;
artistModal.addEventListener('click',e=>{if(e.target===artistModal)closeArtistDetails()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!artistModal.classList.contains('hidden'))closeArtistDetails()});
async function inspectArtist(id){
artistModal.classList.remove('hidden');document.body.classList.add('ps-artist-modal-open');
const root=detailsRoot();root.replaceChildren(node('p','Künstlerdaten werden geladen …'));
try{
 const d=await invoke('artist_details',{id});const a=d.artist;if(!a)throw Error('Künstler nicht gefunden');
 root.replaceChildren();const head=node('div',null,'adm-inspector-head');head.append(picture(a.logo_url,'adm-inspector-avatar'));
 const info=node('div');info.append(node('h2',a.artist_name),node('p',a.suspended?'Konto gesperrt':'Konto aktiv'));head.append(info);root.append(head);
 const tabs=node('div',null,'adm-inspector-tabs'),body=node('div',null,'adm-inspector-body');root.append(tabs,body);
 const panels=[
 {title:'Profil',render(){body.append(node('h3','Profil & Banner'));body.append(picture(a.banner_url,'adm-inspector-banner'));body.append(node('p',a.bio||'Keine Beschreibung'));body.append(node('small','Erstellt: '+new Date(a.created_at).toLocaleString('de-DE')))}},
 {title:'Musik & Cover',render(){body.append(node('h3',d.tracks.length+' Veröffentlichungen'));if(!d.tracks.length)body.append(node('p','Noch keine Veröffentlichungen'));for(const t of d.tracks){const row=node('div',null,'adm-release-card');row.append(picture(t.cover_url,'adm-release-art'));const inf=node('div');inf.append(node('strong',t.title),node('small',t.album_title?'Album: '+t.album_title:'Single'),node('small',t.hidden?'Ausgeblendet':'Öffentlich'));row.append(inf);body.append(row)}}},
 {title:'Änderungen',render(){body.append(node('h3','Künstler-Aktivitäten'));if(!d.events.length)body.append(node('p','Noch keine erfassten Änderungen'));for(const ev of d.events){const row=node('div',null,'adm-detail-event');row.append(node('strong',ev.action.replaceAll('_',' ')),node('span',new Date(ev.created_at).toLocaleString('de-DE')),node('small',ev.detail||''));body.append(row)}}}
 ];for(const [i,p] of panels.entries()){const b=node('button',p.title);b.onclick=()=>{for(const k of tabs.children)k.classList.remove('selected');b.classList.add('selected');body.replaceChildren();p.render()};tabs.append(b);if(i===0)b.click()}
}catch(e){root.replaceChildren(node('p','Details konnten nicht geladen werden: '+e.message))}
}
async function loadAdminPlaylists(){const root=$('adminplaylistlist');root.replaceChildren(node('p','Playlists laden …'));try{const d=await invoke('playlist_overview');root.replaceChildren();if(!d.playlists?.length){root.append(node('p','Noch keine Playlists erstellt.'));return}for(const p of d.playlists){const card=node('div',null,'adm-playlist-card');card.append(node('strong',p.name),node('small','Hörer: '+p.email),node('small',p.song_count+' Songs · '+new Date(p.created_at).toLocaleString('de-DE')));root.append(card)}}catch(e){root.replaceChildren(node('p','Playlists konnten nicht geladen werden: '+e.message))}}
$('refreshplaylists').onclick=loadAdminPlaylists;

async function loadStreamStats(){const box=$('admin-streams'),summary=$('streamstotal');if(!box)return;box.replaceChildren();summary.textContent='Streams werden geladen …';try{const d=await invoke('stream_stats');summary.textContent=(d.stream_events_total_in_sample||0).toLocaleString('de-DE')+' erfasste Streams'+(d.sample_limited?' (Auswertung der neuesten 10.000 Ereignisse)':'');for(const t of d.songs||[]){const row=document.createElement('div');row.className='item';const info=document.createElement('div');info.className='info';const title=document.createElement('strong');title.textContent=t.title;const artist=document.createElement('small');artist.textContent=t.artist;info.append(title,artist);const count=document.createElement('strong');count.textContent=Number(t.streams||0).toLocaleString('de-DE')+' Streams';row.append(info,count);box.append(row)}if(!d.songs?.length)box.textContent='Noch keine Songs vorhanden.'}catch(e){summary.textContent='Statistik nicht verfügbar: '+e.message}}
$('refreshstreams').onclick=loadStreamStats;


async function loadEditorial(){try{const d=await invoke('editorial_slots_get');for(let i=1;i<=10;i++){const sel=$('editorial-song-'+i);sel.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='Song auswählen';sel.append(empty);for(const t of d.songs||[]){const opt=document.createElement('option');opt.value=t.id;opt.textContent=t.artist+' – '+t.title;sel.append(opt)}const slot=(d.slots||[]).find(x=>x.slot===i);sel.value=slot?.song_id||'';$('editorial-heading-'+i).value=slot?.heading||'Redaktion empfiehlt';$('editorial-text-'+i).value=slot?.message||'';$('editorial-enabled-'+i).checked=!!slot?.enabled}$('editorial-status').textContent='Zehn Empfehlungsplätze geladen.'}catch(e){$('editorial-status').textContent=e.message}}
$('editorial-load').onclick=loadEditorial;
$('editorial-save').onclick=async()=>{const btn=$('editorial-save');btn.disabled=true;try{const slots=Array.from({length:10},(_,i)=>i+1).map(i=>({slot:i,song_id:$('editorial-song-'+i).value,heading:$('editorial-heading-'+i).value,message:$('editorial-text-'+i).value,enabled:$('editorial-enabled-'+i).checked}));await invoke('editorial_slots_save',{slots});$('editorial-status').textContent='✓ Redaktionsempfehlungen gespeichert.'}catch(e){$('editorial-status').textContent=e.message}finally{btn.disabled=false}};

let adminActiveTicket=null;
async function loadSupportTickets(){try{const d=await invoke('support_list');const box=$('admin-support-tickets');box.replaceChildren();let open=0;for(const t of d.tickets||[]){open+=Number(t.unread||0);const btn=document.createElement('button');btn.className='ps-support-ticket';btn.textContent=(t.status==='open'?'✉ ':'✓ ')+t.artist_name+' · '+t.subject+' · '+(t.status==='open'?'Offen':'Erledigt');btn.onclick=()=>openAdminTicket(t);box.append(btn)}$('admin-support-badge').textContent=open?'🔴 '+open+' neu':'';if(!d.tickets?.length)box.textContent='Noch keine Künstleranfragen.';$('admin-support-info').textContent=''}catch(e){$('admin-support-info').textContent=e.message}}
async function openAdminTicket(t){adminActiveTicket=t;$('admin-support-thread').classList.remove('hidden');$('admin-support-title').textContent=t.artist_name+' · '+t.subject;$('admin-support-send').disabled=t.status==='closed';$('admin-support-reply').disabled=t.status==='closed';$('admin-support-status').textContent=t.status==='closed'?'Wieder öffnen':'Als erledigt markieren';try{const d=await invoke('support_messages',{ticket_id:t.id});const box=$('admin-support-messages');box.replaceChildren();for(const m of d.messages||[]){const row=document.createElement('div');row.className='ps-support-message'+(m.sender_id===t.artist_id?'':' mine');const who=document.createElement('strong');who.textContent=m.sender_id===t.artist_id?t.artist_name:'Support';const p=document.createElement('p');p.textContent=m.body;const small=document.createElement('small');small.textContent=new Date(m.created_at).toLocaleString('de-DE');row.append(who,p,small);box.append(row)}box.scrollTop=box.scrollHeight}catch(e){$('admin-support-info').textContent=e.message}}
$('admin-support-refresh').onclick=loadSupportTickets;
$('admin-support-send').onclick=async()=>{if(!adminActiveTicket)return;const body=$('admin-support-reply').value.trim();if(!body)return;try{await invoke('support_reply',{ticket_id:adminActiveTicket.id,body});$('admin-support-reply').value='';await openAdminTicket(adminActiveTicket);$('admin-support-info').textContent='✓ Antwort gesendet.'}catch(e){$('admin-support-info').textContent=e.message}};
$('admin-support-status').onclick=async()=>{if(!adminActiveTicket)return;try{const next=adminActiveTicket.status==='closed'?'open':'closed';await invoke('support_status',{ticket_id:adminActiveTicket.id,status:next});adminActiveTicket.status=next;await openAdminTicket(adminActiveTicket);await loadSupportTickets()}catch(e){$('admin-support-info').textContent=e.message}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session?.access_token)loadSupportTickets()});

setInterval(()=>{if(!document.hidden&&session?.access_token&&!$('dashboard').classList.contains('hidden'))loadSupportTickets()},30000);

$('admin-support-chat-refresh').onclick=async()=>{if(adminActiveTicket)await openAdminTicket(adminActiveTicket);await loadSupportTickets()};
setInterval(()=>{if(!document.hidden&&session?.access_token&&sessionStorage.getItem('psms_admin_view')==='support'&&adminActiveTicket)openAdminTicket(adminActiveTicket).catch(console.warn)},8000);

/* Storage management: primary admin, explicit user-started, sequential resumable migration. */
let storageBusy=false,storageStop=false,storageSongs=[],storageLoadId=0;
const storageInfo=s=>$('storage-info').textContent=s;
async function storageCall(action,extra={}){
 await ensureSession();
 if(!session?.access_token)throw Error('Bitte erneut anmelden.');
 return psmsDropboxCall(session.access_token,{action,...extra});
}
function storageControls(){
 $('storage-artist').disabled=storageBusy;
 $('storage-reload').disabled=storageBusy;
 $('storage-stop').disabled=!storageBusy||storageStop;
 $('storage-all').disabled=storageBusy||!storageSongs.some(s=>s.eligible);
}
function renderStorage(){
 const list=$('storage-list');list.replaceChildren();
 const db=storageSongs.filter(s=>s.provider==='dropbox').length, sb=storageSongs.filter(s=>s.provider==='supabase').length;
 $('storage-summary').textContent=storageSongs.length+' Songs · '+db+' Dropbox · '+sb+' Supabase'+(storageSongs.length-db-sb?' · '+(storageSongs.length-db-sb)+' andere Quelle':'');
 for(const s of storageSongs){
  const row=document.createElement('div');row.className='item adminrow';
  const info=document.createElement('div');info.className='info';
  const title=document.createElement('strong');title.textContent=s.title;
  const sub=document.createElement('small');sub.textContent=s.provider==='dropbox'?'✓ Dropbox':s.provider==='supabase'?(s.eligible?'Supabase · bereit':'Supabase · nicht freigegeben'):'Andere Audioquelle';
  info.append(title,sub);row.append(info);
  if(s.eligible){const b=document.createElement('button');b.type='button';b.className='btn secondary small';b.textContent='Übertragen';b.disabled=storageBusy;b.onclick=()=>transferStorage([s]);row.append(b);}
  list.append(row);
 }
 if(!storageSongs.length)list.textContent='Keine Songs vorhanden.';
 storageControls();
}
async function loadStorageArtists(){
 if(storageBusy)return;
 const seq=++storageLoadId;
 try{
  storageSongs=[];storageControls();
  const select=$('storage-artist'),previous=select.value||sessionStorage.getItem('psms_storage_artist');
  const d=await storageCall('admin_storage_artists');if(seq!==storageLoadId)return;
  select.replaceChildren();
  for(const a of d.artists||[]){const o=document.createElement('option');o.value=a.user_id;o.textContent=a.artist_name+(a.suspended?' (gesperrt)':'');select.append(o);}
  if([...select.options].some(o=>o.value===previous))select.value=previous;
  else{const own=[...select.options].find(o=>o.textContent==='PS AI MUSIC');if(own)select.value=own.value;}
  await loadStorageSongs();
 }catch(e){if(seq===storageLoadId)storageInfo(e.message);}
}
async function loadStorageSongs(preserveInfo=false){
 if(storageBusy)return;
 const seq=++storageLoadId,owner=$('storage-artist').value;
 storageSongs=[];renderStorage();
 if(!owner)return;
 sessionStorage.setItem('psms_storage_artist',owner);
 if(!preserveInfo)storageInfo('Songs werden geprüft …');
 try{
  let page=0,all=[];
  while(true){const d=await storageCall('admin_storage_songs',{owner_id:owner,page});if(seq!==storageLoadId)return;all.push(...(d.songs||[]));if(!d.has_more)break;page++;}
  storageSongs=all;renderStorage();if(!preserveInfo)storageInfo('Bereit. Originaldateien bleiben erhalten.');
 }catch(e){if(seq===storageLoadId)storageInfo(e.message);}
}
async function transferStorage(targets){
 if(storageBusy||!targets.length)return;
 const owner=$('storage-artist').value,name=$('storage-artist').selectedOptions[0]?.textContent||'Künstler';
 if(!confirm(targets.length+' Song(s) von '+name+' nach Dropbox übertragen? Die Originale bleiben erhalten.'))return;
 storageBusy=true;storageStop=false;storageLoadId++;renderStorage();
 const progress=$('storage-progress');progress.max=targets.length;progress.value=0;
 let success=0,failed=0,errors=[];
 try{
  for(const song of targets){
   if(storageStop)break;
   storageInfo('Übertrage '+(success+failed+1)+'/'+targets.length+': '+song.title+' …');
   try{
    const d=await storageCall('admin_migrate_song',{owner_id:owner,song_id:song.id});
    if(!d.ok)throw Error(d.error||'Übertragung nicht bestätigt.');
    song.provider='dropbox';song.eligible=false;success++;
   }catch(e){failed++;errors.push(song.title+': '+e.message);storageStop=true;}
   progress.value=success+failed;renderStorage();
  }
 }finally{
  storageBusy=false;storageStop=false;
  await loadStorageSongs(true);
  storageInfo(success+' bestätigt, '+failed+' Fehler, '+(targets.length-success-failed)+' nicht gestartet. Originale bleiben bestehen.'+(errors.length?' '+errors.join(' | ')+' – bitte Status prüfen und bei Bedarf erneut starten.':''));
 }
}
$('storage-artist').onchange=()=>loadStorageSongs();
$('storage-reload').onclick=()=>loadStorageArtists();
$('storage-all').onclick=()=>transferStorage(storageSongs.filter(s=>s.eligible));
$('storage-stop').onclick=()=>{storageStop=true;storageControls();storageInfo('Stoppe nach dem aktuellen Song …');};
window.addEventListener('beforeunload',e=>{if(storageBusy){e.preventDefault();e.returnValue='';}});

async function cdnDiagnostic(action){
 const out=$('cdn-result'),btn=$('cdn-check'),test=$('cdn-test');
 btn.disabled=test.disabled=true;out.textContent='Gcore wird geprüft …';
 try{
  await ensureSession();if(!session?.access_token)throw Error('Bitte anmelden');
  const r=await fetch(API+'/functions/v1/psms-cdn-diagnostic',{method:'POST',headers:authHeads(),body:JSON.stringify({action,dropbox_url:action==='test'?$('cdn-test-url').value.trim():undefined})});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'HTTP '+r.status);
  out.textContent=JSON.stringify(data,null,2);
 }catch(e){out.textContent=e.message}finally{btn.disabled=test.disabled=false;}
}
$('cdn-check').onclick=()=>cdnDiagnostic('status');
$('cdn-test').onclick=()=>cdnDiagnostic('test');
