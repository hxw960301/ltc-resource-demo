import {cases,recommend,cost} from './engine.mjs'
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
  function update(){
    const data=new FormData(form)
    const profile={...Object.fromEntries(data),needs:data.getAll('needs')}
    const plans=recommend(profile,rules)
    output.replaceChildren()
    element(output,'h3','推薦方案 · '+plans.length+' 項')
    if(!plans.length) element(output,'p','請勾選至少一項主要需求。')
    for(const plan of plans){
      const item=element(output,'article')
      element(item,'b',plan.need)
      plan.options.forEach(([name,range],i)=>{
        element(item,i?'p':'h3',(i?'備選｜':'主方案｜')+name+' · '+cost(plan.unit,range))
      })
      element(item,'p','推薦原因｜'+plan.reasons.join('、'))
      if(!plan.unit){
        element(item,'p','符合條件的虛構單位輪派順序（主方案與備選各自適用）')
        element(item,'p','① 青禾站（名額已滿） → ② 松果站（暫停接案） → ③ 晴川站（可接案）')
        element(item,'p','不指定單位，不計入自費。實際額度以照管核定為準。')
      }
    }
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
