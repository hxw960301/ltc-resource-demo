export function networkRules(data,officeId){
  const office=data.offices.find(o=>o.id===officeId)
  if(!office) throw new Error('找不到示範單位')
  return data.rules.map(rule=>{
    const pool=data.resources.filter(r=>r.category===rule.category && r.areas.includes(office.area))
    const weight=rule.weight+(office.weights[rule.need]||0)
    if(rule.services){
      const rotation=pool.filter(r=>r.partnership==='已簽約').sort((a,b)=>a.rank-b.rank)
      return {...rule,weight,rotation,unit:null,primary:rule.services[0],alternative:rule.services[1],
        enabled:rule.enabled&&rotation.some(r=>r.capacity==='可接案')}
    }
    const providers=pool.filter(r=>r.capacity==='可接案').sort((a,b)=>a.priority-b.priority)
    const [a,b]=providers
    if(!b) return {...rule,enabled:false}
    if(a.unit!==b.unit) throw new Error('同組備選的計價單位不一致')
    return {...rule,weight,providers,unit:a.unit,primary:a.service,price:a.price,alternative:b.service,other:b.price}
  })
}

// Keep the simulated scheduling constraint separate from a confirmed opening.
export function displayedCapacity(resource){
  return resource.partnership==='已簽約' ? resource.capacity : '待確認'
}

export function filterNetwork(resources,filters){
  return resources.filter(r=>Object.entries(filters).every(([key,value])=>
    !value || (key==='area'?r.areas.includes(value):key==='capacity'?displayedCapacity(r)===value:r[key]===value)))
}

export function recommend(profile, rules) {
  return rules.filter(r=>r.enabled && profile.needs.includes(r.need)).map(r=>{
    const reasons=[r.reason]
    let score=r.weight
    function boost(condition,text) {
      if(condition) {score+=25; reasons.push(text)}
    }
    boost(profile.home==='居家有障礙' && r.need==='居家安全','住家有障礙')
    boost(profile.home==='獨居' && r.need==='社區支持','獨居需要定期聯繫')
    boost(profile.care==='照顧者年長' && r.need==='喘息','照顧者年長，需要固定替手時間')
    boost(profile.care==='缺乏固定照顧者' && r.need==='餐飲','缺乏固定照顧者')
    boost(profile.level>=5 && r.need==='日常照顧','示範需要等級較高')
    if(profile.care==='家屬可部分協助' && r.need==='行動協助') reasons.push('家屬只能部分協助，先試租再決定')
    if(profile.home==='獨居' && r.need==='交通') reasons.push('獨居且外出不易，預先安排接送')
    const cheaper=profile.budget==='低' && r.other && r.price && r.other[1]<r.price[0]
    if(profile.budget==='低' && (cheaper || r.price?.[1]<r.other?.[0])) reasons.push('預算低，優先列出較低價選項')
    const options=[[r.primary,r.price,r.providers?.[0]],[r.alternative,r.other,r.providers?.[1]]]
    if(cheaper) options.reverse()
    return {rotation:r.rotation,need:r.need,score,reasons,unit:r.unit,options}
  }).sort((a,b)=>b.score-a.score)
}

export function comparison(profile,data,officeId) {
  const other=data.offices.find(o=>o.id!==officeId)
  const current=recommend(profile, networkRules(data,officeId))
  const alternate=recommend(profile, networkRules(data,other.id))
  const alternateByNeed=new Map(alternate.map(plan=>[plan.need,plan]))
  for(const plan of current){
    const match=alternateByNeed.get(plan.need)
    if(!match) continue
    const from=plan.options[0][0], to=match.options[0][0]
    if(from!==to) return '以'+plan.need+'為例：這裡優先推薦「'+from+'」，換到'+other.name+'則推薦「'+to+'」。'
  }
  if(current.length) return '兩個單位推薦的服務類別相同，輪派名單或可用資源依地區而異。'
  return ''
}

export function officeDescription(office,needs){
  return office.note+Object.entries(office.details)
    .filter(([need])=>needs.includes(need)).map(([,text])=>text).join('')
}

export const billingLabels=['一次性','每日','每月','每次','每次到府']
export function billingLabel(unit,provider){
  return unit==='每次' && provider?.visit ? '每次到府' : unit
}

export function cost(unit,range) {
  if(!unit) return '給付內服務示意'
  return range ? '自費約 NT$ '+range.join('–')+'／'+unit : '自費待確認／'+unit
}

