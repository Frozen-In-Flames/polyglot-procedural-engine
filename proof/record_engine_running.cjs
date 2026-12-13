const { chromium } = require('/home/hatch/workspace/gambit-vanguard/node_modules/playwright-core');
const fs = require('fs');
async function segment(browser, name, fn) {
  const ctx = await browser.newContext({ viewport:{width:960,height:540}, recordVideo:{dir:'/tmp/livecap/video', size:{width:960,height:540}} });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8931/'+name+'.html', {waitUntil:'load'});
  await page.waitForTimeout(4000);
  const t0 = Date.now();
  await fn(page);
  await ctx.close();
  const files = fs.readdirSync('/tmp/livecap/video').filter(f=>f.endsWith('.webm'));
  console.log(name, 'done', ((Date.now()-t0)/1000).toFixed(1)+'s', files.length);
}
const drag = async (page,x1,y1,x2,y2,steps=30)=>{await page.mouse.move(x1,y1);await page.mouse.down();await page.mouse.move(x2,y2,{steps});await page.mouse.up();};
const key = async (page,k,ms)=>{await page.keyboard.down(k);await page.waitForTimeout(ms);await page.keyboard.up(k);};
(async()=>{
  fs.mkdirSync('/tmp/livecap/video',{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  await segment(browser,'index', async p=>{
    await p.mouse.click(650,300); await key(p,'w',4000); await drag(p,650,300,350,220,40);
    await key(p,'w',3000); await key(p,'a',2000); await drag(p,400,250,700,330,40); await key(p,'w',3000);
  });
  await segment(browser,'living', async p=>{
    await p.getByText('Move the light').click().catch(()=>{}); await p.waitForTimeout(3000);
    await p.mouse.click(480,380); await key(p,'w',3500); await drag(p,600,300,300,240,40);
    await p.getByText('Emission on').click().catch(()=>{}); await p.waitForTimeout(3000); await key(p,'d',2000);
  });
  await segment(browser,'blender-inverse', async p=>{
    await drag(p,600,300,300,220,50); await p.waitForTimeout(1500);
    await drag(p,300,220,650,340,50); await p.waitForTimeout(2000);
    await p.mouse.wheel(0,-600); await p.waitForTimeout(2500);
  });
  await segment(browser,'director', async p=>{
    await p.getByText('Character jump').click().catch(()=>{}); await p.waitForTimeout(2500);
    await p.getByText('Record take').click().catch(()=>{}); await p.mouse.click(600,350);
    await key(p,'w',3000); await drag(p,600,300,350,230,40);
    await p.getByText('Replay take').click().catch(()=>{}); await p.waitForTimeout(5000);
  });
  await segment(browser,'voice', async p=>{
    await p.mouse.click(480,300); await p.waitForTimeout(1200);
    await p.getByText('Assign',{exact:true}).click().catch(()=>{}); await p.waitForTimeout(3000);
    await p.mouse.wheel(0,500); await p.waitForTimeout(3000);
  });
  await segment(browser,'guide', async p=>{
    await p.getByText('Walk-around world').click().catch(()=>{}); await p.waitForTimeout(2500);
    for(let i=0;i<5;i++){ const b=p.locator('button').filter({hasText:/done|complete|next|finish/i}).first(); await b.click().catch(()=>{}); await p.waitForTimeout(1800); await p.mouse.wheel(0,300); }
    await p.waitForTimeout(2000);
  });
  await browser.close();
  console.log(fs.readdirSync('/tmp/livecap/video'));
})();
