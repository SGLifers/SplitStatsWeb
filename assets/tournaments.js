import { matchOnlyName } from './model.js?v=20261204-correct-portal-accuracy';
import { el } from './view.js?v=20261204-correct-portal-accuracy';

const MEDAL_ORDER = ['First Blood','5x Multikill','4x Multikill','3x Multikill','2x Multikill','15 Killstreak','10 Killstreak','5 Killstreak','Ended Killstreak','Avenger','Revenge','Comeback Kill','Low Health Kill','Long Distance Kill','Portal Flank Kill','Through Portal Kill','Saved Ally','Grave Kill','Suicide Kill'];
const eventNumber = value => new Intl.NumberFormat('en-US').format(Number(value || 0));
const sameMatch = (row, match) => String(row.Match) === String(match.Match);
const finishName = reason => ({ScoreLimitReached:'Score Limit','Timeout.Normal':'Timeout','Timeout.SuddenDeath':'Sudden Death Timeout'})[reason] || reason || '—';

function eventScoreboard(data, match) {
  const target = el('div', undefined, 'event-match-detail');
  const teams = data.teams.filter(row => sameMatch(row, match));
  const rows = (data.scoreboards || []).filter(row => sameMatch(row, match));
  for (const team of teams) {
    const group = el('section', undefined, 'event-team');
    group.append(el('h4', team.Team));
    if (rows.length) {
      const table = el('table'), head = el('thead'), tr = el('tr');
      const fields = ['Player','XP','Kills','Damage','Deaths','Hill Time'];
      table.append(el('caption', `Match ${match.Match} · ${team.Team}`, 'sr-only'));
      for (const field of fields) { const th = el('th', field); th.scope = 'col'; tr.append(th); }
      head.append(tr); table.append(head);
      const body = el('tbody');
      for (const row of rows.filter(row => row.Team === team.Team)) {
        const line = el('tr');
        for (const field of fields) line.append(el('td', field === 'Player' ? row[field] : eventNumber(row[field])));
        body.append(line);
      }
      table.append(body);
      const wrap = el('div', undefined, 'table-wrap'); wrap.append(table); group.append(wrap);
    } else {
      const roster = el('div', undefined, 'event-roster');
      for (const key of ['Captain','Player 2','Player 3','Player 4']) if (team[key]) roster.append(el('span', team[key]));
      group.append(roster);
    }
    target.append(group);
  }
  return target;
}

