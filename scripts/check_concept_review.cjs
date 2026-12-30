'use strict';
// node scripts/check_concept_review.cjs [Playwright package directory]
// Two offline tabs on the same synthetic device. The browser clock is UTC.
const assert=require('node:assert/strict');
const {join,resolve}=require('node:path');
const {chromium}=require(process.argv[2]?resolve(process.argv[2]):'playwright');
const site=join(__dirname,'../deploy/vercel');
const url='https://fixture.invalid/';
const press=(page,name)=>page.getByRole('button',{name,exact:true}).click();

async function tab(context){
  const page=await context.newPage();
  await page.goto(url);
  await page.addStyleTag({path:join(site,'concept-book.css')});
  await page.addScriptTag({path:join(site,'concept-book.js')});
  await page.evaluate(()=>{
    const app=document.querySelector('main');
    window.fixture='first';
    ConceptBook.init({app,profile:()=>window.fixture});
    ConceptBook.button(app);
  });
  await page.click('.cb-book');
  return page;
}

async function run(browser,width){
  const context=await browser.newContext({viewport:{width,height:740},timezoneId:'UTC',
    offline:true,serviceWorkers:'block'});
  context.setDefaultTimeout(3500);
  await context.route('**/*',route=>route.request().url()===url?
    route.fulfill({contentType:'text/html',body:'<main></main>'}):route.abort());
  const page=await tab(context);
  // Only the notebook's Shanghai day needs a synthetic clock. Keep the
  // browser's real animation frames and timers, even in the second tab.
  const at=stamp=>page.evaluate(iso=>{const now=Date.parse(iso);Date.now=()=>now;},stamp);
  await at('2026-01-02T15:59:00Z');
  const click=name=>press(page,name);
  const body=()=>page.innerText('.cb-dialog');
  const flip=async()=>{
    const term=await page.innerText('.cb-term');
    assert.doesNotMatch(await body(),/FIFO|LIFO|Got it|Again/);
    await click('Show context');
    assert.equal(await page.innerText('.cb-personal'),term==='Queue'?'FIFO':'LIFO');
    return term;
  };
  for(const [term,note] of [['Stack','LIFO'],['Queue','FIFO']]){
    await click('Add a concept');
    await page.fill('.cb-form input',term);
    await page.fill('.cb-form textarea',note);
    await click('Save');
  }
  await click('Close concept book');
  await click('Concepts · 2');
  assert.doesNotMatch(await body(),/FIFO|LIFO/);
  await click('Review 2 concepts');
  const missed=await flip();
  await click('Again');
  assert.notEqual(await flip(),missed);
  await click('Got it');
  await click('Review again');
  assert.equal(await flip(),missed);
  await click('Got it');
  await click('Back to book');
  await click('Practise now');
  for(let i=0;i<2;i++){await flip();await click('Got it');}
  await click('Back to book');
  assert.match(await body(),/Next review tomorrow/);

  // No same-day promotion. Midnight in Shanghai invalidates an open rating.
  await click('Practise now');
  const changed=await flip();
  await at('2026-01-02T16:01:00Z');
  await click('Got it');
  assert.match(await body(),/new day/);
  await click('Back to book');
  await click('Review 2 concepts');
  assert.equal(await flip(),changed);
  const other=await tab(context);
  await other.click('.cb-shelf summary');
  await press(other,'Edit '+changed);
  await other.fill('.cb-form textarea','Revised explanation');
  await press(other,'Save');
  await other.close();
  await click('Got it');
  assert.match(await body(),/concept changed/);
  await click('Back to book');
  await click('Review 2 concepts');
  if(await page.innerText('.cb-term')!==changed){await flip();await click('Got it');}
  await click('Show context');
  assert.equal(await page.innerText('.cb-personal'),'Revised explanation');
  await page.evaluate(()=>{window.fixture='second';ConceptBook.refresh();});
  assert.equal(await page.locator('.cb-dialog').count(),0);
  await click('Concepts');
  assert.doesNotMatch(await body(),/Queue|Stack|Revised|FIFO|LIFO/);
  // More than one round, including a retry, must still reach the last item.
  const terms=['Pointer','Object','Array','Record'];
  for(const term of terms){
    await click('Add a concept');
    await page.fill('.cb-form input',term);
    await page.fill('.cb-form textarea','My explanation of '+term);
    await click('Save');
  }
  const round=async retry=>{
    const seen=[];
    for(let i=0;i<4;i++){
      if(i===3)await click('Next concept');
      const term=await page.innerText('.cb-term');
      assert.doesNotMatch(await body(),/My explanation/);
      await click('Show context');
      assert.equal(await page.innerText('.cb-personal'),'My explanation of '+term);
      seen.push(term);
      await click(i===0&&retry?'Again':'Got it');
      if(i===2&&retry){
        await click('Review again');
        assert.equal(await page.innerText('.cb-term'),seen[0]);
        await click('Show context');
        await click('Got it');
      }
    }
    assert.deepEqual(seen.sort(),[...terms].sort());
    await click('Back to book');
  };
  await click('Review 3 concepts');
  await round(true);
  await click('Practise now');
  await round(false);
  assert.match(await body(),/Next review tomorrow/);
  await click('Close concept book');
  await at('2026-01-03T16:01:00Z');
  await click('Concepts · 4');
  await click('Review 3 concepts');
  await round(false);
  assert.match(await body(),/Next review in 3 days/);
  await context.close();
  console.log('PASS',width,'concept recall, Shanghai midnight, concurrent edit, profile isolation');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{for(const width of [360,1280])await run(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
