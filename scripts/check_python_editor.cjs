'use strict';

// node scripts/check_python_editor.cjs <built class site> [Playwright package directory]
// Uses bundled Chromium or CHROMIUM_PATH. No Firebase login or emulator needed.
const assert=require('node:assert/strict');
const {readdirSync}=require('node:fs');
const {join,resolve}=require('node:path');

const site=process.argv[2];
if(!site)throw Error('Pass the output directory of scripts/build_class_pages.py.');
const {chromium}=require(process.argv[3]?resolve(process.argv[3]):'playwright');
const base='http://127.0.0.1:7801/';
const stem='class Lamp:\n    def __init__(self):\n        self.brightness = 10\n    def read(self):\n        return self';
const completed=stem+'.brightness';

// Replace the network adapter only. The normal class router, assignment
// controller, Python starter, draft handler and editor all run unchanged.
function weeklyFixture(){
  let draft=null;
  const code='fixture-g12';
  window.ClassCloud={
    code,g12:true,restore:async()=>code,snapshot:async()=>null,
    weekly:()=>({
      async sheet(key){
        if(key!=='2026-w2')return null;
        const task=window.WeeklyPython.tasks[0];
        return {course:'g12',year:2026,week:2,title:task.title,open:true,due:'',
          policy:'hints',questions:[task.prompt],maxima:[5]};
      },
      async work(){return {versions:[],draft};},
      async save(sheet,version,answers){
        draft={version,answers:[...answers],stamp:new Date().toISOString()};
        return draft;
      }
    })
  };
}

async function replace(page,source){
  const content=page.locator('.py-surface .cm-content');
  await content.focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(source);
}

async function complete(page,input){
  await input.waitFor({state:'attached'});
  await replace(page,stem);
  await page.keyboard.press('.');
  const option=page.locator('.cm-tooltip-autocomplete [role=option]').filter({hasText:'brightness'}).first();
  await option.waitFor();
  await page.keyboard.press('Escape');
  await option.waitFor({state:'hidden'});
  assert.equal(await input.inputValue(),stem+'.');
  await page.keyboard.insertText('bri');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Space');
  await option.waitFor();
  // CodeMirror ignores immediate acceptance during its 75 ms interaction guard.
  await page.waitForTimeout(120);
  await page.keyboard.press('Tab');
  assert.equal(await input.inputValue(),completed);
  await option.waitFor({state:'hidden'});
}

async function methods(page,input){
  const kite='class Kite:\n    def rise(self, amount: int) -> int:\n        """Raise the kite by the given distance."""\n        return amount + 1\n\nwing = Kite()\nwing';
  await replace(page,kite);
  await page.keyboard.press('.');
  const details=page.locator('.cm-completionInfo');
  await details.filter({hasText:'Raise the kite by the given distance.'}).waitFor();
  assert.match(await details.innerText(),/rise\(amount: int\)/);
  await page.locator('.cm-tooltip-autocomplete [role=option]').filter({hasText:'rise'}).first().click();
  assert.equal(await input.inputValue(),kite+'.rise()');

  await page.setViewportSize({width:390,height:800});
  const collection='items = [2, 3]\nitems';
  await replace(page,collection);
  await page.keyboard.press('.');
  await details.filter({hasText:'append('}).waitFor();
  assert.match(await details.innerText(),/append\([^)]*int/);
  const append=page.locator('.cm-tooltip-autocomplete [role=option]').filter({hasText:'append'}).first();
  await append.tap();
  assert.equal(await input.inputValue(),collection+'.append()');
  await page.setViewportSize({width:1280,height:800});
}

async function practice(page){
  await page.goto(base+'#paper-4');
  await page.locator('.oop-row').first().click();
  const input=page.locator('.oop-input[data-python-editor="ready"]');
  await complete(page,input);
  await page.reload();
  await input.waitFor({state:'attached'});
  assert.equal(await input.inputValue(),completed,'The OOP draft must survive a reload.');
  await replace(page,'def broken(self)\n    pass');
  const issue=page.locator('.py-issue:visible');
  await issue.waitFor();
  assert.match(await issue.innerText(),/colon|:/i);
  await replace(page,'def fixed(self):\n    pass');
  await issue.waitFor({state:'hidden'});
  await methods(page,input);
  await replace(page,'print("before division")\nprint(1 / 0)');
  await page.locator('.oop-run').click();
  const report=page.locator('.oop-report');
  const terminal=report.locator('.coach-console');
  await terminal.waitFor({timeout:30000});
  assert.match(await terminal.textContent(),/before division[\s\S]*ZeroDivisionError/);
  await report.getByText('Show hint',{exact:true}).click();
  await report.locator('.coach-hint').waitFor();
}

async function weekly(page){
  await page.route(url=>url.origin===new URL(base).origin&&url.pathname==='/cloud.js',route=>
    route.fulfill({contentType:'application/javascript',body:'('+weeklyFixture.toString()+')();'}));
  await page.goto(base+'?fixture=weekly#weekly/g12/2026-w2');
  const input=page.locator('.wk-source[data-python-editor="ready"]');
  await input.waitFor({state:'attached'});
  await page.getByRole('button',{name:'Insert starter',exact:true}).click();
  assert.equal(await input.inputValue(),await page.evaluate(()=>window.WeeklyPython.tasks[0].starter));
  await complete(page,input);
  await page.getByRole('button',{name:'Save private draft',exact:true}).click();
  const saved=await page.evaluate(async()=>(await window.ClassCloud.weekly('g12').work()).draft);
  assert.deepEqual(saved?.answers,[completed]);
}

async function main(){
  const files=new Set(readdirSync(site,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>f.name));
  for(const f of ['index.html','study.js','cloud.js','python-editor.js'])assert(files.has(f),'Missing '+f);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({serviceWorkers:'block',hasTouch:true});
    page.setDefaultTimeout(20000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.stack||error.message));
    page.on('console',message=>{
      if(message.type()==='error'&&/Content Security Policy/i.test(message.text()))
        errors.push(message.text().slice(0,160));
    });
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1)||'index.html';
      if(req.method()==='GET'&&url.origin===new URL(base).origin&&files.has(file))
        return route.fulfill({path:join(resolve(site),file)});
      errors.push('Blocked unexpected request to '+url.origin);
      return route.abort();
    });
    await practice(page);
    await page.setViewportSize({width:390,height:800});
    await weekly(page);
    assert.deepEqual(errors,[]);
    console.log('Python editor passed in Paper 4 and weekly homework with local fixtures.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
