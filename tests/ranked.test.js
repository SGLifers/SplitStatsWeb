import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {normalizeRanked,loadRanked} from '../assets/ranked.js';
const snapshot=JSON.parse(await readFile('data/p2p-ranked.json','utf8'));

test('ranked adapter preserves Unicode, duplicate entries, ties, zero and negative scores',()=>{
 const data=normalizeRanked(snapshot),points=data.boards.find(b=>b.id==='points').rows,duels=data.boards.find(b=>b.id==='duels').rows;
 assert.equal(points[0].displayName,"ʕ'•ᴥ•ʔYimmᵘʷᵘ雑魚");
 assert.deepEqual(points.filter(r=>r.displayName==='Kr33d').map(r=>[r.rank,r.value]),[[32,19654],[35,12220]]);
 assert.deepEqual(points.slice(28,30).map(r=>[r.rank,r.value]),[[29,27972],[30,27972]]);
 assert.deepEqual(points.slice(-3).map(r=>r.value),[0,0,0]);assert.deepEqual(duels.slice(-2).map(r=>r.value),[-90,-628]);
 const invalid=structuredClone(snapshot);invalid.boards[0].rows[0].value='848532';assert.throws(()=>normalizeRanked(invalid));
 invalid.boards.pop();assert.throws(()=>normalizeRanked(invalid));
});

test('configured HTTPS API uses the same ranked contract and sends no credentials',async()=>{
 const beforeFetch=globalThis.fetch,beforeLocation=globalThis.location,calls=[];
 globalThis.location={href:'https://example.test/SplitStatsWeb/',origin:'https://example.test'};
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url==='site-config.json'?{rankedDataUrl:'https://api.example.test/ranked'}:snapshot};};
 try {
   const result=await loadRanked({force:true});assert.equal(result.boards[0].rows.length,43);
   assert.equal(calls[1].url,'https://api.example.test/ranked');assert.equal(calls[1].options.credentials,'omit');assert.equal(calls[1].options.cache,'reload');
 } finally {globalThis.fetch=beforeFetch;if(beforeLocation===undefined)delete globalThis.location;else globalThis.location=beforeLocation;}
});


test('ranked identities require explicit valid public IDs rather than name inference',()=>{
 const data=normalizeRanked(snapshot),points=data.boards[0].rows;
 assert.ok(points[31].playerId);assert.equal(points[34].playerId,undefined);
 assert.equal(new Set(data.boards.flatMap(b=>b.rows.map(r=>r.playerId).filter(Boolean))).size,39);
 const invalid=structuredClone(snapshot);invalid.boards[0].rows[0].playerId='1566111408989409312';
 assert.throws(()=>normalizeRanked(invalid));
});
