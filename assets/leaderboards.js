import { medalLabel, metricLabel } from './model.js?v=20261129-leaderboards';

export const statsCatalog = [
  {key:'kills',label:'Kills',legacy:'kills',live:'combat.kills'},
  {key:'royale_wins',label:'Royale wins',legacy:'royale_wins'},
  {key:'mvps',label:'MVPs',legacy:'mvps'},
  {key:'portal_flank_kills',label:'Portal flank kills',legacy:'portal_flank_kills',medal:'MD_PortalFlankKill'},
  {key:'portal_kills',label:'Portal kills',legacy:'portal_kills'},
  {key:'through_portal_kills',label:'Through-portal kills',legacy:'through_portal_kills',medal:'MD_ThroughPortalKill'},
  {key:'teabags',label:'Teabags',legacy:'teabags'},
  {key:'deaths',label:'Deaths',live:'combat.deaths'},
  {key:'damage',label:'Damage',live:'combat.damage'},
  {key:'xp',label:'XP',live:'experience.xp'},
  {key:'matches',label:'Recorded matches',live:'matches'},
  {key:'captures',label:'Captures',live:'objective.captures',modeOnly:true},
  {key:'hill_time',label:'Hill time (unit unverified)',live:'objective.hill_time',modeOnly:true},
  {key:'medals.total',label:'Total medals',live:'medals.total',kind:'medal_total'},
  {key:'medals',label:'All medals',kind:'medals'},
];
export const periodLabel = season => season.id === 'initial' ? 'P2P' : season.label;
export const archivePeriodLabel = period => ({all:'All time',season_1:'Season 1',season_2:'Season 2'})[period] || period;
export const platformLabel = platform => platform === 'steam' ? 'Steam' : 'Not recorded';
export function statDefinition(key) {
  return statsCatalog.find(stat=>stat.key===key) || (key.startsWith('medal:') ? {key,label:medalLabel(key.slice(6)),medal:key.slice(6)} : {key,label:metricLabel(key)});
}
export function archiveBoard(archive, view, period, stat) {
  return archive?.boards.find(board=>board.category===view && board.period===period && board.stat===stat) || null;
}
export function filterPlayers(rows, text) {
  const key = text.trim().normalize('NFKC').toLocaleLowerCase();
  return key ? rows.filter(row=>row.displayName.normalize('NFKC').toLocaleLowerCase().includes(key)) : rows;
}
