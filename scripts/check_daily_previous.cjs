'use strict';
// node scripts/check_daily_previous.cjs <built class site> [Playwright package directory]
// All requests are served in memory. Exercise real profiles without class accounts.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const site=process.argv[2];
if(!site)throw Error('Pass the output directory of scripts/build_class_pages.py.');
const {chromium}=require(process.argv[3]?resolve(process.argv[3]):'playwright');
const origin='http://127.0.0.1:7871';
const files=new Set(['index.html','study.js','study.css','recall.js','bank.json','bit-stack.svg','cards.svg','chapter-flag.svg','coast.svg','grove.svg','meadow.svg','sprout.svg','starlight.svg','summit.svg']);
const bank=JSON.parse(readFileSync(join(site,'bank.json'),'utf8')).topics;

async function run(browser,grade,width){
  const mobile=width<600;
  const viewport={width,height:width===320?568:mobile?844:900};
  const label=grade+' '+viewport.width;
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
  const errors=[];
  const sizes=new Map();
  const page=await context.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
    const file=url.pathname.slice(1)||'index.html';
    if(file==='cloud.js')return route.fulfill({contentType:'application/javascript',body:'/* anonymous guest only */'});
    if(!files.has(file))return route.abort();
    return route.fulfill({path:join(site,file)});
  });
  await context.routeWebSocket('**/*',ws=>ws.close());
  await page.clock.setFixedTime(new Date('2026-12-29T04:00:00Z'));
  page.setDefaultTimeout(4000);
  const state=()=>page.evaluate(()=>JSON.parse(window.LocalProfiles.peek()));
  const question=page.locator('article.question:visible');
  const launch=page.locator('.goal-row[data-goal=daily]:visible');
  const btn=name=>question.getByRole('button',{name,exact:true});
  const title=()=>question.locator('h2:visible').first().textContent();
  const control=async name=>{
    const b=btn(name);
    await b.scrollIntoViewIfNeeded();
    const box=await b.boundingBox();
    assert(box&&box.x>=-1&&box.x+box.width<=viewport.width+1,name+' overflows');
    if(['Previous','Next'].includes(name)){
      const size=box.width.toFixed(1)+'×'+box.height.toFixed(1);
      if(!sizes.has(name))sizes.set(name,new Set());
      sizes.get(name).add(size);
      assert(box.width>=44&&box.height>=44,name+' touch target too small: '+size);
    }
    if(mobile)await b.tap();else await b.click();
  };
  const draft=()=>question.locator('form:visible').evaluate(form=>({
    answers:[...new FormData(form)],hints:[...form.querySelectorAll('details')].map(e=>e.open),
    working:[...form.querySelectorAll('textarea')].map(e=>e.value)
  }));
  const prompts=[];
  const checkPage=async(i,answered)=>{
    assert.equal(await question.count(),1);
    assert.equal(await page.locator('.lesson .session>span:visible').innerText(),(i+1)+' / 3');
    assert.equal(await page.locator('.lesson progress').evaluate(p=>p.value),answered);
    assert.equal(await title(),prompts[i]);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
  };
  async function roundTrip(pos,graded,afterReload){
    const saved=await state();
    const current=graded?null:await draft();
    const answered=pos+Number(graded);
    const checkHistory=async i=>{
      await checkPage(i,answered);
      assert.equal(await question.locator('form:visible').count(),0);
      assert.equal(await page.locator('.question.daily-history:visible .feedback.'+(i?'yes':'no')).count(),1);
      assert.equal(await btn('Previous').count(),Number(i>0));
      assert.equal(await btn('Check answer').count(),0);
      const text=await question.innerText();
      assert.match(text,/Correct answer:|Your answer:/);
      if(i===0){
        assert.match(text,/Correct answer:/);
        assert.equal(text.includes('Your answer:'),!afterReload,'raw answer retention');
      }
      assert.deepEqual(await state(),saved,'history changed profile');
    };
    for(let i=pos-1;i>=0;i--){await control('Previous');await checkHistory(i);}
    for(let i=1;i<pos;i++){await control('Next');await checkHistory(i);}
    await control('Next');
    await checkPage(pos,answered);
    assert.equal(await page.locator('.daily-history:visible').count(),0);
    if(graded)assert.equal(await question.locator('.feedback.yes:visible').count(),1);
    else assert.deepEqual(await draft(),current,'draft was lost');
    assert.deepEqual(await state(),saved,'return changed profile');
  }
  const start=async()=>{
    await page.locator('.first-skip:visible,.goal-row[data-goal=daily]:visible').first().waitFor();
    if(await page.locator('.first-skip:visible').count())await page.locator('.first-skip:visible').click();
    await launch.click();
    await question.waitFor();
  };
  try{
    await page.goto(origin+'/'+(grade==='G12'?'#g12':'#today'));
    await start();
    const expected=[false,true,true];
    let reloaded=false;
    const formats=[];
    for(let pos=0;pos<3;pos++){
      prompts.push(await title());
      await checkPage(pos,pos);
      if(pos===0)assert.equal(await btn('Previous').count(),0);
      if(pos===2&&!mobile){
        const before=await state();
        await page.reload();
        await start();
        await checkPage(pos,pos);
        assert.deepEqual((await state()).sessions.daily,before.sessions.daily,'resume changed session');
        reloaded=true;
      }
      const run=(await state()).sessions.daily;
      assert.equal(run.pos,pos);
      const id=run.ids[pos];
      assert.equal(id>=60&&id<96,grade==='G12','wrong grade skill '+id);
      const item=id<24?bank[Math.floor(id/4)].skills[id%4].items[run.item]:await page.evaluate(({id,index})=>
        window.GuestNetworks.topics[Math.floor(id/4)-6].skills[id%4].items[index],{id,index:run.item});
      formats.push(item.format);
      if(item.format==='choice'){
        const index=item.options.findIndex(v=>(v===item.answer)===expected[pos]);
        assert(index>=0);
        await question.locator('label.network-choice:visible').nth(index).click();
      }else{
        let answer=String(item.answer);
        if(!expected[pos])answer=item.format==='denary'?String(Number(answer)+1):(answer[0]==='1'?'0':'1')+answer.slice(1);
        await question.locator('input[name=answer]:visible').fill(answer);
      }
      if(pos===1)await question.locator('form details summary:visible').last().click();
      if(pos)await roundTrip(pos,false,reloaded);
      await control('Check answer');
      await question.locator('.feedback.'+(expected[pos]?'yes':'no')+':visible').first().waitFor();
      const after=await state();
      assert.deepEqual(after.sessions.daily.results,expected.slice(0,pos+1));
      assert.equal(after.days.length,Number(pos===2));
      assert.equal(Object.values(after.tries).reduce((a,b)=>a+b,0),pos+1);
      if(pos===1)assert.equal(after.sessions.daily.history[pos].hintUsed,true);
      if(pos)await roundTrip(pos,true,reloaded);
      await control(pos===2?'See results':'Continue');
    }
    await page.locator('.lesson .end:visible').waitFor();
    const done=await state();
    assert.equal(done.days.length,1);
    assert.deepEqual(done.logs[done.days[0]].map(r=>r.correct),expected);
    assert.equal(Object.values(done.tries).reduce((a,b)=>a+b,0),3);
    assert.deepEqual(errors,[]);
    console.log('PASS',label,'Previous/Next',formats.join('/'),reloaded?'reload':'same page','3 attempts, 2 correct, 1 check-in',Array.from(sizes,([key,values])=>key+' '+[...values].join(',')).join(' '));
  }catch(err){
    console.error('FAIL',label,errors);
    throw err;
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-background-networking','--no-first-run','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    const outcomes=await Promise.allSettled(['G11','G12'].flatMap(g=>[1366,390,320].map(w=>run(browser,g,w))));
    for(const result of outcomes)if(result.status==='rejected'){console.error(result.reason);process.exitCode=1;}
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
