import { number, medalLabel } from './model.js?v=20261129-races-fixed';
import { el, playerLink, updatedAt, loadService, fetchStats, renderMatches, renderMedals } from './view.js?v=20261129-races-fixed';
import { statsCatalog, periodLabel, archivePeriodLabel, platformLabel, statDefinition, archiveBoard, filterPlayers } from './leaderboards.js?v=20261129-races-fixed';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const views = ['ranked','stats','races','matches'];
const state = {view:views.includes(query.get('view')) ? query.get('view') : 'stats', stat:query.get('stat') || 'kills',
  period:query.get('period') || 'initial', course:query.get('course') || 'abyss', races:null,
  root:null, archive:null, archiveError:null, serviceError:null, seasons:[],
  metrics:[], modes:[], medals:[], metadataSeason:null, request:0, searchRequest:0, rows:[], cursor:null, archived:false, coverage:true};
const legacy = () => state.period.startsWith('legacy:');
const api = (path, season = state.period) => fetchStats(state.root,path,season);
function status(text='',error=false) { $('status').textContent=text; $('status').classList.toggle('error',error); }
function option(value,label) { const item=el('option',label);item.value=value;return item; }
function syncUrl() {
  const url=new URL(location.href);url.searchParams.set('view',state.view);
  if(state.view==='races') {url.searchParams.set('course',state.course);url.searchParams.delete('period');url.searchParams.delete('stat');url.searchParams.delete('mode');}
  else {url.searchParams.delete('course');url.searchParams.set('period',state.period);if(state.view==='stats')url.searchParams.set('stat',state.stat);else url.searchParams.delete('stat');
    if($('mode').value!=='all'&&!$('mode-filter').hidden)url.searchParams.set('mode',$('mode').value);else url.searchParams.delete('mode');}
  history.replaceState(null,'',url);
}
function buildSeasons() {
  if(state.view==='matches'&&legacy())state.period='initial';
  $('season').replaceChildren();
  const live=el('optgroup');live.label='After shutdown';
  const seasons=state.seasons.length?state.seasons:[{id:'initial',label:'P2P'}];
  for(const season of seasons)live.append(option(season.id,periodLabel(season)));
  $('season').append(live);
  const old=el('optgroup');old.label='Before P2P';
  for(const period of ['season_2','season_1',...(state.view==='ranked'?[]:['all'])])old.append(option('legacy:'+period,archivePeriodLabel(period)));
  if(state.view!=='matches')$('season').append(old);
  if(![...$('season').options].some(o=>o.value===state.period))state.period=legacy()?'legacy:season_2':'initial';
  $('season').value=state.period;
}
function buildMetrics() {
  $('metric').replaceChildren();
  if(state.view==='ranked') {$('metric').append(option('arena_ranked_points','Arena ranked points'));return;}
  const stats=el('optgroup');stats.label='Stats';
  for(const item of statsCatalog.filter(s=>s.kind!=='medals'))stats.append(option(item.key,item.label));
  $('metric').append(stats);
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
  $('season-filter').hidden=state.view==='races';
  $('metric-filter').hidden=['races','matches'].includes(state.view);
  $('course-filter').hidden=state.view!=='races';
  $('mode-filter').hidden=!(liveStats||state.view==='matches'&&!legacy());
  $('search-filter').hidden=state.view==='matches';
}
function resetPanels() {
  for(const id of ['coming-soon','rankings-panel','medals-panel','matches-panel','more'])$(id).hidden=true;
  $('board-updated').textContent='';$('coverage-note').textContent='';$('rankings').replaceChildren();
  $('matches').replaceChildren();$('medals').replaceChildren();$('search-results').replaceChildren();
}
function placeholder(detail) {$('coming-soon').hidden=false;$('coming-soon-detail').textContent=detail;}
function renderRankings() {
  $('rankings-panel').hidden=false;$('rankings').replaceChildren();
  const racing=state.view==='races', platform=state.archived&&!racing;
  $('rankings-panel').querySelector('table').classList.toggle('race-table',racing);
  $('platform-heading').hidden=!platform;$('coverage-heading').hidden=!state.coverage;
  const rows=filterPlayers(state.rows,$('search').value);
  for(const row of rows) {
    const tr=el('tr'),name=el('td');name.append(state.archived?el('span',row.displayName):playerLink(row,state.period));
    tr.append(el('td',String(row.rank), 'leaderboard-rank'),name);
    if(platform)tr.append(el('td',platformLabel(row.platform),'leaderboard-platform'));
    const value=el('td',racing?row.time:number(row.value),'leaderboard-value');
    if(state.coverage)value.append(el('span',`${row.coveredMatches}/${row.eligibleMatches} matches`,'mobile-coverage'));
    tr.append(value);
    if(state.coverage)tr.append(el('td',`${row.coveredMatches}/${row.eligibleMatches} matches`,'leaderboard-coverage'));
    $('rankings').append(tr);
  }
  if(!rows.length) {const tr=el('tr'),td=el('td',state.rows.length?'No matching players in this leaderboard.':'No recorded results for this selection yet.','empty');td.colSpan=3+Number(platform)+Number(state.coverage);tr.append(td);$('rankings').append(tr);}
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
async function refresh(force=false,append=false) {
  const request=++state.request;state.searchRequest++;
  if(force)state.metadataSeason=null;
  if(!append){state.rows=[];state.cursor=null;resetPanels();}
  controls();syncUrl();$('refresh').disabled=true;status();
  try {
    if(force&&state.view!=='races'&&!legacy()&&state.serviceError) {
      const root=await loadService();const result=root?await fetchStats(root,'seasons'):{seasons:[]};
      if(request!==state.request)return;state.root=root;state.seasons=result.seasons;state.serviceError=null;buildSeasons();
    }
    if(force&&state.view!=='races'&&legacy()&&(state.archiveError||!state.archive)) {
      const response=await fetch('data/legacy-leaderboards.json',{credentials:'omit',cache:'reload'});
      if(!response.ok)throw new Error('The pre-P2P archive could not be loaded. Choose Refresh to try again.');
      const archive=await response.json();if(request!==state.request)return;state.archive=archive;state.archiveError=null;
    }
    const item=statDefinition(state.stat);
    $('board-title').textContent=state.view==='stats'?item.label:({ranked:'Arena ranked points',races:'Races',matches:'Latest 10 matches'})[state.view];
    $('board-scope').textContent=state.view==='races'?'All time':legacy()?`Before P2P · ${archivePeriodLabel(state.period.slice(7))}`:periodLabel(state.seasons.find(s=>s.id===state.period)||{id:state.period,label:state.period});
    $('value-heading').textContent=state.view==='ranked'?'Points':'Total';
    $('ranking-caption').textContent=$('board-title').textContent+' · '+$('board-scope').textContent;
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
      state.archived=true;state.coverage=false;state.rows=course.rows;state.cursor=null;
      $('board-title').textContent=course.label;
      $('board-scope').textContent='Races · All time · Global top 100';
      $('value-heading').textContent='Time';
      $('ranking-caption').textContent=course.label+' all-time race leaderboard';
      $('board-updated').textContent='Snapshot '+new Date(state.races.recordedAt).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
      $('coverage-note').textContent='Pre-P2P race snapshot · fastest times first. Original ranks and times are preserved.';
      renderRankings();status();return;
    }
    if(legacy()) {
      if(state.archiveError)throw new Error(state.archiveError);
      if(!state.archive){status('Loading the pre-P2P archive…');return;}
      const board=archiveBoard(state.archive,state.view,state.period.slice(7),state.view==='ranked'?'arena_ranked_points':item.legacy);
      if(!board){placeholder(state.view==='matches'?'Pre-P2P match history is not available. Recorded P2P matches are available in Matches.':'This statistic is not included in the supplied pre-P2P top-100 archive.');return;}
      state.archived=true;state.coverage=false;state.rows=board.rows;
      $('board-scope').textContent+=' · Global top 100';
      $('board-updated').textContent='Snapshot '+new Date(board.recordedAt).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
      $('coverage-note').textContent='Preserved top 100 only. Original names, positions and values; not linked to Discord profiles.';
      renderRankings();return;
    }
    if(state.view==='ranked'){placeholder('Ranked leaderboards for P2P are coming soon.');return;}
    if(!state.root){if(state.serviceError)throw new Error('P2P stats could not be loaded. Choose Refresh to try again.');placeholder('P2P community stats are not connected yet. The pre-P2P archive is available above.');return;}
    status('Loading '+(state.view==='matches'?'matches':'stats')+'…');
    if(!await metadata(request))return;
    syncUrl();
    if(state.view==='matches') {
      const result=await api('matches?'+new URLSearchParams({mode:$('mode').value}));
      if(request!==state.request)return;
      $('matches-panel').hidden=false;renderMatches($('matches'),result.matches);
      $('board-updated').textContent=updatedAt(result.computedAt);
      $('coverage-note').textContent='Latest 10 recorded community matches. Open a match for its player scoreboard.';status();return;
    }
    if(item.kind==='medals') {
      $('medals-panel').hidden=false;renderMedals($('medals'),state.medals);
      $('coverage-note').textContent='Individual medal totals across all recorded P2P community matches. Independent of season and gamemode.';status();return;
    }
    if(item.medal) {
      const medal=state.medals.find(m=>m.key===item.medal);
      if(!medal){placeholder('This medal has not been collected in P2P community matches yet.');status();return;}
      state.archived=false;state.coverage=false;state.rows=medal.leaders.map((p,i)=>({...p,rank:i+1}));state.cursor=null;
      $('coverage-note').textContent='Recorded medal awards across all P2P community matches · top '+medal.leaders.length+' players. Independent of season and gamemode.';
      renderRankings();status();return;
    }
    if(!item.live||item.kind!=='medal_total'&&!state.metrics.some(m=>m.key===item.live&&m.available)) {
      placeholder('This statistic is not collected in P2P community matches yet.');status();return;
    }
    if(item.modeOnly&&$('mode').value==='all') {placeholder('Choose a gamemode to view this objective statistic.');status();return;}
    const params=new URLSearchParams({mode:item.kind==='medal_total'?'all':$('mode').value,metric:item.live});
    if(append&&state.cursor)params.set('cursor',state.cursor);
    const result=await api('leaderboards?'+params,item.kind==='medal_total'?null:state.period);
    if(request!==state.request)return;
    state.archived=false;state.coverage=true;state.rows=append?state.rows.concat(result.rows):result.rows;state.cursor=result.nextCursor;
    $('board-updated').textContent=updatedAt(result.computedAt);
    $('coverage-note').textContent=item.kind==='medal_total'?'Medal totals across all recorded P2P community matches. Independent of season and gamemode.':'Recorded P2P community matches only. Coverage shows matches with this statistic; missing data is never counted as zero.';
    renderRankings();status();
  } catch(error) {
    if(request===state.request){status(error.message,true);if(!append)resetPanels();}
  } finally {if(request===state.request)$('refresh').disabled=false;}
}
function clearSearch() {clearTimeout(searchTimer);state.searchRequest++;$('search').value='';$('search-results').replaceChildren();}
for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>{
  state.view=button.dataset.view;clearSearch();buildSeasons();buildMetrics();refresh();
});
$('season').addEventListener('change',()=>{state.period=$('season').value;clearSearch();refresh();});
$('metric').addEventListener('change',()=>{if(state.view==='stats')state.stat=$('metric').value;refresh();});
$('mode').addEventListener('change',()=>{query.delete('mode');refresh();});
$('course').addEventListener('change',()=>{state.course=$('course').value;refresh();});
$('refresh').addEventListener('click',()=>refresh(true));
$('more').addEventListener('click',()=>refresh(false,true));
let searchTimer;
$('search').addEventListener('input',()=>{
  clearTimeout(searchTimer);const request=++state.searchRequest,prefix=$('search').value.trim();$('search-results').replaceChildren();
  if(!$('rankings-panel').hidden)renderRankings();
  if(!prefix||legacy()||!state.root||state.view!=='stats')return;
  searchTimer=setTimeout(async()=>{
    try {const result=await api('players?'+new URLSearchParams({prefix}));if(request!==state.searchRequest)return;
      $('search-results').replaceChildren(...result.players.map(p=>playerLink(p,state.period)));
      if(!result.players.length)$('search-results').append(el('span','No matching community players.'));
    } catch(error){if(request===state.searchRequest)status(error.message,true);}
  },300);
});
window.addEventListener('popstate',()=>{
  const p=new URLSearchParams(location.search);state.view=views.includes(p.get('view'))?p.get('view'):'stats';state.period=p.get('period')||'initial';state.stat=p.get('stat')||'kills';state.course=p.get('course')||'abyss';clearSearch();buildSeasons();buildMetrics();refresh();
});
async function initialize() {
  buildSeasons();buildMetrics();controls();
  const results=await Promise.allSettled([
    fetch('data/legacy-leaderboards.json',{credentials:'omit'}).then(async r=>{if(!r.ok)throw new Error('The pre-P2P archive could not be loaded. Choose Refresh to try again.');return r.json();}),
    (async()=>{const root=await loadService();if(!root)return {root:null,seasons:[]};return {root,...await fetchStats(root,'seasons')};})(),
  ]);
  if(results[0].status==='fulfilled')state.archive=results[0].value;else state.archiveError=results[0].reason.message;
  if(results[1].status==='fulfilled'){state.root=results[1].value.root;state.seasons=results[1].value.seasons;}else state.serviceError=results[1].reason.message;
  buildSeasons();buildMetrics();await refresh();
}
initialize();
