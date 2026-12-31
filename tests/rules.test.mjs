import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {displayedCapacity,comparison,networkRules,filterNetwork,recommend,cost} from '../engine.mjs'
const data=JSON.parse(readFileSync(new URL('../rules.json',import.meta.url)))
const {cases}=data
const rules=networkRules(data,'A')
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
  s.items.find(i=>i.unit).options[1][1]=null // 未報價的邊界測試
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
  s.items.find(i=>i.unit).options[1][1]=null // 未報價的邊界測試
  change(s,s.items.findIndex(i=>i.unit),'swap','服務區域不符')
  const data=familyPlan(s)
  assert.equal(data.services.filter(i=>i.covered).length,2)
  assert.deepEqual(data.pending,['到宅陪伴活動（每次）'])
  assert.equal(data.sums.size,0)
})

import {createHash} from 'node:crypto'
const blocked=JSON.parse(readFileSync(new URL('./blocked.json',import.meta.url))).entries
function hasBlocked(value,entries=blocked){
  const text=value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const digests=new Set(entries.map(e=>e[1]))
  for(const size of new Set(entries.map(e=>e[0]))){
    for(let i=0;i<=text.length-size;i++){
      if(digests.has(createHash('sha256').update(text.slice(i,i+size)).digest('hex')))return true
    }
  }
  return false
}
const regions=['臺北市','南投縣']
test('縣市只出現在指定欄位，匯入與資源使用相同地區',()=>{
  assert.deepEqual(data.offices.map(o=>o.area),regions)
  assert.deepEqual([...new Set(data.sampleRows.map(row=>row.area))].sort(),[...regions].sort())
  for(const area of regions){
    const rows=filterNetwork(data.resources,{area})
    assert.ok(rows.length && rows.length<data.resources.length)
    assert.ok(rows.every(r=>r.areas.includes(area)))
  }
})
test('虛構命名、黑名單與聯絡資料防漏',()=>{
  assert.ok(data.notice.startsWith('除縣市名稱外，全部為虛構'))
  assert.equal(new Set(data.resources.map(r=>r.name)).size,32)
  assert.ok(blocked.length>=60)
  assert.ok(hasBlocked('虛構島・示 範坊',[[2,createHash('sha256').update('示範').digest('hex')]]))
  for(const r of data.resources){
    assert.match(r.name,/^虛構島・(棉鯨踏月|豆星織雲|柚舟拾光|栗鹿聽潮)(輔具坊|安居工坊|照顧站|陪伴室|喘息小屋|食堂|接送隊|鄰里客廳)$/)
    assert.equal(r.contact,'（示意）聯絡窗口')
  }
  const raw=JSON.stringify(data)
  const screened=structuredClone(data)
  for(const item of [...screened.offices,...screened.sampleRows]) delete item.area
  for(const resource of screened.resources) delete resource.areas
  const otherFields=JSON.stringify(screened)
  assert.equal(hasBlocked(otherFields),false)
  for(const region of regions) assert.ok(!otherFields.includes(region))
  assert.doesNotMatch(raw,/https?:|www\.|@|\d{5}|\d+號|路\d|街\d|醫院|政府|股份有限公司|統編/)
})
test('八類各四筆，必填欄位、名額、區域與給付限制',()=>{
  const cats=['輔具','居家改造','給付內長照服務','社區據點','自費服務','交通','餐飲','喘息']
  assert.equal(data.resources.length,32)
  assert.equal(new Set(data.resources.map(r=>r.id)).size,32)
  for(const category of cats)assert.equal(filterNetwork(data.resources,{category}).length,4)
  for(const r of data.resources){
    for(const key of ['id','name','category','description','service','contact'])assert.ok(r[key]?.trim())
    assert.ok(r.areas.length && r.areas.every(a=>regions.includes(a)))
    assert.ok(['已簽約','尚未建立合作'].includes(r.partnership))
    assert.ok(['可接案','名額已滿','暫停接案'].includes(r.capacity))
    if(['給付內長照服務','交通','喘息'].includes(r.category)){
      assert.ok(Number.isInteger(r.rank))
      assert.ok(!('price' in r || 'unit' in r))
    }else{
      assert.ok(['一次性','每次','每日','每月'].includes(r.unit))
      assert.ok(r.price.length===2 && r.price.every(Number.isFinite) && r.price[1]>=r.price[0] && r.price[0]>0)
    }
  }
})
test('兩單位的推薦均符合服務區域、名額與給付輪派順序',()=>{
  for(const o of data.offices){
    const plans=recommend({...cases[0],needs:rules.map(r=>r.need)},networkRules(data,o.id))
    assert.equal(plans.length,8)
    for(const plan of plans){
      if(plan.rotation){
        assert.deepEqual(plan.rotation.map(r=>r.rank),[1,2,3])
        assert.ok(plan.rotation.every(r=>r.areas.includes(o.area)&&r.partnership==='已簽約'))
        assert.equal(plan.rotation.filter(r=>r.capacity==='可接案').length,1)
        assert.ok(plan.options.every(option=>!option[1]&&!option[2]))
      }else for(const [,price,r] of plan.options){
        assert.equal(r.capacity,'可接案')
        assert.ok(r.areas.includes(o.area))
        assert.equal(plan.unit,r.unit)
        assert.deepEqual(price,r.price)
      }
    }
  }
})
for(const p of cases)test(p.title+'：故事與單位切換',()=>{
  assert.ok(p.story.length>=80&&p.story.length<=120)
  const [a,b]=data.offices.map(o=>recommend(p,networkRules(data,o.id)))
  assert.notDeepEqual(a.map(i=>i.options[0][0]).sort(),b.map(i=>i.options[0][0]).sort())
  assert.notDeepEqual(a.map(i=>i.score),b.map(i=>i.score))
  const text=comparison(p,data,'A')
  assert.ok(a.some(i=>text.includes(i.options[0][0])))
  assert.ok(b.some(i=>text.includes(i.options[0][0])))
})
test('未合作提醒隨調整更新，四種單位不混算',()=>{
  const s=sample()
  assert.equal(familyPlan(s).services[0].unconfirmed,false)
  change(s,0,'swap','家屬偏好')
  assert.equal(familyPlan(s).services[0].unconfirmed,true)
  const b=review(recommend({...cases[0],needs:rules.map(r=>r.need)},networkRules(data,'B')))
  assert.deepEqual([...totals(b).sums],[['一次性',[900,1800]],['每次',[350,580]],['每日',[40,48]],['每月',[600,1050]]])
})

