'use strict';
// node scripts/check_concept_cues.cjs [Playwright package directory]
const assert=require('node:assert/strict');
const {join,resolve}=require('node:path');
const {chromium}=require(process.argv[2]?resolve(process.argv[2]):'playwright');
const site=join(__dirname,'../deploy/vercel');

async function run(browser,width){
  const mobile=width<600;
  const page=await browser.newPage({viewport:{width,height:740},isMobile:mobile,hasTouch:mobile,
    offline:true,serviceWorkers:'block'});
  page.setDefaultTimeout(3500);
  await page.route('**/*',route=>route.request().url()==='https://fixture.invalid/'?
    route.fulfill({contentType:'text/html',body:`
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <main>
        <article class="question"><h2>Which structure is FIFO?</h2><form></form></article>
        <h2 class="case-prompt">Trace the queue.</h2>
        <label class="case-option"><input type="radio"><span class="case-choice-text">Queue <span class="case-word">1010</span></span></label>
        <section class="case-solution"><p>The queue holds 1010.</p></section>
      </main>`}):route.abort());
  await page.goto('https://fixture.invalid/');
  await page.addStyleTag({path:join(site,'concept-book.css')});
  for(const file of ['networks.js','concept-book.js'])await page.addScriptTag({path:join(site,file)});
  await page.evaluate(()=>{
    const add=(parent,tag,cls='',text='')=>{
      const node=document.createElement(tag);
      node.className=cls;node.textContent=text;parent.append(node);return node;
    };
    const app=document.querySelector('main');
    GuestNetworks.choices(app.querySelector('form'),{options:['Stack','Queue']},add);
    ConceptBook.init({app,profile:()=>'fixture'});
  });
  const save=async(selector,value)=>{
    await page.locator(selector).evaluate(node=>{
      const text=node.firstChild;
      getSelection().setBaseAndExtent(text,0,text,text.length);
    });
    const press=selector=>mobile?page.tap(selector):page.click(selector);
    await press('.cb-popup');
    assert.equal(await page.inputValue('.cb-form input'),value);
    await press('.cb-save');
  };
  await save('.network-choice:last-child .network-text','Queue');
  await save('.case-word','1010');
  assert.equal(await page.locator('input:checked').count(),0);
  const marks=()=>page.evaluate(()=>[...CSS.highlights.get('cb-concept')].map(range=>
    [range.startContainer.parentElement.tagName,range.toString()]));
  assert.deepEqual(await marks(),[['H2','queue'],['P','queue'],['P','1010']]);
  await page.evaluate(()=>document.querySelector('.question h2').textContent='Trace the queue.');
  await page.waitForFunction(()=>CSS.highlights.get('cb-concept').size===4);
  assert.deepEqual(await marks(),[['H2','queue'],['H2','queue'],['P','queue'],['P','1010']]);
  await page.close();
  console.log('PASS',width,'manual saves, neutral choices, highlighted prompts and explanations');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{for(const width of [360,1280])await run(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
