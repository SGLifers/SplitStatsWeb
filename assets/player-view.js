import {number, knownTotal, ratioValue, mapLabel, modeLabel} from './model.js?v=20261213-portal-weapons';
import {el, playerLink} from './view.js?v=20261213-portal-weapons';

function average(profile,key) {
  const total=knownTotal(profile,key),coverage=profile?.totals?.coverage?.[key];
  return total===null||!coverage?null:total/coverage;
}

export function renderPlayerRelationships(target,summary,season=null,playlist='global') {
  target.replaceChildren();
  if(!summary){target.append(el('p','Player matchups are not available yet.','empty'));return;}
  const minimum=summary.minimumMatches||10;
  target.append(el('p',`Percentage leaders need at least ${number(minimum)} qualifying matches with one player.`,'relationship-note'));
  const grid=el('div',undefined,'relationship-grid');
  for(const[key,title,verb,meeting,definition]of [
    ['enemy','#1 Enemy','losses','against','The opponent you lose to most often.'],
    ['victim','#1 Victim','wins','against','The opponent you beat most often.'],
    ['handHolder','#1 Hand Holder','wins together','alongside','The teammate you win alongside most often.'],
  ]) {
    const card=el('article',undefined,'relationship-card'),heading=el('h3',title);heading.title=definition;card.append(heading);
    for(const[variant,label]of [['byCount','By count'],['byPercentage','By percentage']]) {
      const section=el('section',undefined,'relationship-result');section.setAttribute('aria-label',`${title} ${label.toLowerCase()}`);section.append(el('h4',label));
      const person=summary[key]?.[variant];
      if(!person) section.append(el('p',variant==='byPercentage'&&summary[key]?.byCount?`Needs ${number(minimum)} qualifying matches with one player.`:`No qualifying ${verb} yet.`,'relationship-empty'));
      else {
        const link=playerLink(person,season);
        if(playlist!=='global'&&link.tagName==='A')link.href+='&playlist='+encodeURIComponent(playlist);
        const percent=typeof person.percentage==='number'&&Number.isFinite(person.percentage)?person.percentage.toFixed(1)+'%':'—';
        const noun=person.count===1?({losses:'loss',wins:'win','wins together':'win together'}[verb]):verb;
        const meetings=`${number(person.matches)} ${person.matches===1?'match':'matches'} ${meeting}`;
        section.append(link,el('strong',variant==='byCount'?`${number(person.count)} ${noun}`:percent,'relationship-value'),
          el('span',variant==='byCount'?`${percent} · ${meetings}`:`${number(person.count)} ${noun} · ${meetings}`,'relationship-sample'));
        section.title=key==='handHolder'?'Wins together ÷ matches played together.':'Qualifying '+verb+' ÷ matches played against this player.';
        if(person.tiedCount>0)section.append(el('span',`${number(person.tiedCount)} ${person.tiedCount===1?'other':'others'} tied`,'relationship-tie'));
      }
      card.append(section);
    }
    grid.append(card);
  }
  target.append(grid);
}
function medal(profile,key) {
  return profile?.totals?.coverage?.['medals.total']>0?profile.totals.medals?.[key]||0:null;
}
function medalSum(profile,pattern) {
  return profile?.totals?.coverage?.['medals.total']>0?Object.entries(profile.totals.medals||{}).filter(([key])=>pattern.test(key)).reduce((sum,[,count])=>sum+count,0):null;
}
function stat(target,label,value,detail='') {
  const item=el('div',undefined,'game-stat total-card');
  item.append(el('div',number(value),'total-value'),el('div',label,'total-label'));
  if(detail)item.title=detail;
  target.append(item);return item;
}
function metric(target,profile,key,label) {
  return stat(target,label,knownTotal(profile,key),`${number(profile?.totals?.coverage?.[key]||0)} matches with this counter`);
}
export function renderPlayerOverview(target,extra,profile,playlist) {
  target.replaceChildren();extra.replaceChildren();
  const primary=el('div',undefined,'overview-primary stat-grid');
  metric(primary,profile,'combat.kills','Kills');metric(primary,profile,'combat.assists','Assists');metric(primary,profile,'combat.deaths','Deaths');
  if(playlist==='arena')stat(primary,'Wins',profile.ratios?.winRate?.coveredMatches>0?profile.ratios.winRate.numerator:null,'Wins from matches with a verified player result');
  else metric(primary,profile,'royale.wins',playlist==='arena_royale'?'Wins':'Royale wins');
  stat(primary,'Avg. damage',average(profile,'combat.damage'),'Damage per match with recorded damage');
  stat(primary,'Killstreak medals',medalSum(profile,/^MD_Killstreak_\d+$/i),'Native killstreak medal awards');
  const middle=el('div',undefined,'overview-secondary stat-grid');
  const medals=playlist==='arena_royale'?
    [['Top 3','MD_Hangman_Top3'],['Top 5','MD_Hangman_Top5'],['Long-range medals','MD_LongDistanceKill'],['Hazard kills','MD_Hangman_HazardKill'],['Rounds survived',null],['Revives',null]]:
    [['First blood','MD_FirstBlood'],['Revenge','MD_RevengeKill'],['Ended killstreaks','MD_KillStreak_EndStreak'],['Avengers','MD_AvengerKill'],['Long-range medals','MD_LongDistanceKill'],['Headshot kills',null]];
  for(const[label,key]of medals) {
    if(label==='Headshot kills')metric(middle,profile,'combat.headshot_kills',label);
    else stat(middle,label,key?medal(profile,key):null,key?'Native medal awards':'Not collected yet');
  }
  target.append(primary,middle);
  const awards=el('div',undefined,'overview-secondary stat-grid');
  for(const[key,label]of [['performance.mvps','MVPs'],['performance.team_mvps','Team MVPs'],['performance.best_on_team','Best on team'],['social.teabags','Teabags'],['combat.quick_swap_kills','Quick-swap kills']])metric(awards,profile,key,label);
  target.append(awards);
  const bottom=el('div',undefined,'overview-bottom');
  for(const[label,items]of [
    ['Multikills',[['Double','MD_Multikill_2'],['Triple','MD_Multikill_3'],['Quad','MD_Multikill_4']]],
    ['Portal stats',[['Flank kills','MD_PortalFlankKill'],['Through portal','MD_ThroughPortalKill'],['Portal kills',null]]],
  ]) {
    const group=el('section',undefined,'overview-group'),grid=el('div',undefined,'stat-grid');
    for(const[name,key]of items) {
      if(name==='Portal kills')metric(grid,profile,'combat.portal_kills',name);
      else stat(grid,name,key?medal(profile,key):null,key?'Native medal awards':'Not collected yet');
    }
    group.append(grid,el('h3',label));bottom.append(group);
  }
  target.append(bottom);
  for(const[label,items]of [
    ['Weapons & portals',[['combat.shots_fired','Shots fired'],['combat.hits','Hits'],['combat.precision_hits','Precision hits'],['combat.reloads','Reloads'],['portals.fired','Portals fired'],['portals.placed','Portals placed']]],
    ['Match averages & activity',[[null,'Avg. kills','combat.kills'],[null,'Avg. deaths','combat.deaths'],[null,'Avg. assists','combat.assists'],['combat.damage','Damage'],['medals.total','Medals'],['experience.xp','XP']]],
  ]) {
    const group=el('section',undefined,'profile-stat-group game-panel'),grid=el('div',undefined,'stat-grid');
    group.append(el('h3',label),grid);
    for(const[key,name,avg]of items)key?metric(grid,profile,key,name):stat(grid,name,average(profile,avg),'Average over matches with this counter');
    extra.append(group);
  }
}
function svgNode(name,attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const[key,value]of Object.entries(attrs))node.setAttribute(key,String(value));
  return node;
}
function ring(percentage) {
  const svg=svgNode('svg',{viewBox:'0 0 200 200','aria-hidden':'true',class:'performance-ring'});
  svg.append(svgNode('circle',{cx:100,cy:100,r:90,class:'ring-track'}));
  const length=2*Math.PI*90;
  const arc=svgNode('circle',{cx:100,cy:100,r:90,class:'ring-accent',transform:'rotate(-90 100 100)'});
  // KDA has no fixed maximum; its arc is decorative, never a percentage scale.
  arc.setAttribute('stroke-dasharray',percentage===null?`${length*.79} ${length}`:`${length*percentage/100} ${length}`);
  svg.append(arc,svgNode('circle',{cx:100,cy:100,r:84,class:'ring-inner'}));return svg;
}
export function renderPlayerPerformance(target,profile,playlist) {
  target.replaceChildren();
  for(const[primary,secondary,percentage]of [['kda','kdr',false],['shotAccuracy','headshotAccuracy',true]]) {
    const group=el('figure',undefined,'performance-gauge'),copy=el('div',undefined,'gauge-copy');
    const value=profile.ratios?.[primary];let arc=null;
    if(percentage)arc=value?.coveredMatches>0&&value.denominator>0&&value.numerator<=value.denominator?100*value.numerator/value.denominator:0;
    else if(!value?.coveredMatches)arc=0;
    group.append(ring(arc));
    for(const[key,small]of [[primary,false],[secondary,true]]) {
      const definition={kda:['KDA ratio','(Kills + assists) ÷ deaths'],kdr:['KD ratio','Kills ÷ deaths'],shotAccuracy:['Shot accuracy','Hits ÷ shots fired'],headshotAccuracy:['Headshot %','Precision hits ÷ shots fired']}[key];
      const summary=profile.ratios?.[key],covered=summary?.coveredMatches||0;
      const item=el('div',undefined,small?'gauge-stat gauge-secondary':'gauge-stat');item.dataset.ratio=key;
      item.append(el('div',ratioValue(summary,percentage),'ratio-value'),el('div',definition[0],'ratio-label'),el('div',`${number(covered)} matched ${covered===1?'match':'matches'}`,'ratio-coverage'),el('span',definition[1],'ratio-formula sr-only'));
      item.title=definition[1]+'. Uses only matches with all required counters.';copy.append(item);
    }
    group.append(copy);target.append(group);
    if(percentage&&value?.denominator>0&&value.numerator>value.denominator)target.append(el('p','Native hit counting can differ by weapon.','ratio-note'));
  }
  const footer=el('div',undefined,'performance-summary');
  const matches=profile.matchCount??knownTotal(profile,'matches');
  footer.append(el('strong',number(matches)),el('span','Recorded matches'));
  if(playlist==='global'&&profile.distribution) {
    const mix=el('div',undefined,'playlist-mix'),total=Object.values(profile.distribution).reduce((a,b)=>a+b,0);
    for(const[key,label]of [['arena','Arena'],['arena_royale','Arena Royale'],['other','Other']]) {
      const count=profile.distribution[key]||0;if(!count)continue;
      mix.append(el('span',`${label} ${number(100*count/total)}%`,'mix-'+key));
    }
    footer.append(mix);
  }
  const efficiency=el('div',undefined,'performance-efficiency');
  for(const[key,label,percentage,formula]of [['winRate','Win rate',true,'Wins ÷ matches with a verified player result; draws count as non-wins'],['portalAccuracy','Portal accuracy',true,'Portals placed ÷ portals fired']]) {
    const item=el('div');item.dataset.ratio=key;
    item.append(el('strong',ratioValue(profile.ratios?.[key],percentage),'ratio-value'),el('span',label,'ratio-label'));item.title=formula;
    efficiency.append(item);
  }
  footer.append(efficiency);
  target.append(footer);
}
export function renderPlayerXP(target,summary,matches,onMatch) {
  target.replaceChildren();summary.textContent='';
  const recent=[...matches].slice(0,10).reverse();
  if(!recent.length){target.append(el('p','No recorded matches yet.','empty'));return;}
  const known=recent.map(m=>m.metrics?.['experience.xp']).filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0);
  const max=Math.max(1,...known),average=known.length?known.reduce((a,b)=>a+b,0)/known.length:null;
  if(average!==null){summary.textContent=`Average ${number(average)} XP`;summary.title=`${known.length} recent matches with recorded XP`;}
  const chart=el('div',undefined,'xp-chart');chart.style.setProperty('--xp-columns',String(recent.length));
  if(average!==null){const line=el('div',undefined,'xp-average');line.style.bottom=`${22+130*average/max}px`;line.append(el('span','AVG'));chart.append(line);}
  recent.forEach((match,index)=>{
    const value=match.metrics?.['experience.xp'],valid=typeof value==='number'&&Number.isFinite(value)&&value>=0;
    const button=el('button',undefined,'xp-column');button.type='button';
    button.title=`${match.modeLabel||modeLabel(match.mode)} · ${mapLabel(match.map)} · ${number(value)} XP`;
    button.setAttribute('aria-label',`Open match ${index+1}: ${button.title}`);
    const slot=el('span',undefined,'xp-bar-slot'),bar=el('span',undefined,valid?'xp-bar':'xp-bar xp-unknown');
    bar.style.height=valid?`${Math.max(1,100*value/max)}%`:'3px';bar.append(el('span',number(value),'xp-value'));slot.append(bar);
    button.append(slot,el('span',String(index+1),'xp-index'));button.addEventListener('click',()=>onMatch(match.id));chart.append(button);
  });
  target.append(chart);
}