test('未合作資源名額一律待確認，不得計入可接案或其他已知狀態',()=>{
  const pending=data.resources.filter(r=>r.partnership==='尚未建立合作')
  assert.equal(pending.length,11)
  assert.ok(pending.every(r=>displayedCapacity(r)==='待確認'))
  assert.deepEqual(filterNetwork(data.resources,{capacity:'待確認'}),pending)
  for(const capacity of ['可接案','名額已滿','暫停接案']){
    const expected=data.resources.filter(r=>r.partnership==='已簽約'&&r.capacity===capacity)
    assert.deepEqual(filterNetwork(data.resources,{capacity}),expected)
  }
  assert.equal(filterNetwork(data.resources,{capacity:'可接案'}).length,15)
})

import {demoBatch,previewRows} from '../engine.mjs'
test('內建九列只有摘要和模擬同意標記，預覽分出六、二、一',()=>{
  const rows=previewRows(data)
  assert.equal(rows.length,9)
  for(const {row} of rows) assert.deepEqual(Object.keys(row).sort(),['age','area','budget','care','consent','home','level','needs','period'])
  assert.deepEqual(rows.filter(r=>r.status==='通過').map(r=>r.number),[1,4,5,7,8,9])
  assert.deepEqual(rows.filter(r=>r.status==='欄位錯誤').map(r=>r.number),[2,6])
  assert.deepEqual(rows.filter(r=>r.status==='缺少同意').map(r=>r.number),[3])
})
test('未預覽不能確認，確認只加入通過列，重複確認與撤銷不影響原個案',()=>{
  const before=structuredClone(data)
  const batch=demoBatch(data)
  assert.deepEqual(batch.confirm(),[])
  batch.load()
  assert.deepEqual(batch.added,[])
  const imported=batch.confirm()
  assert.equal(imported.length,6)
  assert.ok(imported.every(p=>!('consent' in p)&&!('name' in p)))
  for(const p of imported){
    const office=data.offices.find(o=>o.area===p.area)
    assert.equal(recommend(p,networkRules(data,office.id)).length,p.needs.length)
  }
  assert.deepEqual(batch.confirm(),[])
  assert.equal(batch.undo(),6)
  assert.equal(batch.undo(),0)
  assert.equal(batch.added.length,0)
  assert.deepEqual(data,before)
  batch.load()
  assert.equal(batch.confirm().length,6)
  assert.equal(demoBatch(data).added.length,0)
})
test('固定選項、額外欄位與缺少同意檢查，確認時重新驗證',()=>{
  for(const patch of [{age:''},{area:''},{level:0},{needs:[]},{needs:['其他']},{home:''},{care:''},{budget:''},{period:''},{extra:'x'},{consent:'true'},{consent:undefined}]){
    const input={...data,sampleRows:[{...data.sampleRows[0],...patch}]}
    assert.notEqual(previewRows(input)[0].status,'通過')
  }
  const input=structuredClone(data)
  const batch=demoBatch(input)
  batch.load()
  input.sampleRows[0].consent=false
  assert.equal(batch.confirm().length,5)
})