export function renderTournament(target, event, data) {
  target.replaceChildren();
  target.append(el('p', event.description, 'event-intro'));
  const matches = el('section', undefined, 'event-section');
  matches.append(el('h3', 'Matches'));
  const labels = ['Match','Map','Score','Winner','Loser','Ended'];
  const head = el('div', undefined, 'event-match-head'); head.setAttribute('aria-hidden','true');
  for (const label of [...labels,'Video']) head.append(el('span', label));
  matches.append(head);
  const list = el('div', undefined, 'event-matches');
  for (const [index, match] of data.matches.entries()) {
    const teams = [...new Set(data.teams.filter(row => sameMatch(row,match)).map(row => row.Team))];
    // Preserve the reviewed archive's explicit Team_0/Team_1 ordering.
    const winner = match.Winner === 'Team_0' ? teams[0] : match.Winner === 'Team_1' ? teams[1] : match.Winner;
    const loser = teams.find(team => team !== winner) || '—';
    const item = el('div', undefined, 'event-match'), row = el('div', undefined, 'event-match-line');
    const toggle = el('button', undefined, 'event-match-toggle'); toggle.type = 'button';
    const values = [`Match ${match.Match}`,match.Map,`${eventNumber(match['Team 0'])} – ${eventNumber(match['Team 1'])}`,winner,loser,finishName(match['Finish reason'])];
    values.forEach((value, i) => { const cell = el('span', value); cell.dataset.label = labels[i]; toggle.append(cell); });
    const body = eventScoreboard(data, match); body.id = `event-scoreboard-${index}`; body.hidden = true;
    toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-controls',body.id);
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      for (const button of list.querySelectorAll('[aria-expanded="true"]')) {
        button.setAttribute('aria-expanded','false'); document.getElementById(button.getAttribute('aria-controls')).hidden = true;
      }
      toggle.setAttribute('aria-expanded',String(open)); body.hidden = !open;
    });
    row.append(toggle);
    const video = event.videos?.[String(match.Match)];
    if (video && /^https:\/\/(www\.)?(youtu\.be|youtube\.com)\//.test(video)) {
      const link = el('a','Watch ↗','event-video'); link.href = video; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label',`Watch Match ${match.Match} video`); row.append(link);
    } else row.append(el('span','—','event-video'));
    item.append(row,body); list.append(item);
  }
  matches.append(list); target.append(matches);

  const medals = el('section', undefined, 'event-section'); medals.append(el('h3','Medals'));
  const toggles = el('div', undefined, 'event-breakdowns'); toggles.setAttribute('role','group'); toggles.setAttribute('aria-label','Medal breakdown');
  const medalHead = el('div', undefined, 'event-medal-head'); medalHead.setAttribute('aria-hidden','true');
  const leaderHead = el('span'); medalHead.append(el('span','Medal'),leaderHead,el('span','Count'));
  const medalList = el('div', undefined, 'event-medals');
  let selectedMedal = null;
  const medalNames = [...new Set(data.players.flatMap(row => Object.keys(row).filter(key => !['Match','Map','Team','Player','Total medals','null'].includes(key))))]
    .sort((a,b) => (MEDAL_ORDER.indexOf(a)<0?999:MEDAL_ORDER.indexOf(a))-(MEDAL_ORDER.indexOf(b)<0?999:MEDAL_ORDER.indexOf(b)) || a.localeCompare(b));
  function breakdown(kind) {
    for (const button of toggles.children) button.setAttribute('aria-pressed',String(button.dataset.breakdown === kind));
    leaderHead.textContent = kind === 'match' ? 'Top match' : kind === 'team' ? 'Top team' : 'Top player';
    const grouped = new Map();
    const allowed = new Set(data.matches.map(row => String(row.Match)));
    for (const row of data.players.filter(row => allowed.has(String(row.Match)))) {
      if(kind==='player' && matchOnlyName(row.Player))continue;
      const key = kind === 'match' ? String(row.Match) : kind === 'team' ? row.Team : row.Player.toLowerCase().startsWith('wgrid93') ? 'wgrid93' : row.Player;
      const entry = grouped.get(key) || {name:kind === 'match'?`Match ${row.Match} · ${row.Map}`:kind === 'team'?row.Team:row.Player,team:row.Team,medals:{}};
      for (const medal of medalNames) entry.medals[medal] = (entry.medals[medal] || 0) + Number(row[medal] || 0);
      grouped.set(key, entry);
    }
    medalList.replaceChildren();
    for (const medal of medalNames) {
      const leaders = [...grouped.values()].filter(row => row.medals[medal]>0).sort((a,b) => b.medals[medal]-a.medals[medal] || a.name.localeCompare(b.name));
      if (!leaders.length) continue;
      const detail = el('details',undefined,'event-medal'); detail.open = selectedMedal === medal;
      const summary = el('summary',undefined,'event-medal-summary');
      summary.append(el('span',medal),el('span',leaders[0].name),el('span',eventNumber(leaders.reduce((sum,row)=>sum+row.medals[medal],0))));
      summary.addEventListener('click',()=>{
        selectedMedal = detail.open ? null : medal;
        for (const other of medalList.querySelectorAll('details[open]')) if (other !== detail) other.open = false;
      });
      const body = el('div',undefined,'event-medal-detail');
      for (const leader of leaders) { const line=el('div',undefined,'event-medal-player'); line.append(el('span',leader.name+(kind==='player'?` · ${leader.team}`:'')),el('span',eventNumber(leader.medals[medal]))); body.append(line); }
      detail.append(summary,body); medalList.append(detail);
    }
  }
  for (const [kind,label] of [['player','Players'],['team','Teams'],['match','Matches']]) {
    const button=el('button',label); button.type='button'; button.dataset.breakdown=kind; button.addEventListener('click',()=>breakdown(kind)); toggles.append(button);
  }
  medals.append(toggles,medalHead,medalList);target.append(medals);breakdown('player');
}
