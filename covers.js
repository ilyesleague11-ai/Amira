/* Album artwork is shared by every track from that album and the now-playing bar.
   iTunes Search supplies official album artwork; a restrained local placeholder is used offline. */
(function(root){
  const clean=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const cache=new Map();
  const aliases={
    'Other files in the audio folder':'After Hours'
  };
  const localCovers={
    'Echoes of Silence':'assets/echoes-of-silence-cover.png',
    'House of Balloons':'assets/house-of-balloons-cover.jpg',
    'Thursday':'assets/thursday-cover-v5.jpg'
  };
  async function albumCover(name){
    if(cache.has(name))return cache.get(name);
    const task=(async()=>{
      if(localCovers[name])return localCovers[name];
      const query=aliases[name]||name;
      try{
        const url='https://itunes.apple.com/search?term='+encodeURIComponent('The Weeknd '+query)+'&entity=album&limit=25';
        const response=await fetch(url,{mode:'cors'});if(!response.ok)throw new Error('Artwork lookup failed');
        const data=await response.json();const target=clean(query);
        const results=(data.results||[]).filter(x=>x.artworkUrl100);
        const exact=results.find(x=>clean(x.collectionName)===target);
        const chosen=exact||results.find(x=>clean(x.collectionName).includes(target)||target.includes(clean(x.collectionName)));
        return chosen?.artworkUrl100?.replace(/\d+x\d+bb\./,'600x600bb.')||null;
      }catch{return null}
    })();
    cache.set(name,task);return task;
  }
  let run=0;
  async function load(tracks,pathFor,onCover){
    const mine=++run;const names=[...new Set(tracks.map(t=>t.album))];
    await Promise.all(names.map(async name=>{
      const src=await albumCover(name);if(!src||mine!==run)return;
      tracks.forEach((t,i)=>{if(t.album===name){t.cover=src;onCover(i)}});
    }));
  }
  const api={load,albumCover};
  if(typeof module!=='undefined')module.exports=api;else root.Covers=api;
})(typeof window!=='undefined'?window:globalThis);
