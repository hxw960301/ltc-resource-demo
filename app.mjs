import {officeDescription,billingLabels,billingLabel,displayedCapacity,comparison,networkRules,filterNetwork,recommend,cost,reasons,review,change,totals,familyPlan} from './engine.mjs'
const form=document.querySelector('form'), output=document.querySelector('#result')
function element(parent,tag,text='') {
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}
async function start(){
  const data=await (await fetch('./rules.json')).json()
  const {cases,offices,resources}=data
  const officePicker=document.querySelector('#office')
  let office=offices[0], rules=networkRules(data,office.id), chosen=cases[0]
  for(const o of offices) officePicker.add(new Option(o.name+' · '+o.area,o.id))
  const network=document.querySelector('#network')
  const filters=document.querySelector('#filters')
  const count=document.querySelector('#count')
  const grid=document.querySelector('#cards')
  const notice='實際額度以照管核定為準'
  const categorySelect=filters.elements.category
  for(const category of new Set(resources.map(r=>r.category))) categorySelect.add(new Option(category,category))
  function badge(parent,label,kind=''){
    element(parent,'span',label).className='badge '+kind
  }
  function status(parent,r){
    const bar=element(parent,'div')
    bar.className='badges'
    badge(bar,r.partnership,r.partnership==='已簽約'?'signed':'unsigned')
    const capacity=displayedCapacity(r)
    badge(bar,capacity,{'待確認':'pending-status','可接案':'available','名額已滿':'full','暫停接案':'paused'}[capacity])
  }
  function renderNetwork(){
    const rows=filterNetwork(resources,Object.fromEntries(new FormData(filters)))
    count.textContent='顯示 '+rows.length+' / '+resources.length+' 筆 · 可接案 '+rows.filter(r=>displayedCapacity(r)==='可接案').length+' 筆'
    grid.replaceChildren()
    if(!rows.length) element(grid,'p','沒有符合條件的資源。請調整條件，或按「清除篩選」。')
    for(const r of rows){
      const card=element(grid,'article')
      const line=element(card,'div')
      line.className='row'
      element(line,'b',r.category)
      if(r.rank) badge(line,'輪派名單 · 第 '+r.rank+' 順位','rank')
      element(card,'h2',r.name)
      element(card,'p',r.areas.join('、')+'　·　'+r.contact).className='meta'
      status(card,r)
      element(card,'h3',r.service)
      element(card,'p',r.description)
      element(card,'strong',r.rank?'給付內｜'+notice:cost(billingLabel(r.unit,r),r.price)).className='quote'
    }
  }
  filters.onchange=renderNetwork
  document.querySelector('#clear').onclick=()=>{filters.reset();renderNetwork()}
  let opener
  function route(){
    const open=location.hash==='#network'
    if(open){
      workspace.hidden=footer.hidden=family.hidden=true
      network.hidden=false
      renderNetwork()
      document.querySelector('#return').focus({preventScroll:true})
      window.scrollTo(0,0)
    }else if(!network.hidden){
      network.hidden=true
      workspace.hidden=footer.hidden=false
      const target=opener||document.querySelector('#browse')
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'center'})
    }
  }
  function linkToNetwork(link,category=''){
    link.href='#network'
    link.onclick=()=>{
      opener=link
      filters.reset()
      if(category){
        categorySelect.value=category
        filters.elements.area.value=office.area
      }
    }
  }
  linkToNetwork(document.querySelector('#browse'))
  document.querySelector('#return').onclick=()=>{location.hash=opener?.id==='browse'?'home':'result'}
  window.addEventListener('hashchange',route)
  function providerLine(card,provider){
    const box=element(card,'div')
    box.className='provider'
    element(box,'p',provider.name+' · '+office.area)
    status(box,provider)
    if(provider.partnership==='尚未建立合作')
      element(box,'p','須由個管師人工確認合作意願與名額，尚未完成轉介。').className='caution'
  }
  function officeText(needs){
    description=officeDescription(office,needs)
    const current=resources.filter(r=>r.areas.includes(office.area))
    document.querySelector('#difference').textContent=office.name+'（模擬）｜'+description
    document.querySelector('#availability').textContent=office.area+' · '+current.length+' 筆資源，其中 '+current.filter(r=>displayedCapacity(r)==='可接案').length+' 筆可接案'
  }
  const picker=element(form,'div')
  picker.className='picker'
  const story=element(form,'div')
  story.className='story'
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
  let state,contrast,description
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
  function showCosts(container,sums,pending){
    for(const label of billingLabels){
      const line=element(container,'div')
      line.className='row'
      element(line,'span',label)
      const range=sums.get(label)
      element(line,'strong',range?'NT$ '+range.join('–'):'—')
    }
    if(pending.length) element(container,'p','待確認，未計入：'+pending.join('、')).className='pending'
    if(!sums.size && !pending.length) element(container,'p','目前無已知自費金額。')
  }
  function showFamily(){
    const {services,sums,pending,alternatives}=familyPlan(state)
    if(!services.length) return
    const sheet=document.querySelector('#sheet')
    sheet.replaceChildren()
    const head=element(sheet,'div')
    head.className='row'
    element(head,'b','長照資源整合平台　／　v0.5.4')
    element(head,'time',new Date().toLocaleDateString('zh-TW',{year:'numeric',month:'2-digit',day:'2-digit'}))
    element(sheet,'h1','家屬說明頁')
    const details=element(sheet,'div')
    details.className='family-details'
    element(details,'strong','辦理單位　'+office.name)
    element(details,'span','示範個案代碼　'+chosen.code)
    element(sheet,'p','為您的家人整理了 '+services.length+' 項服務建議。請先向個管師確認時間、費用和名額。')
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
    showCosts(bill,sums,pending)
    element(bill,'p','每項先按一個單位估算。不同計價單位分開列出，請依實際使用量估算支出。')
    if(services.some(s=>s.covered))
      element(sheet,'p','給付內服務未列入自費小計。實際額度以照管核定為準，服務單位依輪派與名額安排。')
    element(bill,'p','以上金額僅供示範，並非正式報價。')
    if(services.some(s=>s.unconfirmed)) element(sheet,'p','部分服務尚未建立合作，請由個管師人工確認後再安排。')
    if(alternatives.length){
      const box=element(sheet,'section')
      box.className='alternatives'
      element(box,'h2','備選服務')
      element(box,'p','下列服務尚未安排，費用未計入。想更換服務，請先洽個管師。')
      const list=element(box,'ul')
      for(const option of alternatives){
        element(list,'li',option.need+'｜'+option.name+(option.unconfirmed?'（尚未建立合作，須確認）':''))
      }
    }
    element(sheet,'p','聯絡窗口　____________________').className='contact-line'
    element(sheet,'p','本頁使用虛構資料，僅供參考，不能作為給付核定或預約證明。').className='notice'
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
    element(heading,'h2','推薦套餐與審核')
    element(heading,'span','採用 '+active+' 項 · 已移除 '+(state.items.length-active)+' 項')
    if(contrast){
      const difference=element(output,'div')
      difference.className='compare'
      element(difference,'b','換個單位，服務有什麼不同？')
      element(difference,'p',contrast)
      element(difference,'small',office.name+'｜'+description)
    }
    element(output,'p','以下是示範價格，實際費用請向服務單位確認。')
    if(!state.items.length) return element(output,'p','請勾選至少一項主要需求。')
    const columns=element(output,'div')
    columns.className='columns'
    const list=element(columns,'div')
    list.id='review'
    list.tabIndex=-1
    state.items.forEach((item,index)=>{
      const card=element(list,'article')
      card.tabIndex=-1
      const [name,range,provider]=item.options[item.selected]
      const [alt,price,backup]=item.options[1-item.selected]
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
      element(card,'strong',cost(billingLabel(item.unit,provider),range))
      if(provider) providerLine(card,provider)
      element(card,'p',(item.selected?'原方案':'備選')+'｜'+alt+' · '+cost(billingLabel(item.unit,backup),price))
      if(backup) providerLine(card,backup)
      element(card,'p','原先推薦的理由：'+item.reasons.join('、'))
      if(!item.unit){
        element(card,'h3','輪派名單 · '+office.area)
        for(const r of item.rotation){
          const row=element(card,'div')
          row.className='rotation'
          element(row,'span',r.rank+'．'+r.name)
          status(row,r)
        }
        element(card,'p','不指定單位，不計入自費。實際額度以照管核定為準。')
      }
      const category=provider?.category||item.rotation[0].category
      linkToNetwork(element(card,'a','查看'+category+'資源'),category)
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
    showCosts(summary,sums,pending)
    element(summary,'small','每項以一個單位估算。「—」表示沒有可計入的金額。給付內服務不計入。')
    if(active){
      const open=element(side,'button','開啟家屬說明頁')
      open.id='openFamily'
      open.onclick=showFamily
    }else element(side,'p','目前沒有採用的服務。請重新選擇個案或調整需求。')
    const log=element(side,'div')
    log.className='history'
    element(log,'h3','修改紀錄 · '+state.history.length+' 筆')
    element(log,'p','紀錄只保留到本次瀏覽結束，不作為正式稽核證明。')
    state.history.forEach(({before,after,code},i)=>{
      const line=element(log,'div')
      element(line,'strong',(i+1)+'. '+before+' → '+after)
      element(line,'p',code)
    })
  }
  function update(){
    const fieldsData=new FormData(form)
    const profile={...Object.fromEntries(fieldsData),needs:fieldsData.getAll('needs')}
    officeText(profile.needs)
    story.replaceChildren()
    element(story,'b',chosen.title+' · 虛構故事')
    element(story,'p',chosen.story)
    element(story,'small','目前評估｜第 '+profile.level+' 級 · '+profile.home+' · '+profile.care+' · 預算'+profile.budget+' · '+(profile.needs.join('、')||'未選需求'))
    contrast=comparison(profile,data,office.id)
    state=review(recommend(profile,rules))
    render()
  }
  function choose(profile){
    chosen=profile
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
  officePicker.onchange=()=>{
    office=offices.find(o=>o.id===officePicker.value)
    rules=networkRules(data,office.id)
    update()
  }
  choose(cases[0])
  route()
  setupTour(data.tour,renderNetwork)
}
start().catch(()=>output.textContent='示範資料載入失敗，請重新整理頁面。')

function setupTour(copy,renderNetwork){
  const get=id=>document.getElementById(id)
  const trigger=get('start-tour'),panel=get('tour'),spot=get('spotlight')
  const next=get('tour-next'),prev=get('tour-prev'),skip=get('tour-skip')
  const home=get('home'),network=get('network'),family=get('family')
  const header=document.querySelector('header'),footer=document.querySelector('footer')
  const pages=[home,network,family,footer]
  let origin,index,target
  trigger.textContent=copy.start
  trigger.setAttribute('aria-description',copy.name)
  prev.textContent=copy.previous
  skip.textContent=copy.skip
  trigger.hidden=false

  // Use the space above the panel, even for targets near the end of the document.
  function position(){
    if(!panel.open) return
    const top=header.getBoundingClientRect().bottom+16
    const bottom=panel.getBoundingClientRect().top-16
    const room=bottom-top
    const detail=target.querySelector('h3,select,h1,button')
    const focus=target.getBoundingClientRect().height>room && detail ? detail : target
    const box=focus.getBoundingClientRect()
    const anchor=top+Math.max(0,(room-box.height)/2)
    window.scrollTo(0,Math.max(0,window.scrollY+box.top-anchor))
    const rect=focus.getBoundingClientRect()
    const pad=6
    Object.assign(spot.style,{
      left:(rect.left-pad)+'px',top:(rect.top-pad)+'px',
      width:(rect.width+2*pad)+'px',height:(Math.min(rect.height,Math.max(1,room))+2*pad)+'px'
    })
  }
  function show(n){
    index=n
    const step=copy.steps[n]
    const directory=step.page==='network'
    home.hidden=directory
    network.hidden=!directory
    family.hidden=footer.hidden=true
    if(directory && !get('cards').childElementCount) renderNetwork()
    const match=document.querySelector(step.target)
    target=match||get('result').firstElementChild
    get('tour-progress').textContent=copy.progress.replace('{n}',n+1).replace('{total}',copy.steps.length)
    get('tour-title').textContent=step.title
    get('tour-text').textContent=match?step.text:step.empty
    prev.disabled=n===0
    next.textContent=n===copy.steps.length-1?copy.finish:copy.next
    if(!panel.open) panel.showModal()
    if(n===0 || !panel.contains(document.activeElement)) next.focus({preventScroll:true})
    position()
  }
  function end(){
    if(!origin) return
    spot.hidden=true
    pages.forEach((page,i)=>page.hidden=origin.hidden[i])
    document.body.classList.remove('touring')
    panel.close()
    trigger.focus({preventScroll:true})
    window.scrollTo(origin.x,origin.y)
    origin=null
  }
  trigger.onclick=()=>{
    if(origin) return
    origin={hidden:pages.map(page=>page.hidden),x:window.scrollX,y:window.scrollY}
    document.body.classList.add('touring')
    spot.hidden=false
    show(0)
  }
  next.onclick=()=>index===copy.steps.length-1?end():show(index+1)
  prev.onclick=()=>{if(index>0) show(index-1)}
  skip.onclick=end
  panel.oncancel=e=>{e.preventDefault();end()}
  panel.onkeydown=e=>{
    if(!['Escape','ArrowLeft','ArrowRight','Tab'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if(e.key==='Escape') end()
    else if(e.key==='ArrowRight') next.click()
    else if(e.key==='ArrowLeft') prev.click()
    else{
      const buttons=[skip,prev,next].filter(b=>!b.disabled)
      const i=buttons.indexOf(document.activeElement)
      buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus({preventScroll:true})
    }
  }
  window.addEventListener('resize',position)
  window.addEventListener('hashchange',end,{capture:true})
}
