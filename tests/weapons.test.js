import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {renderWeaponTable} from '../assets/weapons.js';
import {renderMatches} from '../assets/view.js';

function fixture(){return {profile:'weapon-stats-v1',rows:[
 {item:'a',name:'Cadence',matches:2,counts:{shotsFired:10,hits:5,precisionHits:0,reloads:1},coverage:{shotsFired:2},ratios:{shotAccuracy:{numerator:5,denominator:10,coveredMatches:2},headshotAccuracy:{numerator:0,denominator:10,coveredMatches:1}}},
 {item:'b',name:'Pulse',matches:1,counts:{shotsFired:0,reloads:0,kills:0},ratios:{shotAccuracy:{numerator:0,denominator:0,coveredMatches:1}}}
],omittedItems:0};}
function mount(fn){const dom=new JSDOM('<div id="target"></div>');globalThis.document=dom.window.document;try{fn(dom.window,document.getElementById('target'));}finally{delete globalThis.document;dom.window.close();}}

test('weapon table preserves zeros, missing values and undefined accuracy',()=>mount((w,target)=>{
 renderWeaponTable(target,fixture());const rows=target.querySelectorAll('tbody tr');
 assert.equal(rows[0].children[2].textContent,'—');assert.equal(rows[1].children[2].textContent,'0');
 assert.equal(rows[0].children[9].textContent,'50.0%');assert.equal(rows[0].children[10].textContent,'0.0%');assert.equal(rows[1].children[9].textContent,'—');
 assert.match(rows[0].children[9].title,/2 matches with both counters/);
}));
test('weapon tables support search and numeric sorting without rendering names as HTML',()=>mount((w,target)=>{
 const data=fixture();data.rows.push({...data.rows[0],name:'<img src=x onerror=alert(1)>',counts:{shotsFired:20}});renderWeaponTable(target,data);
 assert.equal(target.querySelector('img'),null);const buttons=target.querySelectorAll('th button');buttons[5].click();
 assert.equal(target.querySelector('tbody tr td').textContent,'<img src=x onerror=alert(1)>');
 const search=target.querySelector('input');search.value='pULse';search.dispatchEvent(new w.Event('input'));
 assert.equal(target.querySelectorAll('tbody tr').length,1);assert.equal(target.querySelector('tbody tr td').textContent,'Pulse');
 search.value='no matches';search.dispatchEvent(new w.Event('input'));assert.equal(target.querySelector('.table-wrap').hidden,true);
}));
test('empty old profiles and bounded-variant notices remain explicit',()=>mount((w,target)=>{
 renderWeaponTable(target,undefined);assert.match(target.textContent,/No weapon statistics/);
 const data=fixture();data.omittedItems=5;renderWeaponTable(target,data);assert.match(target.textContent,/5 additional weapon variants/);
}));
test('match weapon breakdowns select each player and support personal recent rows',()=>mount((w,target)=>{
 const match={id:'match',mode:'tdm',map:'Abyss',players:[{displayName:'Alice',metrics:{},weaponStats:fixture()},{displayName:'Bob',metrics:{},weaponStats:{rows:[{name:'Blink',matches:1,counts:{shotsFired:3}}]}}]};
 renderMatches(target,[match]);const select=target.querySelector('select');assert.ok(select);select.value='1';select.dispatchEvent(new w.Event('change'));assert.match(target.querySelector('.match-weapons').textContent,/Blink/);
 renderMatches(target,[{id:'personal',mode:'tdm',map:'Abyss',displayName:'Alice',metrics:{},weaponStats:fixture()}],true);
 assert.match(target.querySelector('.match-weapons').textContent,/Cadence/);
}));
