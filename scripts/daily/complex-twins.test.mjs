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

// The 23 groups judged by hand on 2026-12-02 (lineestate request 20) with that day's evidence: the rules
// must give every one the same answer (lineestate request 21).
import {readFileSync} from 'node:fs';
import {judgeGroup} from './complex-twins.mjs';
test('the rules reproduce all 23 hand-judged groups',()=>{
 const {groups}=JSON.parse(readFileSync(new URL('./fixtures/complex-twins-answers.json',import.meta.url),'utf8'));
 const wrong=Object.entries(groups).filter(([,g])=>{const j=judgeGroup(g.codes);return !j||j.relation!==g.expected.relation||(j.relation==='same'&&j.canonical!==g.expected.canonical);}).map(([k])=>k);
 assert.equal(Object.keys(groups).length,23);
 assert.deepEqual(wrong,[]);
});

test('a group no rule settles stays unjudged',()=>{
 assert.equal(judgeGroup([{kapt_code:'A1',sale_type:'분양',dongs:[],deals:0},{kapt_code:'A2',sale_type:'분양',dongs:[],deals:0}]),null);
 assert.equal(judgeGroup([{kapt_code:'A1',sale_type:'분양',dongs:['101동'],deals:5},{kapt_code:'A2',sale_type:'분양',dongs:['101동'],deals:0}]).canonical,'A1');
 assert.equal(judgeGroup([{kapt_code:'A1',sale_type:'분양',dongs:['제1동'],deals:5},{kapt_code:'A2',sale_type:'분양',dongs:['1동','상가동'],deals:0}]).relation,'same');
});
