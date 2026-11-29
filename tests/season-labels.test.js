import test from 'node:test';
import assert from 'node:assert/strict';
import {archivePeriodLabel,hasSeason0} from '../assets/leaderboards.js';
test('combined historical label uses Season 0 only for the selected stat with rows',()=>{
 const data={boards:[{category:'stats',period:'season_0',stat:'kills',rows:[{rank:1}]},{category:'stats',period:'season_0',stat:'mvps',rows:[]}]};
 assert.equal(archivePeriodLabel('all',hasSeason0(data,'stats','kills')),'Season 0 - 2 (before P2P)');
 for(const [category,stat] of [['stats','mvps'],['stats','portal_kills'],['ranked','kills']])assert.equal(archivePeriodLabel('all',hasSeason0(data,category,stat)),'Season 1 - 2 (before P2P)');
 assert.equal(hasSeason0(null,'stats','kills'),false);
});
import {historicalStats} from '../assets/leaderboards.js';
test('historical statistic availability is scoped to the selected season and nonempty boards',()=>{
 const data={boards:[{category:'stats',period:'season_1',stat:'kills',rows:[{rank:1}]},{category:'stats',period:'season_1',stat:'mvps',rows:[]},{category:'stats',period:'season_2',stat:'mvps',rows:[{rank:1}]},{category:'ranked',period:'season_1',stat:'teabags',rows:[{rank:1}]}]};
 assert.deepEqual(historicalStats(data,'season_1').map(s=>s.key),['kills']);
 assert.deepEqual(historicalStats(data,'season_2').map(s=>s.key),['mvps']);
});