export const reasons = new Set([
  "預算限制",
  "家屬偏好",
  "服務量能不足",
  "服務區域不符",
  "不符合實際需求",
  "安全或使用條件不適合",
  "照顧安排無法配合",
  "已自行安排"
])

export function review(plans) {
  return {items:plans.map(plan=>({...plan,selected:0,removed:false})),history:[]}
}

export function change(state,index,action,code) {
  const item=state.items[index]
  if(!item || item.removed || !reasons.has(code) || !['swap','remove'].includes(action))
    throw new Error('請確認操作與理由')
  const before=item.options[item.selected][0]
  if(action==='remove') item.removed=true
  else item.selected=1-item.selected
  const after=item.removed?'已移除':item.options[item.selected][0]
  state.history.push({before,after,code})
}

export function totals({items}) {
  const sums=new Map(), pending=[]
  for(const item of items){
    if(item.removed || !item.unit) continue
    const [name,range,provider]=item.options[item.selected]
    const label=billingLabel(item.unit,provider)
    if(!range || provider?.partnership==='尚未建立合作'){
      pending.push(name+'（'+label+'）')
      continue
    }
    const [min,max]=sums.get(label)??[0,0]
    sums.set(label,[min+range[0],max+range[1]])
  }
  return {sums:new Map(billingLabels.filter(unit=>sums.has(unit)).map(unit=>[unit,sums.get(unit)])),pending}
}

export function familyPlan(state) {
  const services=state.items.filter(item=>!item.removed).map(item=>{
    const [name,range,provider]=item.options[item.selected]
    return {unconfirmed:provider?.partnership==='尚未建立合作',need:item.need,name,price:cost(billingLabel(item.unit,provider),range),covered:!item.unit}
  })
  const {sums,pending}=totals(state)
  const alternatives=[]
  for(const item of state.items){
    if(item.removed) continue
    const option=item.options[1-item.selected]
    if(!option) continue
    const [name,,provider]=option
    alternatives.push({need:item.need,name,unconfirmed:provider?.partnership==='尚未建立合作'})
  }
  return {services,sums,pending,alternatives}
}

// Only the bundled demonstration rows reach this in-memory workflow.
export function previewRows(data) {
  const fields=['age','area','level','needs','home','care','budget','period','consent']
  return data.sampleRows.map((row,i)=>{
    let error=''
    if(Object.keys(row).some(key=>!fields.includes(key))) error='有範本以外的欄位。'
    else if(!['65–74 歲','75–84 歲','85 歲以上'].includes(row.age)) error='請使用範本的年齡區間。'
    else if(!data.offices.some(o=>o.area===row.area)) error='縣市不在示範清單內。'
    else if(!Number.isInteger(row.level)||row.level<1||row.level>8) error='長照等級只能選第 1 至 8 級。'
    else if(!Array.isArray(row.needs)||!row.needs.length||!row.needs.every(n=>data.rules.some(r=>r.need===n))) error='需求必須從清單選取至少一項。'
    else if(!data.cases.some(p=>p.home===row.home)) error='居住環境不在選項內。'
    else if(!data.cases.some(p=>p.care===row.care)) error='照顧者狀況不在選項內。'
    else if(!['低','中','高'].includes(row.budget)) error='預算請選低、中或高。'
    else if(row.period!=='每月') error='預算期間缺漏或不符，這份範例須填「每月」。'
    const status=row.consent!==true?'缺少同意':error?'欄位錯誤':'通過'
    const detail=status==='缺少同意'?'未附有效同意證明，整列跳過。':error||'欄位完整，示範同意齊備。'
    return {number:i+1,row,status,detail}
  })
}

export function demoBatch(data){
  let phase='empty',added=[]
  return {
    get phase(){return phase},
    get added(){return added.slice()},
    load(){
      if(phase!=='empty') return []
      phase='preview'
      return previewRows(data)
    },
    confirm(){
      if(phase!=='preview') return []
      added=previewRows(data).filter(x=>x.status==='通過').map(({row,number})=>{
        const {age,area,level,needs,home,care,budget,period}=row
        return {age,area,level,needs:[...needs],home,care,budget,period,
          code:'IMP-'+String(number).padStart(2,'0'),
          title:'匯入 '+String(number).padStart(2,'0')+'｜'+needs[0],
          story:[age,area,'第 '+level+' 級',home,care,period+'預算'+budget,needs.join('、')].join(' · ')}
      })
      phase='done'
      return this.added
    },
    undo(){
      if(phase!=='done') return 0
      const count=added.length
      phase='empty'
      added=[]
      return count
    }
  }
}
