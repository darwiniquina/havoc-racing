import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
const page=await browser.newPage({viewport:{width:1440,height:810}})
page.on('console',m=>console.log(m.type(),m.text().slice(0,1200)))
page.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url().slice(0,180))})
page.on('pageerror',e=>console.log(e.stack))
await page.goto(process.argv[2]?pathToFileURL('release/Havoc Racing v2.html').href:'http://127.0.0.1:5186')
const click=async id=>page.locator('[data-action="'+id+'"]').click({timeout:7000})
const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:'qa/'+name+'.jpg',quality:88})}
await page.waitForSelector('.home',{timeout:20000})
await shot('home')
await click('garage')
await shot('garage')
await click('back')
await click('mode0')
await shot('setup')
await click('play')
await shot('start')
await page.keyboard.down('w')
await page.waitForTimeout(5500)
await shot('playing')
await page.keyboard.press('Escape')
await shot('paused')
}finally{await browser.close()}

