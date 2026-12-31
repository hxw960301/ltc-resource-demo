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

import {review,change,totals} from '../engine.mjs'
const sample=(i=0)=>review(recommend(cases[i],rules))
test('空白與非清單理由不得改動方案',()=>{
  const s=sample()
  for(const op of ['remove','swap']) for(const code of ['', 'other'])
    assert.throws(()=>change(s,0,op,code))
  assert.deepEqual(s,sample())
})
test('替換和換回都記錄異動',()=>{
  const s=sample()
  change(s,0,'swap','R01')
  assert.deepEqual(totals(s).sums.get('次'),[300,600])
  change(s,0,'swap','R02')
  assert.deepEqual(totals(s),totals(sample()))
  assert.deepEqual(s.history.map(e=>e.after),['止滑墊購置','浴室扶手安裝'])
})
test('移除後保留唯讀項目且不計費',()=>{
  const s=sample()
  change(s,1,'remove','R03')
  assert.equal(s.items.length,2)
  assert.equal(totals(s).sums.has('月'),false)
  for(const op of ['remove','swap']) assert.throws(()=>change(s,1,op,'R01'))
  assert.equal(s.history.length,1)
})
test('同單位加總，不同單位分列',()=>{
  const s=review(recommend({...cases[0],needs:rules.map(r=>r.need)},rules))
  assert.deepEqual(totals(s).sums,new Map([['月',[700,1300]],['次',[1500,3100]],['餐',[90,130]]]))
})
test('給付內不計費，未知價格列為待確認',()=>{
  const s=sample(1)
  assert.equal(totals(s).sums.size,1)
  change(s,s.items.findIndex(r=>r.unit),'swap','R04')
  assert.deepEqual(totals(s),{sums:new Map(),pending:['到宅陪伴活動']})
})
test('重新產生不保留先前紀錄',()=>{
  const s=sample()
  change(s,0,'remove','R01')
  assert.equal(sample().history.length,0)
  assert.equal(sample().items[0].removed,false)
})
