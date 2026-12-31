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
test('低預算優先較低價',()=>assert.equal(recommend(cases[2],rules).find(r=>r.need==='餐飲').options[0][0],'社區共餐（每日一餐）'))
test('停用與權重',()=>{
  assert.equal(recommend(cases[0],rules)[0].need,'居家安全')
  assert.equal(recommend(cases[0],rules.map(r=>({...r,enabled:false}))).length,0)
  assert.equal(recommend(cases[0],[{...rules[0],weight:200},rules[1]])[0].need,'行動協助')
})
test('費用標示',()=>{
  assert.equal(cost(null,null),'給付內服務示意')
  assert.equal(cost('每月',null),'自費待確認／每月')
  assert.match(cost('每日',[50,80]),/50–80／每日/)
})

import {review,change,totals,reasons} from '../engine.mjs'
const sample=(i=0)=>review(recommend(cases[i],rules))
test('空白與非清單理由不得改動方案',()=>{
  const s=sample()
  for(const op of ['remove','swap']) for(const code of ['', 'other'])
    assert.throws(()=>change(s,0,op,code))
  assert.deepEqual(s,sample())
})
test('替換和換回都記錄異動',()=>{
  const s=sample()
  change(s,0,'swap','預算限制')
  assert.deepEqual(totals(s).sums.get('一次性'),[300,600])
  change(s,0,'swap','家屬偏好')
  assert.deepEqual(totals(s),totals(sample()))
  assert.deepEqual(s.history.map(e=>e.after),['止滑墊購置','浴室扶手安裝'])
})
test('移除後保留唯讀項目且不計費',()=>{
  const s=sample()
  change(s,1,'remove','已自行安排')
  assert.equal(s.items.length,2)
  assert.equal(totals(s).sums.has('每月'),false)
  for(const op of ['remove','swap']) assert.throws(()=>change(s,1,op,'預算限制'))
  assert.equal(s.history.length,1)
})
test('同單位加總，不同單位分列',()=>{
  const s=review(recommend({...cases[0],needs:rules.map(r=>r.need)},rules))
  assert.deepEqual(totals(s).sums,new Map([['每月',[700,1300]],['一次性',[1200,2600]],['每次',[300,500]],['每日',[90,130]]]))
})
test('給付內不計費，未知價格列為待確認',()=>{
  const s=sample(1)
  assert.equal(totals(s).sums.size,1)
  change(s,s.items.findIndex(r=>r.unit),'swap','照顧安排無法配合')
  assert.deepEqual(totals(s),{sums:new Map(),pending:['到宅陪伴活動（每次）']})
})
test('重新產生不保留先前紀錄',()=>{
  const s=sample()
  change(s,0,'remove','預算限制')
  assert.equal(sample().history.length,0)
  assert.equal(sample().items[0].removed,false)
})

test('四種計價單位，購置與安裝採一次性，供餐採每日',()=>{
  assert.deepEqual(new Set(rules.map(r=>r.unit).filter(Boolean)),new Set(['一次性','每次','每日','每月']))
  const s=sample()
  assert.equal(s.items[0].unit,'一次性')
  change(s,0,'swap','家屬偏好')
  assert.deepEqual(totals(s).sums.get('一次性'),[300,600])
  assert.equal(totals(s).sums.has('每次'),false)
  assert.deepEqual(totals(sample(2)).sums.get('每日'),[50,80])
})
test('八種描述性理由可用，拒絕數字編號',()=>{
  const allowed=['預算限制','家屬偏好','服務量能不足','服務區域不符','不符合實際需求','安全或使用條件不適合','照顧安排無法配合','已自行安排']
  assert.deepEqual([...reasons],allowed)
  for(const label of allowed){
    const s=sample()
    change(s,0,'swap',label)
    change(s,0,'remove',label)
    assert.deepEqual(s.history.map(e=>e.code),[label,label])
  }
  assert.throws(()=>change(sample(),0,'remove','R'+'01'))
})

import {familyPlan} from '../engine.mjs'
test('家屬頁僅列採用中服務，排除備選、移除與內部紀錄',()=>{
  const s=sample()
  change(s,0,'swap','預算限制')
  change(s,1,'remove','家屬偏好')
  const data=familyPlan(s)
  assert.deepEqual(data.services.map(x=>x.name),['止滑墊購置'])
  assert.deepEqual([...data.sums],[['一次性',[300,600]]])
  assert.doesNotMatch(JSON.stringify(data),/家屬偏好|浴室扶手|移位輔具|預算限制|history/)
  change(s,0,'remove','已自行安排')
  assert.equal(familyPlan(s).services.length,0)
})
test('家屬頁區分給付、待確認與已知費用',()=>{
  const s=sample(1)
  change(s,s.items.findIndex(i=>i.unit),'swap','服務區域不符')
  const data=familyPlan(s)
  assert.equal(data.services.filter(i=>i.covered).length,2)
  assert.deepEqual(data.pending,['到宅陪伴活動（每次）'])
  assert.equal(data.sums.size,0)
})
