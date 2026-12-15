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
const VOLUME_STORAGE_KEY='midnight-radio-volume';
const AUDIO_DIRECTORY='audio/mp3/';
let favorites, current=0, playing=false, buffering=false, playbackError=false, shuffle=false, repeat=false, toastTimer;
let seeking=false, pendingSeekRatio=null, queuedSeekTarget=null, seekFrame=0, progressFrame=0, lastSeekCommitRatio=null, lastSeekCommitTime=0, trackToken=0, lastProgressSecond=-1, lastTrackUIIndex=-1, trackRowsInitialized=false;
const tracksByAlbum=new Map(), trackElementsByIndex=new Map(), favoriteElementsByIndex=new Map(), albumHeadingsByName=new Map();
const $=id=>document.getElementById(id);
const audio=$('localAudio');
const progress=$('progress');
const requestFrame=window.requestAnimationFrame?window.requestAnimationFrame.bind(window):callback=>window.setTimeout(()=>callback(performance.now()),16);
const cancelFrame=window.cancelAnimationFrame?window.cancelAnimationFrame.bind(window):window.clearTimeout.bind(window);
let storageWarningShown=false, activeTrackKey=null;
function reportStorageFailure(action,error){
  console.warn(`Could not ${action}:`,error);
  if(storageWarningShown)return;
  storageWarningShown=true;
  notify('Browser storage is unavailable; favorites and volume may not persist.');
}
favorites=loadFavorites();
function loadFavorites(){
  try{return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'))}
  catch(error){reportStorageFailure('load favorites',error);return new Set()}
}
function saveFavorites(){
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify([...favorites]))}
  catch(error){reportStorageFailure('save favorites',error)}
}
function loadVolume(){
  try{
    const stored=localStorage.getItem(VOLUME_STORAGE_KEY);
    if(stored===null)return .85;
    if(!stored.trim())throw new TypeError('Saved volume must not be empty');
    const volume=Number(stored);
    if(Number.isFinite(volume))return Math.min(1,Math.max(0,volume));
    throw new TypeError('Saved volume must be a finite number');
  }catch(error){reportStorageFailure('load volume',error);return .85}
}
function saveVolume(volume){
  try{localStorage.setItem(VOLUME_STORAGE_KEY,String(volume))}
  catch(error){reportStorageFailure('save volume',error)}
}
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
  if(leftovers.length){
    indexTracksByAlbum();
    renderLibrary();
    Covers.load(tracks,showCover);
  }
  trackRowsInitialized=false;
  updateTrackUI();
  if(!names.length)notify('No audio files found in the audio folder yet.');
  else if(window.audioReport.missing.length)notify(`${window.audioReport.matched} songs ready · ${window.audioReport.missing.length} not found in audio folder`);
}
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function fmt(value){if(!Number.isFinite(value))return '0:00';return `${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function imageAttributes(small,large,sizes,width,height,smallWidth,largeWidth){
  if(!small)return '';
  const src=escapeHtml(small),largeSrc=escapeHtml(large||small);
  const srcset=large&&large!==small?` srcset="${src} ${smallWidth||100}w, ${largeSrc} ${largeWidth||300}w" sizes="${sizes}"`:'';
  return `src="${src}"${srcset} width="${width}" height="${height}"`;
}
function songRow(t,i){
  const liked=favorites.has(keyFor(t)),title=escapeHtml(t.title),artist=escapeHtml(t.artist);
  return `<div class="track${i===current?' active':''}" data-index="${i}" data-album="${escapeHtml(t.album)}" role="group" aria-label="${title} by ${artist}">
    <span class="track-no" aria-hidden="true">${i===current&&playing?'♫':i+1}</span>
    <button class="track-select" type="button" aria-label="Play ${title} by ${artist}"><span class="track-title"><span class="thumb thumb-${['one','two','three','four','five'][i%5]}">${t.cover?`<img ${imageAttributes(t.cover,t.coverLarge,'44px',42,42,t.coverWidth,t.coverLargeWidth)} alt="" loading="lazy" decoding="async">`:'✦'}</span><span><b>${title}</b><small>${artist}</small></span></span></button>
    <span class="artist">${escapeHtml(t.album)}</span>
    <span class="duration">${trackStatus(i)}</span>
    <span class="track-actions"><span class="track-play" aria-hidden="true">${i===current&&playing?'Ⅱ':'▶'}</span><button class="song-heart${liked?' liked':''}" data-fav="${i}" type="button" aria-label="${liked?'Remove':'Add'} ${title} ${liked?'from':'to'} favorites" aria-pressed="${liked}">${liked?'♥':'♡'}</button></span>
  </div>`;
}
function indexTracksByAlbum(){
  tracksByAlbum.clear();
  tracks.forEach((track,index)=>{
    if(!tracksByAlbum.has(track.album))tracksByAlbum.set(track.album,[]);
    tracksByAlbum.get(track.album).push(index);
  });
}
function indexLibraryElements(){
  trackElementsByIndex.clear();
  albumHeadingsByName.clear();
  document.querySelectorAll('#trackList .track[data-index]').forEach(row=>trackElementsByIndex.set(Number(row.dataset.index),row));
  document.querySelectorAll('.album-heading[data-album]').forEach(heading=>albumHeadingsByName.set(heading.dataset.album,heading));
}
function renderLibrary(){
  const list=$('trackList');let html='',index=0;
  albums.forEach(album=>{
    html+=`<div class="album-heading" data-album="${escapeHtml(album.name)}"><img class="album-art" src="assets/album-placeholder.svg" alt="${escapeHtml(album.name)} cover" width="54" height="54" loading="lazy" decoding="async"><div><span class="eyebrow">${album.type.toUpperCase()} · ${album.year}</span><h3>${escapeHtml(album.name)}</h3></div><span>${album.tracks.length} tracks</span></div>`;
    album.tracks.forEach(()=>{html+=songRow(tracks[index],index);index++});
  });
  list.innerHTML=html;
  indexLibraryElements();
  renderFavorites();
}
function renderFavorites(){
  const host=$('favoritesList');if(!host)return;
  const items=tracks.map((t,i)=>({t,i})).filter(x=>favorites.has(keyFor(x.t)));
  $('favoriteCount').textContent=items.length;
  host.innerHTML=items.length?items.map(({t,i})=>songRow(t,i)).join(''):'<p class="empty-favorites">Your favorites will appear here. Tap the ♡ beside any song to keep it close.</p>';
  favoriteElementsByIndex.clear();
  host.querySelectorAll('.track[data-index]').forEach(row=>favoriteElementsByIndex.set(Number(row.dataset.index),row));
}
function trackStatus(index){
  if(index===current){
    if(playbackError)return 'Unavailable';
    if(buffering)return 'Loading';
    if(playing)return 'Playing';
  }
  return tracks[index].file||tracks[index].localUrl?'Ready':'Missing';
}
function updateTrackRow(el){
  const i=Number(el.dataset.index),active=i===current;
  el.classList.toggle('active',active);
  const number=el.querySelector('.track-no');
  if(number)number.textContent=active&&playing?'♫':String(i+1);
  const play=el.querySelector('.track-play');
  if(play)play.textContent=active&&playing?'Ⅱ':'▶';
  const duration=el.querySelector('.duration');
  if(duration)duration.textContent=trackStatus(i);
}
function updateTrackRows(index){
  if(index<0)return;
  const mainRow=trackElementsByIndex.get(index),favoriteRow=favoriteElementsByIndex.get(index);
  if(mainRow)updateTrackRow(mainRow);
  if(favoriteRow)updateTrackRow(favoriteRow);
}
function updateTrackUI(){
  if(!trackRowsInitialized){
    document.querySelectorAll('.track[data-index]').forEach(updateTrackRow);
    trackRowsInitialized=true;
  }else{
    updateTrackRows(lastTrackUIIndex);
    if(current!==lastTrackUIIndex)updateTrackRows(current);
  }
  lastTrackUIIndex=current;
  const liked=favorites.has(keyFor(tracks[current]));
  ['likeBtn','cardLike','playerLike'].forEach(id=>{
    const b=$(id);
    b.classList.toggle('liked',liked);
    b.textContent=liked?'♥':'♡';
    b.setAttribute('aria-pressed',String(liked));
  });
  $('nowTitle').textContent=tracks[current].title;
  $('nowArtist').textContent=tracks[current].artist;
  updateNowCover();
  $('playPause').textContent=playing?'Ⅱ':'▶';
  $('playPause').setAttribute('aria-label',playing?'Pause':'Play');
  $('heroPlay').querySelector('span:last-child').textContent=playing?'Pause':'Play';
  $('heroPlay').setAttribute('aria-label',playing?'Pause selected song':'Play selected song');
  $('cardPlay').querySelector('span:last-child').textContent=playing?'Pause':'Play';
  $('cardPlay').setAttribute('aria-label',playing?'Pause selected song':'Play selected song');
}
function setResponsiveImage(img,small,large,sizes,width,height,smallWidth,largeWidth){
  const src=small||'assets/album-placeholder.svg',high=large||src;
  const srcset=high!==src?`${src} ${smallWidth||100}w, ${high} ${largeWidth||300}w`:'';
  if(img.getAttribute('src')===src&&img.getAttribute('srcset')===(srcset||null))return;
  img.width=width;img.height=height;
  img.sizes=sizes;
  if(srcset)img.srcset=srcset;else img.removeAttribute('srcset');
  img.src=src;
}
function updateNowCover(){
  const track=tracks[current],small=track.cover||'assets/album-placeholder.svg',large=track.coverLarge||small;
  setResponsiveImage($('nowCover'),small,large,'(max-width: 600px) 43px, 56px',56,56,track.coverWidth,track.coverLargeWidth);
  setResponsiveImage($('collectionCover'),small,large,'(max-width: 600px) 92px, 150px',150,150,track.coverWidth,track.coverLargeWidth);
}
function showCover(albumName,small,large,smallWidth,largeWidth){
  if(!small)return;
  const indices=tracksByAlbum.get(albumName)||[];
  indices.forEach(index=>{
    const track=tracks[index];
    track.cover=small;track.coverLarge=large||small;
    track.coverWidth=smallWidth;track.coverLargeWidth=largeWidth;
    [trackElementsByIndex.get(index),favoriteElementsByIndex.get(index)].forEach(row=>{
      if(!row)return;
      const thumb=row.querySelector('.thumb');
      if(!thumb||thumb.dataset.coverApplied===small)return;
      const img=document.createElement('img');
      img.alt='';img.loading='lazy';img.decoding='async';
      img.addEventListener('error',()=>{if(thumb.contains(img)){thumb.textContent='✦';delete thumb.dataset.coverApplied}},{once:true});
      thumb.dataset.coverApplied=small;
      thumb.replaceChildren(img);
      setResponsiveImage(img,small,large,'44px',42,42,smallWidth,largeWidth);
    });
  });
  const heading=albumHeadingsByName.get(albumName),cover=heading&&heading.querySelector('.album-art');
  if(cover)setResponsiveImage(cover,small,large,'54px',54,54,smallWidth,largeWidth);
  if(tracks[current].album===albumName)updateNowCover();
}
function toggleFavorite(index){
  const t=tracks[index],key=keyFor(t),liked=!favorites.has(key);
  if(liked)favorites.add(key);else favorites.delete(key);
  saveFavorites();
  document.querySelectorAll(`.song-heart[data-fav="${index}"]`).forEach(button=>{
    button.classList.toggle('liked',liked);
    button.setAttribute('aria-pressed',String(liked));
    button.setAttribute('aria-label',`${liked?'Remove':'Add'} ${t.title} ${liked?'from':'to'} favorites`);
    button.textContent=liked?'♥':'♡';
  });
  notify(liked?'Added to your favorites ♡':'Removed from your favorites');
  renderFavorites();
  updateTrackUI();
}
function playIndex(index){
  current=(index+tracks.length)%tracks.length;
  const t=tracks[current],token=++trackToken,src=audioPath(t);
  if(seekFrame){cancelFrame(seekFrame);seekFrame=0}
  queuedSeekTarget=null;
  pendingSeekRatio=null;
  seeking=false;
  lastSeekCommitRatio=null;
  progress.value='0';
  lastProgressSecond=-1;
  $('currentTime').textContent='0:00';
  $('totalTime').textContent='0:00';
  audio.pause();
  playbackError=false;
  buffering=Boolean(src);
  if(!src){
    activeTrackKey=null;
    audio.removeAttribute('src');
    audio.load();
    playing=false;
    buffering=false;
    updateTrackUI();
    notify(`“${t.title}” isn’t in the compatible audio folder.`);
    return;
  }
  activeTrackKey=keyFor(t);
  audio.src=src;
  audio.load();
  audio.play().then(()=>{
    if(token!==trackToken)return;
    playing=!audio.paused;
    buffering=false;
    updateTrackUI();
  }).catch(error=>handlePlaybackFailure(error,t,token));
  updateTrackUI();
}
function handlePlaybackFailure(error,t,token){
  if(token!==trackToken||error.name==='AbortError')return;
  console.error(`Audio playback failed for “${t.title}”:`,error);
  playing=false;
  buffering=false;
  playbackError=Boolean(audio.error);
  updateTrackUI();
  if(error.name==='NotAllowedError')notify('Tap Play to start audio in this browser.');
  else if(!audio.error)notify(`Couldn’t play “${t.title}”. Check browser audio support or the MP3 copy.`);
}
function togglePlay(){
  if(!audio.paused){audio.pause();return}
  const t=tracks[current];
  if(activeTrackKey!==keyFor(t)){playIndex(current);return}
  const token=trackToken;
  audio.play().then(()=>{
    if(token!==trackToken)return;
    playing=!audio.paused;
    buffering=false;
    playbackError=false;
    updateTrackUI();
  }).catch(error=>handlePlaybackFailure(error,t,token));
}
function next(){playIndex(shuffle?Math.floor(Math.random()*tracks.length):(current+1)%tracks.length)}

// ---- Seeking -------------------------------------------------------------
function seekRatio(){return Math.max(0,Math.min(1,Number(progress.value)/100))}
function previewSeek(){
  seeking=true;
  const duration=audio.duration;
  if(Number.isFinite(duration)&&duration>0)$('currentTime').textContent=fmt(seekRatio()*duration);
}
function seekToRatio(ratio){
  if(!Number.isFinite(ratio))return;
  ratio=Math.max(0,Math.min(1,ratio));
  const duration=audio.duration;
  if(!Number.isFinite(duration)||duration<=0){pendingSeekRatio=ratio;return}
  pendingSeekRatio=null;
  queuedSeekTarget=Math.min(ratio*duration,Math.max(0,duration-0.05));
  const token=trackToken;
  if(seekFrame)cancelFrame(seekFrame);
  seekFrame=requestFrame(()=>{
    seekFrame=0;
    const target=queuedSeekTarget;
    queuedSeekTarget=null;
    if(token!==trackToken||!Number.isFinite(target))return;
    if(!audio.seeking&&Math.abs(audio.currentTime-target)<0.05)return;
    try{audio.currentTime=target}
    catch(error){
      console.error('Could not seek within the current audio track:',error);
      notify('Couldn’t jump inside this song.');
    }
  });
}
function commitSeek(){
  if(!seeking)return;
  const ratio=seekRatio(),now=performance.now();
  seeking=false;
  if(lastSeekCommitRatio!==null&&Math.abs(ratio-lastSeekCommitRatio)<0.0001&&now-lastSeekCommitTime<100)return;
  lastSeekCommitRatio=ratio;
  lastSeekCommitTime=now;
  const duration=audio.duration;
  if(Number.isFinite(duration)&&duration>0)$('currentTime').textContent=fmt(ratio*duration);
  seekToRatio(ratio);
}
function renderProgress(){
  const duration=audio.duration,now=Number.isFinite(audio.currentTime)?audio.currentTime:0;
  if(!seeking&&Number.isFinite(duration)&&duration>0)progress.value=String(now/duration*100);
  if(!seeking){
    const second=Math.floor(now);
    if(second!==lastProgressSecond){
      $('currentTime').textContent=fmt(now);
      lastProgressSecond=second;
    }
  }
  if(Number.isFinite(duration)&&duration>0)$('totalTime').textContent=fmt(duration);
}
function progressLoop(){
  progressFrame=0;
  renderProgress();
  if(!audio.paused&&!document.hidden&&!buffering)progressFrame=requestFrame(progressLoop);
}
function startProgress(){
  if(!progressFrame&&!audio.paused&&!document.hidden&&!buffering)progressFrame=requestFrame(progressLoop);
}
function stopProgress(){
  if(progressFrame){cancelFrame(progressFrame);progressFrame=0}
  renderProgress();
}
audio.addEventListener('loadstart',()=>{buffering=true;playbackError=false;stopProgress();updateTrackUI()});
audio.addEventListener('play',()=>{playing=true;updateTrackUI();startProgress()});
audio.addEventListener('playing',()=>{playing=true;buffering=false;playbackError=false;updateTrackUI();startProgress()});
audio.addEventListener('waiting',()=>{buffering=true;stopProgress();updateTrackUI()});
audio.addEventListener('canplay',()=>{buffering=false;updateTrackUI();startProgress()});
audio.addEventListener('pause',()=>{playing=false;buffering=false;stopProgress();updateTrackUI()});
audio.addEventListener('seeked',()=>{renderProgress();startProgress()});
audio.addEventListener('timeupdate',()=>{if(!progressFrame)renderProgress()});
audio.addEventListener('ended',()=>{
  playing=false;
  if(repeat){
    audio.currentTime=0;
    const t=tracks[current],token=trackToken;
    audio.play().catch(error=>handlePlaybackFailure(error,t,token));
  }else next();
});
audio.addEventListener('error',()=>{
  if(audio.error&&audio.error.code===1)return;
  playing=false;
  buffering=false;
  playbackError=true;
  updateTrackUI();
  console.error(`Audio failed to load for “${tracks[current].title}”:`,audio.error);
  notify(`Couldn’t load “${tracks[current].title}”. Check the audio file or your connection.`);
});
audio.addEventListener('loadedmetadata',()=>{
  if(pendingSeekRatio!==null){
    const ratio=pendingSeekRatio;
    pendingSeekRatio=null;
    seekToRatio(ratio);
  }
  renderProgress();
});
function syncPlaybackState(){
  playing=!audio.paused;
  if(audio.paused)buffering=false;
  updateTrackUI();
  if(playing&&!buffering)startProgress();else stopProgress();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncPlaybackState()});
window.addEventListener('pageshow',syncPlaybackState);
renderProgress();
audio.volume=loadVolume();
$('volumeControl').value=audio.volume;
$('volumeControl').addEventListener('input',e=>{audio.volume=Number(e.target.value);saveVolume(audio.volume)});
['heroPlay','cardPlay','playPause'].forEach(id=>$(id).addEventListener('click',togglePlay));$('nextBtn').addEventListener('click',next);$('prevBtn').addEventListener('click',()=>playIndex((current+tracks.length-1)%tracks.length));
['shuffleBtn','shuffleBottom'].forEach(id=>$(id).addEventListener('click',()=>{shuffle=!shuffle;['shuffleBtn','shuffleBottom'].forEach(buttonId=>$(buttonId).setAttribute('aria-pressed',String(shuffle)));notify(shuffle?'Shuffle is on':'Shuffle is off')}));$('repeatBtn').addEventListener('click',()=>{repeat=!repeat;$('repeatBtn').setAttribute('aria-pressed',String(repeat));notify(repeat?'Repeat is on':'Repeat is off')});
$('trackList').addEventListener('click',e=>{const heart=e.target.closest('[data-fav]');if(heart){e.stopPropagation();toggleFavorite(Number(heart.dataset.fav));return}const row=e.target.closest('[data-index]');if(row)playIndex(Number(row.dataset.index))});$('favoritesList')?.addEventListener('click',e=>{const heart=e.target.closest('[data-fav]');if(heart){e.stopPropagation();toggleFavorite(Number(heart.dataset.fav));return}const row=e.target.closest('[data-index]');if(row)playIndex(Number(row.dataset.index))});
['likeBtn','cardLike','playerLike'].forEach(id=>$(id).addEventListener('click',()=>toggleFavorite(current)));
progress.step='0.01';
progress.addEventListener('pointerdown',()=>{seeking=true},{passive:true});
progress.addEventListener('input',previewSeek);
progress.addEventListener('change',commitSeek);
progress.addEventListener('pointerup',commitSeek);
progress.addEventListener('pointercancel',commitSeek);
progress.addEventListener('keyup',()=>{if(seeking)commitSeek()});
progress.addEventListener('blur',commitSeek);
const modal=$('messageModal'),closeModalButton=$('closeModal');
let modalOpener=null;
const modalBackground=[...document.body.children]
  .filter(element=>element!==modal&&element.tagName!=='SCRIPT')
  .map(element=>({element,inert:element.inert,ariaHidden:element.getAttribute('aria-hidden')}));
function setModalBackgroundHidden(hidden){
  modalBackground.forEach(state=>{
    if(hidden){
      state.element.inert=true;
      state.element.setAttribute('aria-hidden','true');
    }else{
      state.element.inert=state.inert;
      if(state.ariaHidden===null)state.element.removeAttribute('aria-hidden');
      else state.element.setAttribute('aria-hidden',state.ariaHidden);
    }
  });
}
function openMessage(event){
  if(modal.classList.contains('open'))return;
  modalOpener=event.currentTarget;
  modal.inert=false;
  modal.setAttribute('aria-hidden','false');
  modal.classList.add('open');
  closeModalButton.removeAttribute('tabindex');
  closeModalButton.focus();
  setModalBackgroundHidden(true);
}
function closeMessage(){
  if(!modal.classList.contains('open'))return;
  setModalBackgroundHidden(false);
  if(modalOpener?.isConnected)modalOpener.focus();
  else $('messageNav').focus();
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
  modal.inert=true;
  closeModalButton.tabIndex=-1;
  modalOpener=null;
}
['messageNav','topMessage','fullMessage'].forEach(id=>$(id).addEventListener('click',openMessage));
closeModalButton.addEventListener('click',closeMessage);
modal.addEventListener('click',e=>{if(e.target===modal)closeMessage()});
modal.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null);
  if(!focusable.length){e.preventDefault();return}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.classList.contains('open'))closeMessage()});
migrateFavorites();indexTracksByAlbum();renderLibrary();updateTrackUI();Covers.load(tracks,showCover);discoverAudio();
