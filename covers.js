/* Album artwork is shared by every track from that album and the now-playing bar.
   iTunes Search supplies official album artwork; a restrained local placeholder is used offline. */
(function(root){
  const clean=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const cache=new Map();
  let localCoverManifestPromise;
  const aliases={
    'Other files in the audio folder':'After Hours'
  };
  const localCovers={
    'Echoes of Silence':'assets/echoes-of-silence-cover.png',
    'House of Balloons':'assets/house-of-balloons-cover.jpg',
    'Thursday':'assets/thursday-cover-v5.jpg'
  };
  function localCoverManifest(){
    if(!localCoverManifestPromise){
      localCoverManifestPromise=(async()=>{
        try{
          const response=await fetch('covers/manifest.json',{cache:'no-store'});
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
  async function albumCover(name){
    if(cache.has(name))return cache.get(name);
    const task=(async()=>{
      if(localCovers[name])return localCovers[name];
      const localFile=(await localCoverManifest())[name];
      if(typeof localFile==='string'&&/^[^/\\]+\.(?:jpe?g|png|webp)$/i.test(localFile)){
        const localPath='covers/'+encodeURIComponent(localFile);
        try{
          const response=await fetch(localPath,{method:'HEAD',cache:'no-store'});
          if(response.ok)return localPath;
          console.warn(`Local artwork for "${name}" returned HTTP ${response.status}; trying online artwork.`);
        }catch(error){console.warn(`Could not load local artwork for "${name}"; trying online artwork.`,error)}
      }else if(localFile!==undefined)console.warn(`Ignoring invalid local cover filename for "${name}".`);
      const query=aliases[name]||name;
      try{
        const url='https://itunes.apple.com/search?term='+encodeURIComponent('The Weeknd '+query)+'&entity=album&limit=25';
        const response=await fetch(url,{mode:'cors'});if(!response.ok)throw new Error('Artwork lookup failed');
        const data=await response.json();const target=clean(query);
        const results=(data.results||[]).filter(x=>x.artworkUrl100);
        const exact=results.find(x=>clean(x.collectionName)===target);
        const chosen=exact||results.find(x=>clean(x.collectionName).includes(target)||target.includes(clean(x.collectionName)));
        return chosen?.artworkUrl100?.replace(/\d+x\d+bb\./,'600x600bb.')||null;
      }catch(error){console.warn(`Artwork lookup failed for "${name}"; using the placeholder.`,error);return null}
    })();
    cache.set(name,task);return task;
  }
  let run=0;
  async function load(tracks,onCover){
    const mine=++run;const names=[...new Set(tracks.map(t=>t.album))];
    await Promise.all(names.map(async name=>{
      const src=await albumCover(name);if(!src||mine!==run)return;
      tracks.forEach(t=>{if(t.album===name)t.cover=src});
      onCover(name,src);
    }));
  }
  const api={load,albumCover};
  if(typeof module!=='undefined')module.exports=api;else root.Covers=api;
})(typeof window!=='undefined'?window:globalThis);
