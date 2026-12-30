'use strict';
// node scripts/check_quick_concepts.cjs [Playwright package directory]
// Exercise the real chapter modal and browser highlights with a synthetic saved check.
const assert=require('node:assert/strict');
const {join,resolve}=require('node:path');
const {chromium}=require(process.argv[2]?resolve(process.argv[2]):'playwright');
const site=join(__dirname,'../deploy/vercel');

async function run(browser,width){
  const page=await browser.newPage({viewport:{width,height:700},offline:true,serviceWorkers:'block'});
  page.setDefaultTimeout(3500);
  await page.route('**/*',route=>route.request().url()==='https://fixture.invalid/'?
    route.fulfill({contentType:'text/html',body:'<main></main>'}):route.abort());
  await page.goto('https://fixture.invalid/');
  for(const name of ['chapter-round','concept-book'])await page.addStyleTag({path:join(site,name+'.css')});
  for(const file of ['../../web/school-ui/chapter-check.js','chapter-round.js','concept-book.js']){
    await page.addScriptTag({path:join(site,file)});
  }
  await page.evaluate(()=>{
    const app=document.querySelector('main'),profile=()=>'fixture';
    const add=(parent,tag,cls='',text='')=>{
      const node=document.createElement(tag);
      node.className=cls;node.textContent=text;parent.append(node);return node;
    };
    const row={skill:0,variant:0,key:'example'};
    window.ChapterBank={build:()=>({items:[row],exclude:[]})};
    window.GuestRecall={remember(){}};
    ConceptBook.init({app,profile});
    ChapterRound.mount(app,{chapter:10,profile,add,day:()=>1,daily:()=>null,save:()=>true,
      state:{chapterChecks:{10:{seq:1,first:{items:[row],results:[]}}}},
      topics:[{skills:[{items:[{prompt:'An empty queue receives A, B, C in that order. Which item leaves on the first dequeue?'}]}]}],
      button:(host,cls,label,fn)=>Object.assign(add(host,'button',cls,label),{onclick:fn}),
      terms:(node,text)=>node.textContent=text,check:()=>false,
      coach:{normalise:(_,value)=>value,match(){},solution:(host,_,{answer})=>{
        add(host,'strong','','Correct answer');add(host,'p','fb-picked',answer);
      }}});
  });
  const select=selector=>page.locator(selector).evaluate(node=>{
    const offset=node.textContent.indexOf('queue');
    getSelection().setBaseAndExtent(node.firstChild,offset,node.firstChild,offset+5);
  });
  const highlighted=()=>page.waitForFunction(()=>{
    const ranges=[...CSS.highlights.get('cb-concept')||[]];
    return ranges.length===1&&ranges[0].startContainer.parentNode===document.querySelector('.cc-question');
  });
  await page.click('.cc-start');
  await page.fill('input[name=answer]','my private queue response');
  await select('.cc-question');
  await page.locator('dialog.cc-dialog:modal .cb-popup').click();
  assert.equal(await page.inputValue('.cb-form input'),'queue');
  assert.equal(await page.textContent('.cb-quote'),await page.textContent('.cc-question'));
  await page.click('.cb-form .cb-save');
  await highlighted();
  assert.equal(await page.inputValue('input[name=answer]'),'my private queue response');
  await page.click('.cc-check');
  await highlighted();
  await select('.fb-picked');
  await page.evaluate(()=>document.dispatchEvent(new Event('selectionchange')));
  assert.equal(await page.locator('.cb-popup').count(),0);
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('cs-concepts-v1:fixture')),/private/);
  await page.click('.cc-close');
  await page.click('.cc-start');
  await highlighted();
  await select('.cc-question');
  await page.getByRole('button',{name:'Edit concept'}).click();
  await page.getByRole('button',{name:'Cancel'}).click();
  await page.click('.cc-close');
  await page.evaluate(()=>{
    document.querySelector('main').innerHTML='<section class="original-miss" data-variant="1">'+
      '<p>An empty queue receives A.</p><div class="book-choice">'+
      '<p class="network-miss">my private queue response</p>'+
      '<p class="network-tip">A queue removes the oldest item first.</p></div></section>';
  });
  await page.waitForFunction(()=>CSS.highlights.get('cb-concept')?.size===2);
  await select('.network-miss');
  await page.evaluate(()=>document.dispatchEvent(new Event('selectionchange')));
  assert.equal(await page.locator('.cb-popup').count(),0);
  await select('.original-miss>p');
  await page.getByRole('button',{name:'Edit concept'}).waitFor();
  await page.evaluate(()=>{
    const prompt=document.querySelector('.original-miss>p');
    prompt.innerHTML='What is a <strong>stack</strong>?';
    const word=prompt.querySelector('strong').firstChild;
    getSelection().setBaseAndExtent(word,0,word,5);
  });
  await page.getByRole('button',{name:'Save concept'}).click();
  assert.equal(await page.textContent('.cb-quote'),'What is a stack?');
  await page.getByRole('button',{name:'Cancel'}).click();
  await page.evaluate(()=>{
    const prompt=document.querySelector('.original-miss>p');
    prompt.innerHTML='<span hidden>private</span>Header '+'partition '.repeat(20)+'element '+'buffer '.repeat(30);
    const text=prompt.lastChild,start=text.data.indexOf('element');
    getSelection().setBaseAndExtent(text,start,text,start+7);
  });
  await page.getByRole('button',{name:'Save concept'}).click();
  const quote=await page.textContent('.cb-quote');
  assert.match(quote,/^… (partition )+element( buffer)+ …$/);
  assert.ok(quote.length<=329);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{for(const width of [360,1280])await run(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
