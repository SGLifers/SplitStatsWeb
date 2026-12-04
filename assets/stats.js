import { rankedDefinitions, loadRanked } from './ranked.js?v=20261204-correct-portal-accuracy';
import { renderTournament } from './tournaments.js?v=20261204-correct-portal-accuracy';
import { number, medalLabel } from './model.js?v=20261204-correct-portal-accuracy';
import { el, playerLink, updatedAt, loadService, fetchStats, renderMatches, renderMedals } from './view.js?v=20261204-correct-portal-accuracy';
import { statsCatalog, calculatedValue, archivePeriodLabel, hasSeason0, statDefinition, archiveBoard, historicalStats, filterPlayers } from './leaderboards.js?v=20261204-correct-portal-accuracy';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const views = ['ranked','stats','races','matches','tournaments'];
const state = {view:views.includes(query.get('view')) ? query.get('view') : 'stats', stat:query.get('stat') || 'kills',
  rankedStat:query.get('view')==='ranked'?(query.get('stat')||'points'):'points', rankedData:null, tournament:query.get('tournament') || 'super-sweats-koth-2026-10-04', tournaments:null, tournamentData:{}, period:query.get('period') || 'initial', course:query.get('course') || 'abyss', races:null,
  root:null, archive:null, archiveError:null, serviceError:null, seasons:[],
  metrics:[], modes:[], medals:[], metadataSeason:null, request:0, rows:[], cursor:null, archived:false};
