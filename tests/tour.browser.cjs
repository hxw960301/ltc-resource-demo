// Optional development check: node tests/tour.browser.cjs
// The browser receives only the four local site files. No application server is needed.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { tour } = require('../rules.json')
const base = 'https://demo.invalid/'
const types = {'index.html':'text/html; charset=utf-8','app.mjs':'text/javascript','engine.mjs':'text/javascript','rules.json':'application/json'}

async function exercise(browser,width,height){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000,
    reducedMotion:width===375?'reduce':'no-preference'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>{
    const url=route.request().url()
    const file=url.slice(base.length)||'index.html'
    if(!url.startsWith(base)||!Object.hasOwn(types,file)||route.request().method()!=='GET'){
      errors.push(url)
      return route.abort()
    }
    return route.fulfill({path:path.join(__dirname,'..',file),contentType:types[file]})
  })
  const at=selector=>page.locator(selector)
  const press=key=>page.keyboard.press(key)
  async function hit(selector){
    // Tap the sticky button in place so the test driver never scrolls it into view.
    if(selector==='#start-tour'){
      const box=await at(selector).boundingBox()
      const x=box.x+box.width/2,y=box.y+box.height/2
      assert(y>0 && y<height)
      return width<1000?page.touchscreen.tap(x,y):page.mouse.click(x,y)
    }
    return width<1000?at(selector).tap():at(selector).click()
  }
  const current=()=>page.evaluate(()=>({
    controls:[...document.querySelectorAll('select,input')].map(n=>[n.value,n.checked]),
    chosen:document.querySelector('.picker [aria-pressed=true]')?.textContent,
    story:document.querySelector('.story').innerText,
    review:document.querySelector('#result').textContent,
    sheet:document.querySelector('#sheet').textContent,
    pages:['home','network','family'].map(id=>document.getElementById(id).hidden),
    hash:location.hash,scroll:scrollY
  }))
  async function restored(previous){
    assert.equal(await at('#tour').isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'start-tour')
    const after=await current()
    for(const key of Object.keys(previous)) assert.deepEqual(after[key],previous[key],key)
  }
  await page.goto(base)
  await at('#start-tour').waitFor()
  assert(!await at('#tour').isVisible())
  assert.equal(await at('#start-tour').innerText(),tour.start)
  assert.match(await at('header .tag').innerText(),/v0[.]5[.]4/)
  assert.match(await at('footer span').innerText(),/v0[.]5[.]4/)
  assert.equal(await at('#tour').getAttribute('aria-modal'),'true')
  assert.equal(await at('#tour-progress').getAttribute('role'),'status')
  assert.equal(await at('#tour [aria-live]').getAttribute('aria-live'),'polite')
  const initial=await current()
  await at('#start-tour').focus()
  await press('Enter')
  assert(await at('#tour-prev').isDisabled())
  await press('ArrowRight')
  await press('ArrowLeft')
  assert.equal(await at('#tour-title').innerText(),tour.steps[0].title)
  await press('Escape')
  await restored(initial)
  await hit('#start-tour')
  for(const [i,step] of tour.steps.entries()){
    assert.equal(await at('#tour-progress').innerText(),'第 '+(i+1)+' 步／共 7 步')
    assert.equal(await at('#tour-title').innerText(),step.title)
    assert.equal(await at('#tour-text').innerText(),step.text)
    assert(await at(step.target).first().isVisible())
    const target=await at(step.target).first().boundingBox()
    const box=await at('#tour').boundingBox()
    const mask=await at('#spotlight').boundingBox()
    const head=await at('header').boundingBox()
    assert(target.y>=head.height && target.y+target.height<=box.y,'target obscured: '+step.target)
    assert(mask.y<=target.y && mask.y+mask.height>=target.y+target.height-1,step.target)
    assert(box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=height+1)
    if(width===375) assert(Math.abs(box.y+box.height-height)<1)
    assert(await page.evaluate(()=>{
      const panel=document.querySelector('#tour')
      return panel.contains(document.activeElement)&&document.documentElement.scrollWidth<=innerWidth&&
        panel.scrollWidth<=panel.clientWidth&&panel.scrollHeight<=panel.clientHeight
    }))
    if(process.env.TOUR_SCREENSHOTS && height!==667){
      await page.screenshot({path:path.join(process.env.TOUR_SCREENSHOTS,'tour-'+width+'-'+(i+1)+'.png')})
    }
    if(i===1){
      for(const key of ['Tab','Tab','Tab','Shift+Tab','Shift+Tab','Shift+Tab']){
        await press(key)
        assert(await page.evaluate(()=>document.querySelector('#tour').contains(document.activeElement)))
      }
      await hit('#tour-prev')
      await hit('#tour-next')
    }
    if(i===6) assert.equal(await at('#tour-next').innerText(),tour.finish)
    await hit('#tour-next')
  }
  await restored(initial)

  await at('#office').selectOption('B')
  await at('.picker button').nth(2).click()
  for(const action of ['換成備選','移除']){
    await at('#review article').nth(action==='移除'?1:0).getByRole('button',{name:action}).click()
    await at('dialog[open] select').selectOption('家屬偏好')
    await hit('#apply')
  }
  assert.match(await at('.history').innerText(),/2 筆/)
  const edited=await current()
  await hit('#start-tour')
  for(let i=0;i<6;i++) await press('ArrowRight')
  await hit('#tour-skip')
  await restored(edited)
  await hit('#start-tour')
  for(let i=0;i<7;i++)await press('Enter')
  await restored(edited)
  await hit('#openFamily')
  const family=await current()
  await hit('#start-tour')
  await press('Escape')
  await restored(family)
  await hit('#back')
  await hit('#browse')
  await at('#filters select[name=category]').selectOption('交通')
  const directory=await current()
  await hit('#start-tour')
  for(let i=0;i<7;i++)await press('ArrowRight')
  await restored(directory)
  await hit('#return')
  await at('#home').waitFor()
  for(const button of await at('#review article:not(.removed) .actions button:last-child').all().then(items=>items.reverse())){
    await button.click()
    await at('dialog[open] select').selectOption('已自行安排')
    await hit('#apply')
  }
  const removed=await current()
  await hit('#start-tour')
  for(let i=1;i<=5;i++){
    await press('ArrowRight')
    if(i>=4)assert.equal(await at('#tour-text').innerText(),tour.steps[i].empty)
  }
  await hit('#tour-skip')
  await restored(removed)
  for(const item of await at('input[type=checkbox]').all())await item.uncheck()
  const empty=await current()
  await hit('#start-tour')
  for(let i=1;i<=5;i++){
    await press('ArrowRight')
    if(i>=3)assert.equal(await at('#tour-text').innerText(),tour.steps[i].empty)
  }
  await press('Escape')
  await restored(empty)
  await page.reload()
  await at('#start-tour').waitFor()
  assert(!await at('#tour').isVisible())
  assert.deepEqual(errors,[])
  await page.close()
  console.log(width,height,'PASS')
}
async function run(){
  const browser=await chromium.launch(process.env.TOUR_BROWSER?{channel:process.env.TOUR_BROWSER}:{})
  try{
    for(const [width,height] of [[375,812],[768,1024],[1280,900],[375,667]]){
      await exercise(browser,width,height)
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
