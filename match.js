/* Filename -> catalogue matching. Files are expected as "<Title> - <Artist(s)>.<ext>" (e.g. "Blinding Lights - The Weeknd.m4a").
   "_" in a filename stands for "/" or "?" (Windows-safe), so punctuation is ignored when comparing. */
(function(root){
  const AUDIO_RE=/\.(mp3|m4a|mp4|aac|wav|ogg|flac)$/i;
  function normKey(s){
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/\((feat|with|fifty)[^)]*\)/g,' ')      // (feat. X), (with X), (Fifty Shades Of Grey)
      .replace(/[’'`]/g,'')
      .replace(/[^a-z0-9]+/g,' ').trim()
      .replace(/\bpt\b/g,'part')
      .replace(/ bonus track$/,'').trim();
  }
  function parseFile(name){
    const base=String(name).split('/').pop().replace(AUDIO_RE,'');
    const segs=base.split(' - ');
    let artist='The Weeknd';
    if(segs.length>1) artist=segs.pop().trim()||artist;
    return {file:name,key:normKey(segs.join(' - ')),artist:artist.replace(/\s*,\s*/g,' · ')};
  }
  // Returns {matched: Map(trackIndex -> parsedFile), extras:[parsedFile]}
  function matchFiles(tracks,files,extraKeys){
    const byKey=new Map();
    tracks.forEach((t,i)=>{[normKey(t.title),...((extraKeys||{})[t.title]||[]).map(normKey)].forEach(k=>{if(!byKey.has(k))byKey.set(k,i)})});
    const matched=new Map(),extras=[];
    files.map(parseFile).sort((a,b)=>a.file.localeCompare(b.file)).forEach(p=>{
      const i=byKey.get(p.key);
      if(i!==undefined&&!matched.has(i))matched.set(i,p);else extras.push(p);
    });
    return {matched,extras};
  }
  const api={AUDIO_RE,normKey,parseFile,matchFiles};
  if(typeof module!=='undefined')module.exports=api;else root.AudioMatch=api;
})(typeof window!=='undefined'?window:globalThis);