const legacy = () => state.period.startsWith('legacy:');
const api = (path, season = state.period) => fetchStats(state.root,path,season);
function status(text='',error=false) { $('status').textContent=text; $('status').classList.toggle('error',error); }
function option(value,label) { const item=el('option',label);item.value=value;return item; }
function syncUrl() {
  const url=new URL(location.href);url.searchParams.set('view',state.view);
  if(state.view==='tournaments') {
    url.searchParams.set('tournament',state.tournament);
    for(const key of ['period','stat','mode','course'])url.searchParams.delete(key);
    history.replaceState(null,'',url);return;
  }
  url.searchParams.delete('tournament');
  if(state.view==='races') {url.searchParams.set('course',state.course);url.searchParams.delete('period');url.searchParams.delete('stat');url.searchParams.delete('mode');}
  else {url.searchParams.delete('course');url.searchParams.set('period',state.period);if(state.view==='stats')url.searchParams.set('stat',state.stat);else if(state.view==='ranked'&&!legacy())url.searchParams.set('stat',state.rankedStat);else url.searchParams.delete('stat');
    if($('mode').value!=='all'&&!$('mode-filter').hidden)url.searchParams.set('mode',$('mode').value);else url.searchParams.delete('mode');}
  history.replaceState(null,'',url);
}
function buildSeasons() {
  if(state.view==='matches'&&legacy())state.period='initial';
  $('season').replaceChildren();
  const includesSeason0=hasSeason0(state.archive,state.view,state.view==='ranked'?'arena_ranked_points':statDefinition(state.stat).legacy);
  if(state.view!=='matches')for(const period of ['season_1','season_2',...(state.view==='ranked'?[]:['all'])])$('season').append(option('legacy:'+period,archivePeriodLabel(period,includesSeason0)));
  $('season').append(option('initial','P2P'));
  if(![...$('season').options].some(o=>o.value===state.period))state.period=legacy()?'legacy:season_2':'initial';
  $('season').value=state.period;
}
function buildMetrics() {
  $('metric').replaceChildren();
  if(state.view==='ranked') {
    if(legacy())$('metric').append(option('arena_ranked_points','Arena ranked points'));
    else {
      if(!rankedDefinitions.some(def=>def.id===state.rankedStat))state.rankedStat='points';
      for(const def of rankedDefinitions)$('metric').append(option(def.id,def.label));
      $('metric').value=state.rankedStat;
    }
    return;
  }
  if(legacy()) {
    const available=historicalStats(state.archive,state.period.slice(7));
    const raw=el('optgroup');raw.label='Raw Stats';
    for(const item of available)raw.append(option(item.key,item.label));
    $('metric').append(raw);
    if(!available.some(item=>item.key===state.stat))state.stat=available.find(item=>item.key==='kills')?.key||available[0]?.key||'kills';
    $('metric').value=state.stat;return;
  }
  const stats=el('optgroup');stats.label='Raw Stats';
  for(const item of statsCatalog.filter(s=>s.kind!=='medals'&&s.kind!=='calculated'))stats.append(option(item.key,item.label));
  $('metric').append(stats);
  const calculated=el('optgroup');calculated.label='Calculated Stats';
  for(const item of statsCatalog.filter(s=>s.kind==='calculated'))calculated.append(option(item.key,item.label));
  $('metric').append(calculated);
  const medals=el('optgroup');medals.label='Medals';medals.append(option('medals','All medals'));
  for(const medal of [...state.medals].sort((a,b)=>medalLabel(a.key).localeCompare(medalLabel(b.key))))medals.append(option('medal:'+medal.key,medalLabel(medal.key)));
  if(state.stat.startsWith('medal:')&&![...medals.children].some(o=>o.value===state.stat))medals.append(option(state.stat,statDefinition(state.stat).label));
  $('metric').append(medals);
  if(![...$('metric').options].some(o=>o.value===state.stat))state.stat='kills';
  $('metric').value=state.stat;
}
function controls() {
  const item=statDefinition(state.stat), liveStats=state.view==='stats'&&!legacy()&&!item.medal&&!item.kind?.startsWith('medal');
  for(const button of document.querySelectorAll('[data-view]')) {
    if(button.dataset.view===state.view)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
  $('tournament-filter').hidden=state.view!=='tournaments';
  $('season-filter').hidden=['races','tournaments'].includes(state.view);
  $('metric-filter').hidden=['races','matches','tournaments'].includes(state.view);
  $('course-filter').hidden=state.view!=='races';
  $('mode-filter').hidden=!(liveStats||state.view==='matches'&&!legacy());
  $('search-filter').hidden=['matches','tournaments'].includes(state.view);
}
function resetPanels() {
  for(const id of ['coming-soon','rankings-panel','medals-panel','matches-panel','tournaments-panel','more'])$(id).hidden=true;
  $('board-updated').textContent='';$('coverage-note').textContent='';$('rankings').replaceChildren();
  $('matches').replaceChildren();$('medals').replaceChildren();
}
function placeholder(detail) {$('coming-soon').hidden=false;$('coming-soon-detail').textContent=detail;}
function renderRankings() {
  $('rankings-panel').hidden=false;$('rankings').replaceChildren();
  const racing=state.view==='races';
  $('rankings-panel').querySelector('table').classList.toggle('race-table',racing);
  const rows=filterPlayers(state.rows,$('search').value);
  for(const row of rows) {
    const tr=el('tr'),name=el('td');name.append(state.archived?el('span',row.displayName):playerLink(row,state.period));
    tr.append(el('td',String(row.rank), 'leaderboard-rank'),name);
    const definition=statDefinition(state.stat),calculated=state.view==='stats'&&!state.archived&&definition.kind==='calculated';
    const value=el('td',racing?row.time:calculated?calculatedValue(row,definition):number(row.value),'leaderboard-value');
    if(calculated)value.title=`${definition.formula} · ${number(row.numerator)} / ${number(row.denominator)} · ${number(row.coveredMatches)} matched matches`;
    tr.append(value);
    $('rankings').append(tr);
  }
  if(!rows.length) {const tr=el('tr'),td=el('td',state.rows.length?'No matching players in this leaderboard.':'No recorded results for this selection yet.','empty');td.colSpan=3;tr.append(td);$('rankings').append(tr);}
  $('more').hidden=!state.cursor;
}
async function metadata(request) {
  if(state.metadataSeason===state.period)return true;
  const season=state.period,oldMode=$('mode').value;
  const [metrics,modes,medals]=await Promise.all([api('metrics'),api('modes'),api('medals',null)]);
  if(request!==state.request||season!==state.period)return false;
  state.metrics=metrics.metrics;state.modes=modes.modes;state.medals=medals.medals;state.metadataSeason=season;
  $('mode').replaceChildren(option('all','All modes'));
  for(const mode of state.modes)$('mode').append(option(mode.id,mode.modeLabel||mode.mode));
  const selected=query.get('mode')||oldMode;
  if(state.modes.some(m=>m.id===selected))$('mode').value=selected;
  buildMetrics();controls();return true;
}
async function tournamentView(request, force) {
  status('Loading tournament…');
  if(force || !state.tournaments) {
    const response=await fetch('data/tournaments/catalog.json',{credentials:'omit',cache:force?'reload':'no-cache'});
    if(!response.ok)throw new Error('Tournaments could not be loaded. Choose Refresh to try again.');
    const catalog=await response.json();if(request!==state.request)return;
    if(!Array.isArray(catalog.tournaments) || !catalog.tournaments.length || catalog.tournaments.some(event=>
      !/^[a-z0-9-]+$/.test(event.id) || typeof event.title!=='string' || !/^data\/tournaments\/[a-z0-9-]+\.json$/.test(event.dataUrl)))
      throw new Error('Tournament catalog is unavailable. Choose Refresh to try again.');
    state.tournaments=catalog.tournaments;
  }
  const event=state.tournaments.find(event=>event.id===state.tournament)||state.tournaments[0];
  state.tournament=event.id;syncUrl();
  $('tournament').replaceChildren(...state.tournaments.map(entry=>option(entry.id,entry.title)));
  $('tournament').value=event.id;
  if(force || !state.tournamentData[event.id]) {
    const response=await fetch(event.dataUrl,{credentials:'omit',cache:force?'reload':'no-cache'});
    if(!response.ok)throw new Error('Tournament results could not be loaded. Choose Refresh to try again.');
    const data=await response.json();if(request!==state.request)return;
    if(!['matches','teams','players','scoreboards'].every(key=>Array.isArray(data[key])))throw new Error('Tournament results are unavailable. Choose Refresh to try again.');
    state.tournamentData[event.id]=data;
  }
  if(request!==state.request)return;
  $('board-title').textContent=event.title;
  $('tournaments-panel').hidden=false;renderTournament($('tournaments-panel'),event,state.tournamentData[event.id]);status();
}
async function rankedView(request, force) {
  status('Loading ranked results…');
  if(force || !state.rankedData) {
    const data=await loadRanked({force});if(request!==state.request)return;state.rankedData=data;
  }
  const definition=rankedDefinitions.find(def=>def.id===state.rankedStat);
  const board=state.rankedData.boards.find(board=>board.id===definition.id);
  state.archived=false;state.rows=board.rows;state.cursor=null;
  $('board-title').textContent=definition.label;$('value-heading').textContent=definition.valueLabel;
  $('ranking-caption').textContent=`P2P ranked · ${definition.label}`;
  $('board-updated').textContent=updatedAt(state.rankedData.updatedAt);
  syncUrl();renderRankings();status();
}
async function refresh(force=false,append=false) {
  const request=++state.request;
  if(force)state.metadataSeason=null;
  if(!append){state.rows=[];state.cursor=null;resetPanels();}
  controls();syncUrl();$('refresh').disabled=true;status();
  try {
    if(state.view==='tournaments'){await tournamentView(request,force);return;}
    if(state.view==='ranked'&&!legacy()){await rankedView(request,force);return;}
    if(force&&state.view!=='races'&&!legacy()&&state.serviceError) {
      const root=await loadService();const result=root?await fetchStats(root,'seasons'):{seasons:[]};
      if(request!==state.request)return;state.root=root;state.seasons=result.seasons;state.serviceError=null;buildSeasons();
    }
    if(force&&state.view!=='races'&&legacy()&&(state.archiveError||!state.archive)) {
      const response=await fetch('data/legacy-leaderboards.json',{credentials:'omit',cache:'reload'});
      if(!response.ok)throw new Error('The pre-P2P archive could not be loaded. Choose Refresh to try again.');
      const archive=await response.json();if(request!==state.request)return;state.archive=archive;state.archiveError=null;
    }
    if(state.view==='stats'&&legacy()){buildMetrics();buildSeasons();controls();syncUrl();}
    const item=statDefinition(state.stat);
    $('board-title').textContent=state.view==='stats'?item.label:({ranked:'Arena ranked points',races:'Races',matches:'Latest 10 matches'})[state.view];
    $('value-heading').textContent=state.view==='ranked'?'Points':'Total';
    $('ranking-caption').textContent=$('board-title').textContent+' · '+$('season').selectedOptions[0].textContent;
    if(state.view==='races') {
      if(force||!state.races) {
        status('Loading race leaderboards…');
        const response=await fetch('data/race-leaderboards.json',{credentials:'omit',cache:force?'reload':'no-cache'});
        if(!response.ok)throw new Error('Race leaderboards could not be loaded. Choose Refresh to try again.');
        const data=await response.json();if(request!==state.request)return;state.races=data;
      }
      $('course').replaceChildren(...state.races.courses.map(course=>option(course.id,course.label)));
      const course=state.races.courses.find(course=>course.id===state.course)||state.races.courses[0];
      state.course=course.id;$('course').value=course.id;syncUrl();
      state.archived=true;state.rows=course.rows;state.cursor=null;
      $('board-title').textContent=course.label;
      $('value-heading').textContent='Time';
      $('ranking-caption').textContent=course.label+' all-time race leaderboard';
      renderRankings();status();return;
    }
    if(legacy()) {
      if(state.archiveError)throw new Error(state.archiveError);
      if(!state.archive){status('Loading the pre-P2P archive…');return;}
      const board=archiveBoard(state.archive,state.view,state.period.slice(7),state.view==='ranked'?'arena_ranked_points':item.legacy);
      if(!board){placeholder(state.view==='matches'?'Pre-P2P match history is not available. Recorded P2P matches are available in Matches.':'This statistic is not included in the supplied pre-P2P top-100 archive.');return;}
      state.archived=true;state.rows=board.rows;
      renderRankings();return;
    }
    if(!state.root){if(state.serviceError)throw new Error('P2P stats could not be loaded. Choose Refresh to try again.');placeholder('P2P community stats are not connected yet. The pre-P2P archive is available above.');return;}
    status('Loading '+(state.view==='matches'?'matches':'stats')+'…');
    if(!await metadata(request))return;
    syncUrl();
    if(item.kind==='calculated')$('value-heading').textContent=item.unit==='percent'?'Percent':item.unit==='average'?'Average':'Ratio';
    if(state.view==='matches') {
      const result=await api('matches?'+new URLSearchParams({mode:$('mode').value}));
      if(request!==state.request)return;
      $('matches-panel').hidden=false;renderMatches($('matches'),result.matches);
      $('board-updated').textContent=updatedAt(result.computedAt);
      status();return;
    }
    if(item.kind==='medals') {
      $('medals-panel').hidden=false;renderMedals($('medals'),state.medals);
      $('coverage-note').textContent='Individual medal totals across all recorded P2P community matches. Independent of season and gamemode.';status();return;
    }
    if(item.medal) {
      const medal=state.medals.find(m=>m.key===item.medal);
      if(!medal){placeholder('This medal has not been collected in P2P community matches yet.');status();return;}
      state.archived=false;state.rows=medal.leaders.map((p,i)=>({...p,rank:i+1}));state.cursor=null;
      $('coverage-note').textContent='Recorded medal awards across all P2P community matches · top '+medal.leaders.length+' players. Independent of season and gamemode.';
      renderRankings();status();return;
    }
    if(!item.live||item.kind!=='medal_total'&&!state.metrics.some(m=>m.key===item.live&&m.available)) {
      placeholder(item.pending||'This statistic is not collected in P2P community matches yet.');status();return;
    }
    if(item.modeOnly&&$('mode').value==='all') {placeholder('Choose a gamemode to view this objective statistic.');status();return;}
    const params=new URLSearchParams({mode:item.kind==='medal_total'?'all':$('mode').value,metric:item.live});
    if(append&&state.cursor)params.set('cursor',state.cursor);
    const result=await api('leaderboards?'+params,item.kind==='medal_total'?null:state.period);
    if(request!==state.request)return;
    state.archived=false;state.rows=append?state.rows.concat(result.rows):result.rows;state.cursor=result.nextCursor;
    $('board-updated').textContent=updatedAt(result.computedAt);
    $('coverage-note').textContent=item.kind==='medal_total'?'Medal totals across all recorded P2P community matches. Independent of season and gamemode.':'';
    renderRankings();status();
  } catch(error) {
    if(request===state.request){status(error.message,true);if(!append)resetPanels();}
  } finally {if(request===state.request)$('refresh').disabled=false;}
}
function clearSearch() {$('search').value='';}
for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>{
  state.view=button.dataset.view;clearSearch();buildSeasons();buildMetrics();refresh();
});
$('tournament').addEventListener('change',()=>{state.tournament=$('tournament').value;refresh();});
$('season').addEventListener('change',()=>{state.period=$('season').value;clearSearch();buildMetrics();buildSeasons();refresh();});
$('metric').addEventListener('change',()=>{if(state.view==='stats')state.stat=$('metric').value;else if(state.view==='ranked'&&!legacy())state.rankedStat=$('metric').value;buildSeasons();refresh();});
$('mode').addEventListener('change',()=>{query.delete('mode');refresh();});
$('course').addEventListener('change',()=>{state.course=$('course').value;refresh();});
$('refresh').addEventListener('click',()=>refresh(true));
$('more').addEventListener('click',()=>refresh(false,true));
$('search').addEventListener('input',()=>{
  if(!$('rankings-panel').hidden)renderRankings();
});
window.addEventListener('popstate',()=>{
  const p=new URLSearchParams(location.search);state.view=views.includes(p.get('view'))?p.get('view'):'stats';state.period=p.get('period')||'initial';state.stat=p.get('stat')||'kills';if(state.view==='ranked')state.rankedStat=p.get('stat')||'points';state.course=p.get('course')||'abyss';state.tournament=p.get('tournament')||'super-sweats-koth-2026-10-04';clearSearch();buildSeasons();buildMetrics();refresh();
});
async function initialize() {
  buildSeasons();buildMetrics();controls();
  const pending=Promise.allSettled([
    fetch('data/legacy-leaderboards.json',{credentials:'omit'}).then(async r=>{if(!r.ok)throw new Error('The pre-P2P archive could not be loaded. Choose Refresh to try again.');return r.json();}),
    (async()=>{const root=await loadService();if(!root)return {root:null,seasons:[]};return {root,...await fetchStats(root,'seasons')};})(),
  ]);
  if(state.view==='tournaments'||state.view==='ranked'&&!legacy())await refresh();
  const results=await pending;
  if(results[0].status==='fulfilled')state.archive=results[0].value;else state.archiveError=results[0].reason.message;
  if(results[1].status==='fulfilled'){state.root=results[1].value.root;state.seasons=results[1].value.seasons;}else state.serviceError=results[1].reason.message;
  buildSeasons();buildMetrics();if(state.view!=='tournaments'&&!(state.view==='ranked'&&!legacy()))await refresh();
}
initialize();
