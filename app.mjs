import {cases,recommend,cost,reasons,review,change,totals,familyPlan} from './engine.mjs'
const form=document.querySelector('form'), output=document.querySelector('#result')
function element(parent,tag,text='') {
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}
async function start(){
  const rules=await (await fetch('./rules.json')).json()
  const picker=element(form,'div')
  picker.className='picker'
  const fields=element(form,'div')
  fields.className='fields'
  for(const [key,name,values] of [
    ['level','長照需要等級',[1,2,3,4,5,6,7,8]],
    ['home','居住環境',cases.map(p=>p.home)],
    ['care','照顧者狀況',cases.map(p=>p.care)],
    ['budget','每月預算',['低','中','高']]
  ]) {
    const select=element(element(fields,'label',name),'select')
    select.name=key
    for(const v of values) select.add(new Option(key==='level'?'第 '+v+' 級':v,v))
  }
  const needs=element(form,'fieldset')
  element(needs,'legend','主要需求（可複選）')
  for(const rule of rules){
    const label=element(needs,'label')
    const box=element(label,'input')
    Object.assign(box,{type:'checkbox',name:'needs',value:rule.need})
    label.append(rule.need)
  }
  const dialog=document.querySelector('dialog')
  const reason=dialog.querySelector('select')
  const confirmButton=dialog.querySelector('#apply')
  for(const label of reasons) reason.add(new Option(label,label))
  reason.onchange=()=>confirmButton.disabled=!reason.value
  dialog.querySelector('#cancel').onclick=()=>dialog.close()
  let state
  const family=document.querySelector('#family')
  const workspace=document.querySelector('main')
  const footer=document.querySelector('footer')
  const printButton=document.querySelector('#print')
  printButton.onclick=()=>window.print()
  function closeFamily(){
    family.hidden=true
    workspace.hidden=footer.hidden=false
    document.querySelector('#openFamily').focus()
    document.querySelector('#result').scrollIntoView()
  }
  document.querySelector('#back').onclick=closeFamily
  document.addEventListener('keydown',event=>{
    if(!family.hidden && event.key==='Escape') closeFamily()
  })
  function showFamily(){
    const {services,sums,pending}=familyPlan(state)
    if(!services.length) return
    const sheet=document.querySelector('#sheet')
    sheet.replaceChildren()
    const head=element(sheet,'div')
    head.className='row'
    element(head,'b','長照資源整合平台　／　v0.4')
    element(head,'time',new Date().toLocaleDateString('zh-TW',{year:'numeric',month:'2-digit',day:'2-digit'}))
    element(sheet,'h1','家屬說明頁')
    element(sheet,'p','以下是為您的家人整理的 '+services.length+' 項服務建議。請與個管師確認服務時間、實際費用及可用名額。')
    const list=element(sheet,'div')
    list.className='services'
    for(const service of services){
      const line=element(list,'div')
      element(line,'span',service.need)
      element(line,'strong',service.name)
      element(line,'span',service.price)
    }
    const bill=element(sheet,'div')
    bill.className='bill'
    element(bill,'h2','預估自費小計')
    for(const [unit,range] of sums){
      const line=element(bill,'div')
      line.className='row'
      element(line,'span',unit)
      element(line,'strong','NT$ '+range.join('–'))
    }
    if(!sums.size) element(bill,'p','目前沒有已知的自費金額。')
    for(const name of pending) element(bill,'p',name+'：費用待確認，未計入小計。')
    element(bill,'p','每項以一個計價單位估算。不同單位分開列示，實際支出依使用次數或天數而定。')
    if(services.some(s=>s.covered))
      element(sheet,'p','給付內服務未列入自費小計。實際額度以照管核定為準，服務單位依輪派與名額安排。')
    element(sheet,'p','虛構示意資料，僅供展示。此頁僅供參考，不能作為給付核定或服務預約證明。').className='notice'
    workspace.hidden=footer.hidden=true
    family.hidden=false
    sheet.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  function request(index,action){
    const item=state.items[index]
    const from=item.options[item.selected][0]
    const remove=action==='remove'
    dialog.querySelector('h2').textContent=remove?'移除服務':'更換服務'
    dialog.querySelector('p').textContent=remove?from+' 將保留為唯讀紀錄，不再計費。':from+' → '+item.options[1-item.selected][0]
    reason.value=''
    confirmButton.disabled=true
    confirmButton.textContent=remove?'確認移除':'確認更換'
    confirmButton.onclick=()=>{
      change(state,index,action,reason.value)
      dialog.close()
      render()
      output.querySelectorAll('article')[index].focus({preventScroll:true})
    }
    dialog.showModal()
  }
  function render(){
    output.replaceChildren()
    const active=state.items.filter(item=>!item.removed).length
    const heading=element(output,'div')
    heading.className='row'
    element(heading,'h2','方案審核')
    element(heading,'span','採用 '+active+' 項 · 已移除 '+(state.items.length-active)+' 項')
    if(!state.items.length) return element(output,'p','請勾選至少一項主要需求。')
    const columns=element(output,'div')
    columns.className='columns'
    const list=element(columns,'div')
    list.id='review'
    list.tabIndex=-1
    state.items.forEach((item,index)=>{
      const card=element(list,'article')
      card.tabIndex=-1
      const [name,range]=item.options[item.selected]
      const [alt,price]=item.options[1-item.selected]
      const top=element(card,'div')
      top.className='row'
      element(top,'b',item.need)
      element(top,'span',item.removed?'已移除 · 唯讀':item.selected?'已改用備選':'主方案').className='badge'
      element(card,'h3',name)
      if(item.removed){
        card.className='removed'
        const entry=state.history.find(e=>e.before===name&&e.after==='已移除')
        element(card,'p','移除理由：'+entry.code)
        return
      }
      element(card,'strong',cost(item.unit,range))
      element(card,'p',(item.selected?'原方案':'備選')+'｜'+alt+' · '+cost(item.unit,price))
      element(card,'p','原推薦原因｜'+item.reasons.join('、'))
      if(!item.unit){
        element(card,'p','虛構單位輪派順序：① 青禾站（名額已滿） → ② 松果站（暫停接案） → ③ 晴川站（可接案）')
        element(card,'p','不指定單位，不計入自費。實際額度以照管核定為準。')
      }
      const actions=element(card,'div')
      actions.className='actions'
      element(actions,'button',item.selected?'換回原方案':'換成備選').onclick=()=>request(index,'swap')
      element(actions,'button','移除').onclick=()=>request(index,'remove')
    })
    const side=element(columns,'div')
    side.className='side'
    const summary=element(side,'div')
    summary.className='summary'
    summary.setAttribute('role','status')
    element(summary,'h3','預估自費小計')
    const {sums,pending}=totals(state)
    for(const [unit,range] of sums){
      const line=element(summary,'div')
      line.className='row'
      element(line,'span',unit)
      element(line,'strong','NT$ '+range.join('–'))
    }
    if(!sums.size) element(summary,'p','目前無已知自費金額')
    for(const name of pending) element(summary,'p',name+'：待確認')
    element(summary,'small','每項以一單位示意。給付內服務與待確認金額不列入小計。')
    if(active){
      const open=element(side,'button','開啟家屬說明頁')
      open.id='openFamily'
      open.onclick=showFamily
    }else element(side,'p','目前沒有採用的服務。請重新選擇個案或調整需求。')
    const log=element(side,'div')
    log.className='history'
    element(log,'h3','修改紀錄 · '+state.history.length+' 筆')
    element(log,'p','示範紀錄，僅存於本次瀏覽，不是正式稽核證據')
    state.history.forEach(({before,after,code},i)=>{
      const line=element(log,'div')
      element(line,'strong',(i+1)+'. '+before+' → '+after)
      element(line,'p',code)
    })
  }
  function update(){
    const data=new FormData(form)
    const profile={...Object.fromEntries(data),needs:data.getAll('needs')}
    state=review(recommend(profile,rules))
    render()
  }
  function choose(profile){
    for(const key of ['level','home','care','budget']) form.elements[key].value=profile[key]
    for(const box of needs.querySelectorAll('input')) box.checked=profile.needs.includes(box.value)
    for(const button of picker.children) button.setAttribute('aria-pressed',button.textContent===profile.title)
    update()
  }
  for(const p of cases){
    const btn=element(picker,'button',p.title)
    btn.type='button'
    btn.onclick=()=>choose(p)
  }
  form.onchange=()=>{
    for(const button of picker.children) button.setAttribute('aria-pressed','false')
    update()
  }
  choose(cases[0])
}
start().catch(()=>output.textContent='示範資料載入失敗，請重新整理頁面。')
