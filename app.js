/* MIDNIGHT RADIO — offline local audio, album catalogue and persistent favourites. */
const albums = [
  {name:'Hurry Up Tomorrow',year:2025,type:'Studio album',tracks:['Wake Me Up','Cry for Me','I Can’t Fucking Sing','São Paulo','Until We’re Skin & Bones','Baptized in Fear','Open Hearts','Opening Night','Reflections Laughing','Enjoy the Show','Given Up on Me','I Can’t Wait to Get There','Timeless','Niagara Falls','Take Me Back to LA','Big Sleep','Give Me Mercy','Drive','The Abyss','Red Terror','Without a Warning','Hurry Up Tomorrow']},
  {name:'Dawn FM',year:2022,type:'Studio album',tracks:['Dawn FM','Gasoline','How Do I Make You Love Me?','Take My Breath','Sacrifice','A Tale by Quincy','Out of Time','Here We Go… Again','Best Friends','Is There Someone Else?','Starry Eyes','Every Angel Is Terrifying','Don’t Break My Heart','I Heard You’re Married','Less Than Zero','Phantom Regret by Jim']},
  {name:'After Hours',year:2020,type:'Studio album',tracks:['Alone Again','Too Late','Hardest to Love','Scared to Live','Snowchild','Escape from LA','Heartless','Faith','Blinding Lights','In Your Eyes','Save Your Tears','Repeat After Me (Interlude)','After Hours','Until I Bleed Out']},
  {name:'After Hours (Deluxe)',year:2020,type:'Deluxe edition',tracks:['Nothing Compares','Missed You','Final Lullaby']},
  {name:'After Hours (Remixes)',year:2020,type:'Remixes',tracks:['Heartless (Remix)','Blinding Lights (Chromatics Remix)','Save Your Tears (OPN Remix)','Heartless (Vapor Wave Remix)','After Hours (The Blaze Remix)','Scared to Live (SNL Live)']},
  {name:'My Dear Melancholy,',year:2018,type:'EP',tracks:['Call Out My Name','Try Me','Wasted Times','I Was Never There','Hurt You','Privilege','Call Out My Name (A Cappella)']},
  {name:'Starboy',year:2016,type:'Studio album',tracks:['Starboy','Party Monster','False Alarm','Reminder','Rockin’','Secrets','True Colors','Stargirl Interlude','Sidewalks','Six Feet Under','Love to Lay','A Lonely Night','Attention','Ordinary Life','Nothing Without You','All I Know','Die for You','I Feel It Coming']},
  {name:'Beauty Behind the Madness',year:2015,type:'Studio album',tracks:['Real Life','Losers','Tell Your Friends','Often','The Hills','Acquainted','Can’t Feel My Face','Shameless','Earned It','In the Night','As You Are','Dark Times','Prisoner','Angel']},
  {name:'Kiss Land',year:2013,type:'Studio album',tracks:['Professional','The Town','Adaptation','Love in the Sky','Belong to the World','Live For','Wanderlust','Wanderlust (2nd file)','Kiss Land','Pretty','Tears in the Rain','Odd Look']},
  {name:'Echoes of Silence',year:2011,type:'Mixtape',tracks:['D.D.','Montreal','Outside','XO / The Host','Initiation','Same Old Song','The Fall','Next','Echoes of Silence','Till Dawn (Here Comes the Sun)']},
  {name:'Thursday',year:2011,type:'Mixtape',tracks:['Lonely Star','Life of the Party','Thursday','The Zone','The Birds Part 1','The Birds Part 2','Gone','Rolling Stone','Heaven or Las Vegas','Valerie']},
  {name:'House of Balloons',year:2011,type:'Mixtape',tracks:['High for This','What You Need','House of Balloons / Glass Table Girls','The Morning','Wicked Games','The Party & The After Party','Coming Down','Loft Music','The Knowing','Twenty Eight']}
];
// Offline-first local audio player. Put legally obtained audio files in /audio (see README).
let tracks = albums.flatMap(album => album.tracks.map(title => ({
  title, album:album.name, year:album.year,
  artist: title==='I Feel It Coming'||title==='Starboy'?'The Weeknd · Daft Punk':'The Weeknd'
})));
// The library holds two files called Wanderlust: the second one gets its own row.
tracks.forEach(t=>{if(t.title.endsWith(' (2nd file)')){t.baseTitle=t.title.replace(' (2nd file)','');t.dup=true}});
const EXTRA_KEYS={'Scared to Live (SNL Live)':['Scared To Live - SNL Live - Live']};
const STORAGE_KEY='midnight-radio-favorites-v1';
const AUDIO_DIRECTORY='audio/mp3/';
let favorites=loadFavorites(), current=0, playing=false, shuffle=false, repeat=false, timer=null, toastTimer;
let seeking=false, blobUrl=null, trackToken=0;
const $=id=>document.getElementById(id);
const audio=$('localAudio');
function loadFavorites(){try{return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'))}catch{return new Set()}}
function saveFavorites(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify([...favorites]))}catch{notify('Could not save favorites in this browser.')}}
function keyFor(t){return `${t.album}::${t.title}`}
function migrateFavorites(){
  const keys=new Set(tracks.map(keyFor));
  [...favorites].forEach(k=>{if(keys.has(k))return;const t=tracks.find(x=>x.title===k.slice(k.indexOf('::')+2));if(t){favorites.delete(k);favorites.add(keyFor(t));saveFavorites()}});
}
function audioPath(t){return t.file?AUDIO_DIRECTORY+t.file.split('/').map(encodeURIComponent).join('/'):null}
async function discoverAudio(){
  let names=[];
  try{
    const r=await fetch(AUDIO_DIRECTORY+'manifest.json',{cache:'no-store'});
    if(!r.ok)throw new Error(`Audio manifest request failed (${r.status})`);
    const manifest=await r.json();
    if(!Array.isArray(manifest)||manifest.some(n=>typeof n!=='string'||n.includes('/')||n.includes('\\')||!AudioMatch.AUDIO_RE.test(n)))throw new Error('Audio manifest contains invalid filenames');
    names=manifest;
  }catch(error){
    console.error('Could not load MP3 compatibility files:',error);
    notify('Could not load compatible audio. Run python prepare_mp3.py and refresh.');
    return;
  }
  const catalogueTrackCount=tracks.length;
  const {matched,extras}=AudioMatch.matchFiles(tracks,names,EXTRA_KEYS);
  matched.forEach((p,i)=>{tracks[i].file=p.file;tracks[i].artist=p.artist});
  window.audioReport={found:names.length,matched:matched.size,missing:tracks.filter((t,i)=>!matched.has(i)).map(t=>t.album+' — '+t.title),extras:extras.map(e=>e.file)};
  // a second file with the same title goes to the duplicate slot; anything else is added at the end
  const leftovers=[];
  extras.forEach(e=>{const t=tracks.find(x=>x.dup&&!x.file&&AudioMatch.normKey(x.baseTitle)===e.key);if(t){t.file=e.file;t.artist=e.artist}else leftovers.push(e)});
  if(leftovers.length){
    leftovers.forEach(e=>{const segs=e.file.replace(AudioMatch.AUDIO_RE,'').split(' - ');if(segs.length>1)segs.pop();tracks.push({title:segs.join(' - '),album:'Other files in the audio folder',year:'—',artist:e.artist,file:e.file})});
    albums.push({name:'Other files in the audio folder',year:'—',type:'Extra',tracks:leftovers.map(e=>tracks.find(t=>t.file===e.file).title)});
  }
  window.audioReport.missing=tracks.slice(0,catalogueTrackCount).filter(t=>!t.file).map(t=>t.album+' — '+t.title);
  window.audioReport.matched=catalogueTrackCount-window.audioReport.missing.length;
  window.audioReport.extras=leftovers.map(e=>e.file);
  if(names.length)console.info('[audio]',window.audioReport);
  renderLibrary();updateTrackUI();Covers.load(tracks,showCover);
  if(!names.length)notify('No audio files found in the audio folder yet.');
  else if(window.audioReport.missing.length)notify(`${window.audioReport.matched} songs ready · ${window.audioReport.missing.length} not found in audio folder`);
}
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function fmt(value){if(!Number.isFinite(value))return '0:00';return `${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function songRow(t,i){
  const liked=favorites.has(keyFor(t)),title=escapeHtml(t.title),artist=escapeHtml(t.artist);
  return `<div class="track${i===current?' active':''}" data-index="${i}" role="group" aria-label="${title} by ${artist}">
    <span class="track-no" aria-hidden="true">${i===current&&playing?'♫':i+1}</span>
    <button class="track-select" type="button" aria-label="Play ${title} by ${artist}"><span class="track-title"><span class="thumb thumb-${['one','two','three','four','five'][i%5]}">${t.cover?`<img src="${t.cover}" alt="">`:'✦'}</span><span><b>${title}</b><small>${artist}</small></span></span></button>
    <span class="artist">${escapeHtml(t.album)}</span>
    <span class="duration">${i===current&&playing?'Playing':(t.file||t.localUrl?'Ready':'Missing')}</span>
    <span class="track-actions"><span class="track-play" aria-hidden="true">${i===current&&playing?'Ⅱ':'▶'}</span><button class="song-heart${liked?' liked':''}" data-fav="${i}" type="button" aria-label="${liked?'Remove':'Add'} ${title} ${liked?'from':'to'} favorites" aria-pressed="${liked}">${liked?'♥':'♡'}</button></span>
  </div>`;
}
function renderLibrary(){const list=$('trackList');let html='',index=0;albums.forEach(album=>{html+=`<div class="album-heading" data-album="${escapeHtml(album.name)}"><img class="album-art" src="assets/album-placeholder.svg" alt="${escapeHtml(album.name)} cover"><div><span class="eyebrow">${album.type.toUpperCase()} · ${album.year}</span><h3>${escapeHtml(album.name)}</h3></div><span>${album.tracks.length} tracks</span></div>`;album.tracks.forEach(()=>{html+=songRow(tracks[index],index);index++})});list.innerHTML=html;renderFavorites()}
function renderFavorites(){const host=$('favoritesList');if(!host)return;const items=tracks.map((t,i)=>({t,i})).filter(x=>favorites.has(keyFor(x.t)));$('favoriteCount').textContent=items.length;host.innerHTML=items.length?items.map(({t,i})=>songRow(t,i)).join(''):'<p class="empty-favorites">Your favorites will appear here. Tap the ♡ beside any song to keep it close.</p>'}
function updateTrackUI(){document.querySelectorAll('.track').forEach(el=>{const i=Number(el.dataset.index);el.classList.toggle('active',i===current);const n=el.querySelector('.track-no');if(n)n.textContent=i===current&&playing?'♫':String(i+1);const p=el.querySelector('.track-play');if(p)p.textContent=i===current&&playing?'Ⅱ':'▶';const d=el.querySelector('.duration');if(d)d.textContent=i===current&&playing?'Playing':(tracks[i].file||tracks[i].localUrl?'Ready':'Missing')});const liked=favorites.has(keyFor(tracks[current]));['likeBtn','cardLike','playerLike'].forEach(id=>{const b=$(id);b.classList.toggle('liked',liked);b.textContent=liked?'♥':'♡'});$('nowTitle').textContent=tracks[current].title;$('nowArtist').textContent=tracks[current].artist;updateNowCover();$('playPause').textContent=playing?'Ⅱ':'▶';$('heroPlay').querySelector('span:last-child').textContent=playing?'Pause':'Play';$('cardPlay').querySelector('span:last-child').textContent=playing?'Pause':'Play'}
function updateNowCover(){const src=tracks[current].cover||'assets/album-placeholder.svg';const img=$('nowCover');if(img.getAttribute('src')!==src)img.src=src;const collection=$('collectionCover');if(collection&&collection.getAttribute('src')!==src)collection.src=src}
function showCover(i){
  const t=tracks[i]; if(!t?.cover)return;
  const apply=(el)=>{if(el.dataset.coverApplied===t.cover)return;const img=new Image();img.alt='';img.src=t.cover;img.onload=()=>{el.replaceChildren(img);el.dataset.coverApplied=t.cover};};
  document.querySelectorAll(`.track[data-index="${i}"] .thumb`).forEach(apply);
  document.querySelectorAll('.album-heading').forEach(el=>{if(el.dataset.album===t.album){const img=el.querySelector('.album-art');if(img&&img.src!==t.cover)img.src=t.cover}});
  if(i===current)updateNowCover();
}
function toggleFavorite(index){const t=tracks[index],key=keyFor(t);if(favorites.has(key)){favorites.delete(key);notify('Removed from your favorites')}else{favorites.add(key);notify('Added to your favorites ♡')}saveFavorites();renderLibrary();updateTrackUI()}
function playIndex(index){current=(index+tracks.length)%tracks.length;const t=tracks[current];trackToken++;if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}audio.pause();const src=audioPath(t);if(!src){playing=false;updateTrackUI();notify(`“${t.title}” isn’t in the compatible audio folder.`);return}audio.src=src;audio.load();audio.play().then(()=>{playing=true;updateTrackUI()}).catch(error=>{console.error(`Audio playback failed for “${t.title}”:`,error);playing=false;updateTrackUI();notify(`Couldn’t play “${t.title}”. Check browser audio support or the MP3 copy.`)});updateTrackUI()}
function togglePlay(){if(playing){audio.pause();return}if(!audio.src||audio.src.endsWith('/'))playIndex(current);else audio.play().catch(error=>{console.error(`Audio playback failed for “${tracks[current].title}”:`,error);notify(`Couldn’t play “${tracks[current].title}”. Check browser audio support.`)})}
function next(){playIndex(shuffle?Math.floor(Math.random()*tracks.length):(current+1)%tracks.length)}

// ---- Seeking -------------------------------------------------------------
// Browsers can only jump inside a song when the server supports HTTP Range requests (serve.py does; plain
// `python -m http.server` and some others don't, and then the song restarts from 0:00). If the target is not
// seekable we load the current song fully into memory (one song at a time) and jump there instead.
function canSeekTo(t){const r=audio.seekable;for(let i=0;i<r.length;i++)if(t>=r.start(i)&&t<=r.end(i)+0.25)return true;return false}
async function loadWholeFileAndSeek(target){
  const token=trackToken,wasPlaying=!audio.paused,src=audio.currentSrc;
  try{
    const blob=await (await fetch(src)).blob();
    if(token!==trackToken)return;                       // user changed song meanwhile
    const url=URL.createObjectURL(blob);if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=url;
    audio.addEventListener('loadedmetadata',()=>{audio.currentTime=Math.min(target,Math.max(0,audio.duration-0.25));if(wasPlaying)audio.play().catch(()=>{})},{once:true});
    audio.src=url;audio.load();
  }catch{notify('Couldn’t jump inside this song.')}
}
function seekTo(target){
  if(!Number.isFinite(target))return;
  if(canSeekTo(target)){
    audio.currentTime=target;
    const token=trackToken;
    setTimeout(()=>{ if(token===trackToken&&Math.abs(audio.currentTime-target)>3&&target>3)loadWholeFileAndSeek(target) },500); // snapped back? fall back
  }else loadWholeFileAndSeek(target);
}
function startProgress(){clearInterval(timer);timer=setInterval(()=>{const now=audio.currentTime||0,duration=audio.duration||0;if(seeking)return;$('progress').value=duration?now/duration*100:0;$('currentTime').textContent=fmt(now);$('totalTime').textContent=fmt(duration)},300)}
audio.addEventListener('play',()=>{playing=true;updateTrackUI()});audio.addEventListener('pause',()=>{playing=false;updateTrackUI()});audio.addEventListener('ended',()=>{if(repeat){audio.currentTime=0;audio.play()}else next()});audio.addEventListener('error',()=>{playing=false;updateTrackUI()});audio.addEventListener('loadedmetadata',()=>{$('totalTime').textContent=fmt(audio.duration)});startProgress();
const savedVolume=Number(localStorage.getItem('midnight-radio-volume')??0.85);audio.volume=Math.min(1,Math.max(0,savedVolume));$('volumeControl').value=audio.volume;
$('volumeControl').addEventListener('input',e=>{audio.volume=Number(e.target.value);try{localStorage.setItem('midnight-radio-volume',String(audio.volume))}catch{}});
['heroPlay','cardPlay','playPause'].forEach(id=>$(id).addEventListener('click',togglePlay));$('nextBtn').addEventListener('click',next);$('prevBtn').addEventListener('click',()=>playIndex((current+tracks.length-1)%tracks.length));
['shuffleBtn','shuffleBottom'].forEach(id=>$(id).addEventListener('click',()=>{shuffle=!shuffle;notify(shuffle?'Shuffle is on':'Shuffle is off')}));$('repeatBtn').addEventListener('click',()=>{repeat=!repeat;notify(repeat?'Repeat is on':'Repeat is off')});
$('trackList').addEventListener('click',e=>{const heart=e.target.closest('[data-fav]');if(heart){e.stopPropagation();toggleFavorite(Number(heart.dataset.fav));return}const row=e.target.closest('[data-index]');if(row)playIndex(Number(row.dataset.index))});$('favoritesList')?.addEventListener('click',e=>{const heart=e.target.closest('[data-fav]');if(heart){e.stopPropagation();toggleFavorite(Number(heart.dataset.fav));return}const row=e.target.closest('[data-index]');if(row)playIndex(Number(row.dataset.index))});
['likeBtn','cardLike','playerLike'].forEach(id=>$(id).addEventListener('click',()=>toggleFavorite(current)));const prog=$('progress');prog.step='0.01';
['pointerdown','touchstart','mousedown'].forEach(ev=>prog.addEventListener(ev,()=>{seeking=true},{passive:true}));
prog.addEventListener('input',e=>{seeking=true;const d=audio.duration;if(Number.isFinite(d))$('currentTime').textContent=fmt(Number(e.target.value)/100*d)});
prog.addEventListener('change',e=>{const d=audio.duration;seeking=false;if(Number.isFinite(d)&&d>0)seekTo(Number(e.target.value)/100*d)});
['pointerup','touchend','mouseup','blur'].forEach(ev=>prog.addEventListener(ev,()=>setTimeout(()=>{seeking=false},50)));
const modal=$('messageModal');let modalOpener=null;
function openMessage(){modalOpener=document.activeElement;modal.classList.add('open');modal.setAttribute('aria-hidden','false');$('closeModal').focus()}
function closeMessage(){modal.classList.remove('open');modal.setAttribute('aria-hidden','true');if(modalOpener?.isConnected)modalOpener.focus();modalOpener=null}
['messageNav','topMessage','fullMessage'].forEach(id=>$(id).addEventListener('click',openMessage));$('closeModal').addEventListener('click',closeMessage);modal.addEventListener('click',e=>{if(e.target===modal)closeMessage()});modal.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null);if(!focusable.length){e.preventDefault();return}const first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.classList.contains('open'))closeMessage()});
migrateFavorites();renderLibrary();updateTrackUI();Covers.load(tracks,showCover);discoverAudio();
