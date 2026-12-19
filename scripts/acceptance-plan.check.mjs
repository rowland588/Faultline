import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {plan} from './acceptance-plan.mjs';

test('every shard independently resolves the same complete list, including new stories',()=>{
  const names=['doc-shape','new-story','log-shape','calc-shape','unknown-test','video-study','two'];
  for(const n of [1,2,3,6,7]){
    const groups=plan(names,n);
    assert.equal(groups.length,n);
    assert.ok(groups.every(group=>group.length));
    assert.deepEqual(groups.flat().sort(),names.slice().sort());
    assert.deepEqual(plan(names,n),groups);
  }
  assert.throws(()=>plan(names,0));
  assert.throws(()=>plan(names,8));
  assert.throws(()=>plan(['a','a'],1));
  assert.throws(()=>plan(['a','../b'],1));
});

test('the measured heavy stories start early and the six two-worker loads balance',()=>{
  const seconds=JSON.parse(readFileSync(new URL('./acceptance-seconds.json',import.meta.url),'utf8'));
  const groups=plan(Object.keys(seconds),6);
  const times=groups.map(group=>{
    const workers=[0,0];
    for(const story of group){
      workers[workers[0]<=workers[1]?0:1]+=seconds[story];
    }
    return Math.max(...workers);
  });
  const lowerBound=Object.values(seconds).reduce((a,b)=>a+b)/12;
  assert.ok(Math.max(...times)<lowerBound*1.05,JSON.stringify(times));
});
