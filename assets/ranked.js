// Public ranked-data contract. A configured API can replace the manual JSON
// source without changing the leaderboard view. Identity links are explicit,
// reviewed public player IDs; names alone never establish a link.
export const rankedDefinitions = [
  {id:'points',label:'Points',valueLabel:'Points'},
  {id:'teams',label:'Teams',valueLabel:'Score'},
  {id:'duels',label:'Duels',valueLabel:'Score'},
  {id:'ffa',label:'FFA',valueLabel:'Score'},
];

export function normalizeRanked(data) {
  if(data?.schemaVersion!==1 || !Array.isArray(data.boards))throw new Error('Invalid ranked dataset.');
  const seen = new Set();
  const boards = data.boards.map(board=>{
    if(!rankedDefinitions.some(def=>def.id===board.id) || seen.has(board.id) || !Array.isArray(board.rows))throw new Error('Invalid ranked board.');
    seen.add(board.id);
    let rank=0;
    const rows=board.rows.map(row=>{
      if(!Number.isSafeInteger(row.rank) || row.rank<1 || row.rank<rank || typeof row.displayName!=='string' || !row.displayName.trim()
        || row.displayName.length>256 || !Number.isSafeInteger(row.value))throw new Error('Invalid ranked row.');
      rank=row.rank;
      // Keep supplied ranks and duplicate names; names do not prove identity.
      if(row.playerId!==undefined && (typeof row.playerId!=='string' || !/^[a-f0-9]{32}$/.test(row.playerId)))throw new Error('Invalid ranked player link.');
      return {rank:row.rank,displayName:row.displayName,value:row.value,...(row.playerId?{playerId:row.playerId}:{})};
    });
    return {id:board.id,rows};
  });
  if(seen.size!==rankedDefinitions.length)throw new Error('Missing ranked board.');
  return {boards,updatedAt:typeof data.updatedAt==='string'?data.updatedAt:null};
}

export async function loadRanked({force=false}={}) {
  try {
    const config=await fetch('site-config.json',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!config.ok)throw new Error('Configuration unavailable.');
    const source=(await config.json()).rankedDataUrl ?? 'data/p2p-ranked.json';
    if(typeof source!=='string' || !source)throw new Error('Invalid ranked source.');
    const url=new URL(source,location.href);
    if(url.username || url.password || (url.protocol!=='https:' && !(url.origin===location.origin && /^data\/[^?#]+\.json$/.test(source))))throw new Error('Invalid ranked source.');
    const response=await fetch(source,{credentials:'omit',redirect:'error',cache:force?'reload':'no-cache',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('Ranked source unavailable.');
    return normalizeRanked(await response.json());
  } catch {
    throw new Error('P2P ranked results could not be loaded. Choose Refresh to try again.');
  }
}
