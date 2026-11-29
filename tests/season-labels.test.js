import test from 'node:test';
import assert from 'node:assert/strict';
import {archivePeriodLabel,hasSeason0} from '../assets/leaderboards.js';
test('combined historical label uses Season 0 only for the selected stat with rows',()=>{
 const data={boards:[{category:'stats',period:'season_0',stat:'kills',rows:[{rank:1}]},{category:'stats',period:'season_0',stat:'mvps',rows:[]}]};
 assert.equal(archivePeriodLabel('all',hasSeason0(data,'stats','kills')),'Season 0 - 2 (before P2P)');
 for(const [category,stat] of [['stats','mvps'],['stats','portal_kills'],['ranked','kills']])assert.equal(archivePeriodLabel('all',hasSeason0(data,category,stat)),'Season 1 - 2 (before P2P)');
 assert.equal(hasSeason0(null,'stats','kills'),false);
});
