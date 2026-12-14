import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {renderPlayerOverview} from '../assets/player-view.js';
import {statDefinition} from '../assets/leaderboards.js';
import {renderMatches} from '../assets/view.js';

test('new native stats have distinct leaderboard metrics and preserve archives',()=>{
 assert.equal(statDefinition('mvps').live,'performance.mvps');
 assert.equal(statDefinition('mvps').legacy,'mvps');
 assert.equal(statDefinition('teabags').live,'social.teabags');
 assert.equal(statDefinition('teabags').legacy,'teabags');
 assert.equal(statDefinition('quick_swap_kills').live,'combat.quick_swap_kills');
 assert.equal(statDefinition('portal_kills').live,'combat.portal_kills');
 assert.equal(statDefinition('headshot_kills').live,'combat.headshot_kills');
 assert.equal(statDefinition('team_mvps').live,'performance.team_mvps');
});

test('player awards and headshot kills show their own known totals and explicit zeros',()=>{
 const dom=new JSDOM('<div id="overview"></div><div id="extra"></div>');globalThis.document=dom.window.document;
 try {
  const overview=document.getElementById('overview'),extra=document.getElementById('extra');
  const values={'combat.headshot_kills':4,'performance.mvps':1,'performance.team_mvps':2,'performance.best_on_team':2,'social.teabags':0,'combat.quick_swap_kills':3,'combat.portal_kills':2};
  renderPlayerOverview(overview,extra,{totals:{totals:values,coverage:Object.fromEntries(Object.keys(values).map(k=>[k,1]))}},'arena');
  const result=Object.fromEntries([...overview.querySelectorAll('.total-card')].map(card=>[card.querySelector('.total-label').textContent,card.querySelector('.total-value').textContent]));
  assert.equal(result['Headshot kills'],'4');assert.equal(result.MVPs,'1');assert.equal(result['Team MVPs'],'2');assert.equal(result.Teabags,'0');assert.equal(result['Quick-swap kills'],'3');assert.equal(result['Portal kills'],'2');
  renderPlayerOverview(overview,extra,{totals:{totals:{},coverage:{}}},'arena');
  assert.equal([...overview.querySelectorAll('.total-card')].find(card=>card.textContent.includes('Teabags')).querySelector('.total-value').textContent,'—');
 } finally {delete globalThis.document;dom.window.close();}
});

test('expanded match scoreboards expose new stats only when present',()=>{
 const dom=new JSDOM('<div id="target"></div>');globalThis.document=dom.window.document;
 try {
  const target=document.getElementById('target');
  renderMatches(target,[{id:'match',mode:'tdm',map:'Abyss',players:[{displayName:'Alice',metrics:{'performance.mvps':1,'combat.headshot_kills':3,'social.teabags':0,'combat.quick_swap_kills':3,'combat.portal_kills':2}}]}]);
  assert.match(target.textContent,/MVPs/);assert.match(target.textContent,/Headshot kills/);assert.match(target.textContent,/Teabags/);
 } finally {delete globalThis.document;dom.window.close();}
});
