import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cases,recommend,cost} from '../engine.mjs'
const rules=JSON.parse(readFileSync(new URL('../rules.json',import.meta.url)))
for(const p of cases) test(p.title,()=>{
  const result=recommend(p,rules)
  assert.equal(result.length,p.needs.length)
  assert.ok(result.every(r=>r.options.length===2 && r.reasons.length))
  assert.ok(result.every((r,i)=>!i || r.score<=result[i-1].score))
})
test('低預算優先較低價',()=>assert.equal(recommend(cases[2],rules).find(r=>r.need==='餐飲').options[0][0],'社區共餐'))
test('停用與權重',()=>{
  assert.equal(recommend(cases[0],rules)[0].need,'居家安全')
  assert.equal(recommend(cases[0],rules.map(r=>({...r,enabled:false}))).length,0)
  assert.equal(recommend(cases[0],[{...rules[0],weight:200},rules[1]])[0].need,'行動協助')
})
test('費用標示',()=>{
  assert.equal(cost(null,null),'給付內服務示意')
  assert.equal(cost('月',null),'自費待確認')
  assert.match(cost('餐',[50,80]),/50–80／餐/)
})
