import { medalLabel, metricLabel, matchOnlyName } from './model.js?v=20261213-portal-weapons';

export const calculatedStats = [
  {key:'kdr',label:'KDR',formula:'Kills ÷ deaths'},
  {key:'kda',label:'KDA',formula:'(Kills + assists) ÷ deaths'},
  {key:'winRate',label:'Win rate',formula:'Wins ÷ matches with a verified player result',unit:'percent'},
  {key:'shotAccuracy',label:'Shot accuracy',formula:'Hits ÷ shots fired',unit:'percent'},
  {key:'headshotAccuracy',label:'Headshot accuracy',formula:'Precision hits ÷ shots fired',unit:'percent'},
  {key:'portalAccuracy',label:'Portal accuracy',formula:'Portals placed ÷ portals fired',unit:'percent'},
  {key:'avgKills',label:'Average kills',formula:'Kills ÷ matches with recorded kills',unit:'average'},
  {key:'avgDeaths',label:'Average deaths',formula:'Deaths ÷ matches with recorded deaths',unit:'average'},
  {key:'avgAssists',label:'Average assists',formula:'Assists ÷ matches with recorded assists',unit:'average'},
  {key:'avgDamage',label:'Average damage',formula:'Damage ÷ matches with recorded damage',unit:'average'},
  {key:'avgXP',label:'Average XP',formula:'XP ÷ matches with recorded XP',unit:'average'},
].map(item=>({...item,unit:item.unit||'ratio',live:'calculated.'+item.key,kind:'calculated'}));

export function calculatedValue(row,item) {
  if(row.valueKind==='infinity')return '∞';
  if(!Number.isFinite(row.value))return '—';
  return new Intl.NumberFormat('en-US',{minimumFractionDigits:item.unit==='percent'?1:2,maximumFractionDigits:item.unit==='percent'?1:2}).format(row.value)+(item.unit==='percent'?'%':'');
}

export const statsCatalog = [
  {key:'kills',label:'Kills',legacy:'kills',live:'combat.kills'},
  {key:'assists',label:'Assists',live:'combat.assists'},
  {key:'quick_swap_kills',label:'Quick-swap kills',live:'combat.quick_swap_kills'},
  {key:'headshot_kills',label:'Headshot kills',live:'combat.headshot_kills'},
  {key:'team_mvps',label:'Team MVPs',live:'performance.team_mvps'},
  {key:'best_on_team',label:'Best on team',live:'performance.best_on_team'},
  {key:'shots_fired',label:'Shots fired',live:'combat.shots_fired'},
  {key:'hits',label:'Hits',live:'combat.hits'},
  {key:'precision_hits',label:'Precision hits',live:'combat.precision_hits'},
  {key:'reloads',label:'Reloads',live:'combat.reloads'},
  {key:'portals_fired',label:'Portals fired',live:'portals.fired'},
  {key:'portals_placed',label:'Portals placed',live:'portals.placed'},
  {key:'royale_wins',label:'Royale wins',legacy:'royale_wins',live:'royale.wins'},
  {key:'mvps',label:'MVPs',legacy:'mvps',live:'performance.mvps'},
  {key:'portal_flank_kills',label:'Portal flank kills',legacy:'portal_flank_kills',medal:'MD_PortalFlankKill'},
  {key:'portal_kills',label:'Portal kills',legacy:'portal_kills',live:'combat.portal_kills'},
  {key:'through_portal_kills',label:'Through-portal kills',legacy:'through_portal_kills',medal:'MD_ThroughPortalKill'},
  {key:'teabags',label:'Teabags',legacy:'teabags',live:'social.teabags'},
  {key:'deaths',label:'Deaths',live:'combat.deaths'},
  {key:'damage',label:'Damage',live:'combat.damage'},
  {key:'xp',label:'XP',live:'experience.xp'},
  {key:'matches',label:'Recorded matches',live:'matches'},
  {key:'captures',label:'Captures',live:'objective.captures',modeOnly:true},
  {key:'hill_time',label:'Hill time (seconds)',live:'objective.hill_time',modeOnly:true},
  {key:'medals.total',label:'Total medals',live:'medals.total',kind:'medal_total'},
  {key:'medals',label:'All medals',kind:'medals'},
  ...calculatedStats,
];
export const periodLabel = season => season.id === 'initial' ? 'P2P' : season.label;
export const archivePeriodLabel = (period, includesSeason0=false) => ({all:`Season ${includesSeason0?'0':'1'} - 2 (before P2P)`,season_1:'Season 1 (before P2P)',season_2:'Season 2 (before P2P)'})[period] || period;
export function hasSeason0(archive, category, stat) {
  return !!archive?.boards.some(board=>board.category===category&&board.period==='season_0'&&board.stat===stat&&board.rows.length>0);
}
export function statDefinition(key) {
  return statsCatalog.find(stat=>stat.key===key) || (key.startsWith('medal:') ? {key,label:medalLabel(key.slice(6)),medal:key.slice(6)} : {key,label:metricLabel(key)});
}
export function archiveBoard(archive, view, period, stat) {
  return archive?.boards.find(board=>board.category===view && board.period===period && board.stat===stat) || null;
}
export function historicalStats(archive, period) {
  return statsCatalog.filter(stat=>stat.legacy&&(!archive||archiveBoard(archive,'stats',period,stat.legacy)?.rows.length));
}
export function filterPlayers(rows, text) {
  rows=rows.filter(row=>!matchOnlyName(row.displayName));
  const key = text.trim().normalize('NFKC').toLocaleLowerCase();
  return key ? rows.filter(row=>row.displayName.normalize('NFKC').toLocaleLowerCase().includes(key)) : rows;
}
