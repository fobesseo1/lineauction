import test from 'node:test';
import assert from 'node:assert/strict';
import {newGroups,twinsMessage} from './complex-twins.mjs';

const c=(kapt_code,name,o={})=>({kapt_code,name,sido:'서울특별시',sigungu:'성북구',dong:'하월곡동',households:198,approved_on:'1996-12-03',latitude:37.6012345,longitude:127.0412345,...o});

test('a place with two codes is new until every code is in complex_aliases',()=>{
 const list=[c('A2','하월곡아남'),c('A1','하월곡아남아파트'),c('A3','다른 단지',{households:300})];
 assert.deepEqual(newGroups(list,new Set()).map(g=>g.complexes.map(x=>x.kapt_code)),[['A1','A2']]);
 assert.equal(newGroups(list,new Set(['A1'])).length,1);
 assert.equal(newGroups(list,new Set(['A1','A2'])).length,0);
});

test('coordinates match to 5 decimals and the 준공 year, not the day',()=>{
 assert.equal(newGroups([c('A1','x'),c('A2','y',{latitude:37.601234,approved_on:'1996-01-01'})],new Set()).length,1);
 assert.equal(newGroups([c('A1','x'),c('A2','y',{latitude:37.60129})],new Set()).length,0);
 assert.equal(newGroups([c('A1','x'),c('A2','y',{latitude:null})],new Set()).length,0);
});

test('message names the new codes',()=>{
 const m=twinsMessage(newGroups([c('A1','하월곡아남아파트'),c('A2','하월곡<아남>')],new Set(['A1'])));
 assert.match(m,/새 묶음 1개/);
 assert.match(m,/하월곡아남아파트 A1 \/ 하월곡&lt;아남&gt; A2 \(새\)/);
});
