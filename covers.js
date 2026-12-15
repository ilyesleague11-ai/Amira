/* Album artwork is resolved on demand; playback never waits for this module. */
(function(root){
  const CACHE_KEY='midnight-radio-cover-cache-v1';
  const CACHE_TTL=30*24*60*60*1000;
  const clean=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const cache=new Map();
  const requested=new Set();
  const lookupQueue=[];
  let activeLookups=0,localCoverManifestPromise,observer,activeCallback,activeHeadings=[],fallbackListeners=false;
  let persistentCache={};
  const aliases={'Other files in the audio folder':'After Hours'};
  const localCovers={
    'Echoes of Silence':{small:'assets/echoes-of-silence-cover-100.webp',large:'assets/echoes-of-silence-cover-300.webp'},
    'House of Balloons':{small:'assets/house-of-balloons-cover-100.webp',large:'assets/house-of-balloons-cover-300.webp'},
    'Thursday':{small:'assets/thursday-cover-v5-100.webp',large:'assets/thursday-cover-v5-300.webp'}
  };

  try{
    const stored=JSON.parse(root.localStorage.getItem(CACHE_KEY)||'{}');
    if(stored&&typeof stored==='object'&&!Array.isArray(stored))persistentCache=stored;
  }catch(error){
    console.warn('Could not read the artwork cache; artwork will load without persistence.',error);
  }

  function isSafeImageSource(source){
    return typeof source==='string'&&(
      source.startsWith('assets/')||
      source.startsWith('covers/')||
      /^https:\/\/is\d+-ssl\.mzstatic\.com\//i.test(source)
    );
  }
  function isValidArtwork(artwork){
    return artwork&&isSafeImageSource(artwork.small)&&isSafeImageSource(artwork.large);
  }
  function cachedArtwork(name){
    const entry=persistentCache[name];
    if(!entry||entry.expiresAt<Date.now()||!isValidArtwork(entry))return null;
    return {small:entry.small,large:entry.large,smallWidth:100,largeWidth:300};
  }
  function saveArtwork(name,artwork){
    persistentCache[name]={small:artwork.small,large:artwork.large,expiresAt:Date.now()+CACHE_TTL};
    try{root.localStorage.setItem(CACHE_KEY,JSON.stringify(persistentCache))}
    catch(error){console.warn('Could not persist the artwork cache; continuing without it.',error)}
  }
  function artworkAtSize(url,size){
    return url.replace(/\/\d+x\d+bb(?=\.)/i,`/${size}x${size}bb`);
  }
  function fetchWithTimeout(url,options,timeoutMs){
    const controller=typeof root.AbortController==='function'?new root.AbortController():null;
    let timer;
    const request=root.fetch(url,controller?{...options,signal:controller.signal}:options);
    const timeout=new Promise((resolve,reject)=>{
      timer=root.setTimeout(()=>{
        if(controller)controller.abort();
        reject(new Error(`Artwork request timed out after ${timeoutMs}ms`));
      },timeoutMs);
    });
    return Promise.race([request,timeout]).finally(()=>root.clearTimeout(timer));
  }
  function localCoverManifest(){
    if(!localCoverManifestPromise){
      localCoverManifestPromise=(async()=>{
        try{
          const response=await fetchWithTimeout('covers/manifest.json',{cache:'force-cache'},2500);
          if(response.status===404)return {};
          if(!response.ok)throw new Error(`Local cover manifest request failed (${response.status})`);
          const manifest=await response.json();
          if(!manifest||typeof manifest!=='object'||Array.isArray(manifest))throw new Error('Local cover manifest is invalid');
          return manifest;
        }catch(error){
          console.warn('Could not load local cover manifest; trying online artwork.',error);
          return {};
        }
      })();
    }
    return localCoverManifestPromise;
  }
  async function resolveArtwork(name){
    if(localCovers[name])return {...localCovers[name],smallWidth:100,largeWidth:300};
    const manifest=await localCoverManifest();
    const localFile=manifest[name];
    if(localFile&&typeof localFile==='object'&&
       /^[^/\\]+\.(?:jpe?g|png|webp)$/i.test(localFile.small||'')&&
       /^[^/\\]+\.(?:jpe?g|png|webp)$/i.test(localFile.large||'')){
      const small='covers/'+encodeURIComponent(localFile.small);
      const large='covers/'+encodeURIComponent(localFile.large);
      try{
        const responses=await Promise.all([
          fetchWithTimeout(small,{method:'HEAD',cache:'force-cache'},2500),
          fetchWithTimeout(large,{method:'HEAD',cache:'force-cache'},2500)
        ]);
        if(responses.every(response=>response.ok))return {small,large,smallWidth:100,largeWidth:300};
        console.warn(`Local artwork variants for "${name}" are incomplete; trying online artwork.`);
      }catch(error){
        console.warn(`Could not load local artwork variants for "${name}"; trying online artwork.`,error);
      }
    }else if(typeof localFile==='string'&&/^[^/\\]+\.(?:jpe?g|png|webp)$/i.test(localFile)){
      const localPath='covers/'+encodeURIComponent(localFile);
      try{
        const response=await fetchWithTimeout(localPath,{method:'HEAD',cache:'force-cache'},2500);
        if(response.ok)return {small:localPath,large:localPath,smallWidth:600,largeWidth:600};
        console.warn(`Local artwork for "${name}" returned HTTP ${response.status}; trying online artwork.`);
      }catch(error){
        console.warn(`Could not load local artwork for "${name}"; trying online artwork.`,error);
      }
    }else if(localFile!==undefined){
      console.warn(`Ignoring invalid local cover filename for "${name}".`);
    }
    const query=aliases[name]||name;
    const url='https://itunes.apple.com/search?term='+encodeURIComponent('The Weeknd '+query)+'&entity=album&limit=25';
    const response=await fetchWithTimeout(url,{mode:'cors'},4000);
    if(!response.ok)throw new Error(`Artwork lookup failed (${response.status})`);
    const data=await response.json();
    const target=clean(query);
    const results=(data.results||[]).filter(x=>x.artworkUrl100&&typeof x.collectionName==='string');
    const chosen=results.find(x=>clean(x.collectionName)===target)||
      results.find(x=>clean(x.collectionName).includes(target)||target.includes(clean(x.collectionName)));
    if(!chosen||!isSafeImageSource(chosen.artworkUrl100))return null;
    return {
      small:chosen.artworkUrl100,
      large:artworkAtSize(chosen.artworkUrl100,300),
      smallWidth:100,
      largeWidth:300
    };
  }
  function pumpLookupQueue(){
    while(activeLookups<2&&lookupQueue.length){
      const job=lookupQueue.shift();
      activeLookups++;
      resolveArtwork(job.name).then(artwork=>{
        if(artwork&&isValidArtwork(artwork))saveArtwork(job.name,artwork);
        job.resolve(artwork&&isValidArtwork(artwork)?artwork:null);
      }).catch(error=>{
        console.warn(`Artwork lookup failed for "${job.name}"; using the placeholder.`,error);
        job.resolve(null);
      }).finally(()=>{
        activeLookups--;
        pumpLookupQueue();
      });
    }
  }
  function albumCover(name){
    if(cache.has(name))return cache.get(name);
    const stored=cachedArtwork(name);
    if(stored){
      const promise=Promise.resolve(stored);
      cache.set(name,promise);
      return promise;
    }
    const promise=new Promise(resolve=>{
      lookupQueue.push({name,resolve});
      pumpLookupQueue();
    });
    cache.set(name,promise);
    return promise;
  }
  function requestCover(name){
    if(!name||requested.has(name))return;
    requested.add(name);
    albumCover(name).then(artwork=>{
      if(artwork&&activeCallback)activeCallback(name,artwork.small,artwork.large,artwork.smallWidth,artwork.largeWidth);
    });
  }
  function scanVisibleHeadings(){
    const limit=root.innerHeight;
    activeHeadings.forEach(heading=>{
      const rect=heading.getBoundingClientRect();
      if(rect.top<limit&&rect.bottom>-500)requestCover(heading.dataset.album);
    });
  }
  function load(tracks,onCover){
    activeCallback=onCover;
    const headings=[...root.document.querySelectorAll('.album-heading[data-album]')];
    activeHeadings=headings;
    if(observer)observer.disconnect();
    if(typeof root.IntersectionObserver==='function'){
      observer=new root.IntersectionObserver(entries=>{
        entries.forEach(entry=>{
          if(!entry.isIntersecting)return;
          observer.unobserve(entry.target);
          requestCover(entry.target.dataset.album);
        });
      },{rootMargin:'0px'});
      headings.forEach(heading=>observer.observe(heading));
    }else{
      if(!fallbackListeners){
        root.addEventListener('scroll',scanVisibleHeadings,{passive:true});
        root.addEventListener('resize',scanVisibleHeadings);
        fallbackListeners=true;
      }
      scanVisibleHeadings();
    }
  }
  const api={load,albumCover};
  if(typeof module!=='undefined')module.exports=api;else root.Covers=api;
})(typeof window!=='undefined'?window:globalThis);
