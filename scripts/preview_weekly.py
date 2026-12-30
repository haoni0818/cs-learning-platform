"""Build a stand-alone demo of weekly homework with fictional in-memory records."""

import argparse
from base64 import b64encode
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "deploy" / "vercel"

THEME = """
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:#f1f5f3;color:#16382e;font:16px/1.5 system-ui,"Microsoft YaHei",sans-serif}
main{margin:0 auto;padding:26px 20px 55px;width:min(100%,840px)}
header{display:flex;justify-content:space-between;align-items:center;gap:10px;color:#165745;
  text-transform:uppercase;font-size:12px;font-weight:750;letter-spacing:.09em}
header span{font-size:13px;color:#784512;letter-spacing:0}
nav{margin-top:17px;border:1px solid #d4dfdb;background:#fff;border-radius:18px;
  padding:20px 22px 18px;box-shadow:0 5px 18px #13342e06}
#flow{display:flex;align-items:center;gap:12px;justify-content:space-between;background:#103d32;
  color:white;position:sticky;top:6px;z-index:5;padding:11px 14px;border-radius:14px;margin-top:14px;
  font-size:14px;box-shadow:0 5px 14px #103d3226}
#flow button{font:inherit;font-weight:650;flex-shrink:0;min-height:44px;background:#dbfaad;color:#143b2a;
  border:none;border-radius:10px;padding:8px 12px;cursor:pointer}
#flow button:hover{background:#baf079}
#weekly-tools .wk-viewer,.wk-student,#student{scroll-margin-top:116px}
nav h1{font-size:clamp(1.35rem,4vw,1.65rem);line-height:1.28;margin:0 0 5px}
nav p{margin:0 0 15px;font-size:14px;color:#435c53}
#controls,#controls div{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
#controls{justify-content:space-between}
nav button{font:inherit;font-weight:600;color:#145744;border:1px solid #bdcec7;background:white;padding:9px 14px;
  font-size:14px;border-radius:10px;cursor:pointer;min-height:43px}
nav button:hover{background:#e6f5ed}
#rooms,#banks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0 8px}
#rooms button,#banks button{text-align:left;border:0;line-height:1.4}
#banks button{background:#0d503f;color:white;font-size:16px;padding:14px 16px}
#banks button:hover{background:#0b4537}
#banks small{display:block;color:#bef2d7;font-size:12px;margin-bottom:4px}
#rooms button{background:#eef6f0;color:#135946;font-size:14px;padding:10px 13px}
#rooms small{font-size:12px;margin-right:9px}
#rooms button:hover{background:#dceee2}
nav details>summary{font-size:14px;font-weight:650;color:#165745;cursor:pointer;padding:10px 0}
nav details>p{margin-top:8px}
#examples{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
#coaching{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px;margin:15px 0}
#coaching button{background:#105845;border-color:#105845;color:#fff;text-align:left;padding:16px;display:grid;gap:6px;font-size:16px}
#coaching button:hover{background:#0a4336}
#coaching small{font-size:13px;font-weight:550;color:#b8f4d6}
#examples button{flex:1;min-width:165px;background:#f0f7f2;color:#125844;border-color:#b6d3c5;font-size:14px}
#examples button:hover{background:#def0e5}
nav [aria-pressed=true]{color:white;background:#115b48;border-color:#115b48}
nav [aria-pressed=true]:hover{background:#0b4939}
nav select{font:inherit;font-size:14px;border-radius:9px;color:#143e31;padding:8px 10px;border:1px solid #adc4ba;background:#fff;min-height:43px}
#hint{display:block;margin:16px 0 0;font-size:14px;color:#255745;padding:11px 13px;border-radius:10px;background:#eff7f2}
#weekly-teacher{margin:18px 0;padding:18px 20px;border:1px solid #cdded4;border-radius:18px;background:white}
#weekly-teacher>summary{margin-bottom:8px}
#student{margin-top:18px}
.wk .wk-notice button{margin:4px 6px 0 0}
@media(max-width:510px){main{padding:16px 12px 30px}nav,#weekly-teacher{padding:14px}nav button{padding-inline:11px}header{letter-spacing:0}#controls{gap:12px}}
"""
BODY = """<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'STYLE_HASH'; script-src 'SCRIPT_HASH'; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>9618 · 选题与课堂练习</title>
<style>STYLE_SOURCE</style></head>
<body><main>
<header><strong>9618 &nbsp; / &nbsp; Computer Science</strong><span>离线演示 · 模拟数据</span></header>
<nav aria-label="演示控制">
<h1>今天练哪一步？</h1>
<p>选年级和主题，试讲一道题，或用它布置作业。这里只使用模拟数据，刷新会清空改动。</p>
<div id="banks">
<button id="bank11"><small>G11 &nbsp; / &nbsp; 8 个主题</small>补码、传输、循环与栈 →</button>
<button id="bank12"><small>G12 &nbsp; / &nbsp; 8 个主题</small>方法重写、递归、查找与链表 →</button>
</div>
<div id="rooms">
<button id="class11"><small>G11 &nbsp; / &nbsp; 班级复习</small>位图与存储单位 →</button>
<button id="class12"><small>G12 &nbsp; / &nbsp; 班级复习</small>对象状态与边界判断 →</button>
</div>
<details id="individual"><summary>单个学生演示 · 发题、复核与补救练习</summary>
<p>选一份已复核的错答，看看老师能追问什么，再切到学生视角练一次。数据均为模拟，刷新即可重置。</p>
<div id="coaching">
<button id="coach11"><small>G11 &nbsp; / &nbsp; 位图存储</small>比特数对了，为什么字节数错了？ →</button>
<button id="coach12"><small>G12 &nbsp; / &nbsp; 对象状态</small>返回 False，书签还会变吗？ →</button>
</div>
<div id="examples"><button id="bitmap">从发题开始 · G11</button><button id="bookmark">从发题开始 · G12</button></div>
<div id="controls">
<div><button id="teach">教师</button><button id="junior">G11 学生</button><button id="senior">G12 学生</button></div>
<div><label for="clock">模拟时间</label><select id="clock"><option value="0">提交当天</option><option value="2">两天后</option><option value="7">七天后</option></select></div>
</div>
</details>
<p id="hint" role="status">正在准备模拟班级…</p>
</nav>
<aside id="flow" hidden><span id="phase" role="status"></span><button id="swap"></button></aside>
<details id="weekly-teacher" lang="en" open><summary>Weekly assignments · Week 2 onwards</summary><div id="weekly-tools" class="wk"></div></details>
<div id="student" lang="en"></div>
<noscript>请用支持 JavaScript 的浏览器打开此文件。</noscript>
</main><script>SCRIPT_SOURCE</script></body></html>"""

INIT = """
(()=>{
'use strict';
let offset=0;
class Date extends globalThis.Date {static now(){return globalThis.Date.now()+offset*86400000+(offset?60000:0);}}
const makeClass=()=>weeklyFixture([{uid:'example-log',code:'CS-EEEEEEEE',role:'student',course:'g12'}]);
const original=makeClass(),coaching=makeClass();
let db=original;
const documents='demo/documents',str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
const id=doc=>doc.name.split('/').at(-1);
const transform=[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}];
const weeklyHeads=new WeakMap();
let account=db.members[3];
const classMember=()=>account;
const list=async(a,path)=>db.list(path);
async function classRequest(a,path,method,body){
  if(a!==account)throw Error('View changed');
  if(path.endsWith(':runQuery'))return db.query(path.slice(1),body,a);
  if(method!=='POST')return db.read(path.slice(1));
  const result=db.commit(body.writes,a);
  updateGuide();
  return result;
}
window.ClassCloud={weekly,demo:true,get g12(){return account.course==='g12';},
  previewPractice:(host,course,key,back)=>window.WeeklyPractice.mount(host,course,key,back,'‹ Question bank')};
"""
DEMO = """
const el=id=>document.getElementById(id);
const teacher=window.WeeklyTeacher,student=window.WeeklyStudent;
const panel=el('weekly-teacher'),screen=el('student'),hint=el('hint'),clock=el('clock');
const controls=['teach','junior','senior'];
const flow=el('flow'),phase=el('phase'),swap=el('swap');
let view='teach',grade='g11',quick=null;
// Only the disposable demo can switch between the two sides of a case.
function updateGuide(){
  if(!quick||quick.review)return;
  const {grade,index,key}=quick,teaching=view==='teach';
  const who=grade==='g11'?'G11 学生 B':'G12 学生 E';
  const stage=offset===7?'day7':'day2';
  const ref=db.members[index].uid+'_1_'+stage;
  const task=db.docs.get('classWeeks/'+grade+'/retests/'+key+'_'+ref)?.fields;
  const mark=db.docs.get('classWeeks/'+grade+'/sheets/'+key+'/checks/'+ref)?.fields.outcome.stringValue;
  const state=task?.state.stringValue;
  let tip;
  if(!offset)tip='切换到两天后或七天后尝试复测。';
  else if(state==='closed')tip='这道题已关闭，可由老师当面追问。';
  else if(!task)tip=mark?'本次已用口头方式复核。':teaching?'点 Send to student，把新题发给'+who+'。':'这道题还没发出，请先回到教师页。';
  else if(state==='sent')tip=teaching?'题目已发出，切换到学生视角作答。':'点 Open check 作答。卡住时可以勾选 I am stuck。';
  else if(task.solution)tip=teaching?'解法已发回。切到学生视角查看。':
    task.practice?'点 View worked answer 和 Start guided practice 进入练习。':'点 View worked answer，对照自己的步骤。';
  else if(!teaching)tip='答复已提交。回到教师页看原作业和答题过程。';
  else if(mark==='unchecked')tip='请学生解释关键一步，再选 Demonstrated 或 Needs practice。';
  else tip='确认 Practice to include，然后点 Share worked answer。';
  phase.textContent=(teaching?'教师':who)+' · '+tip;
  swap.textContent=teaching?'切到'+who:'返回教师复核';
}
function render(next,entry=null){
  if(teacher.editing()&&!window.confirm('放弃尚未保存的教师编辑？'))return false;
  if(!student.prepareLeave())return false;
  grade=entry?.grade||teacher.grade||grade;
  teacher.reset();student.stop();screen.replaceChildren();
  quick=entry?.bank?null:entry;
  db=entry?.review?classroom:entry?.coaching?coaching:original;
  view=next;
  offset=Number(clock.value);
  const teaching=view==='teach';
  account=db.members[teaching?3:view==='case'?entry.index:view==='junior'?0:2];
  if(!teaching)grade=account.course;
  for(const key of controls)el(key).setAttribute('aria-pressed',String(key===view));
  panel.hidden=!teaching;screen.hidden=teaching;
  flow.hidden=!quick||!!quick.review;
  if(entry?.review||entry?.bank)el('individual').open=false;
  if(quick&&!quick.review){
    updateGuide();
    swap.onclick=()=>render(teaching?'case':'teach',entry);
  }
  if(teaching){
    panel.open=true;teacher.start(grade,entry);
    hint.textContent=entry?.bank?'选题后，点 Try student practice 体验中文提示和独立练习。点 Project lesson 试讲，或点 Start assignment 组卷。':entry?.review?'屏幕共享前先打开投屏页。按 Show step 展开步骤，按 Try it on your own 换题。最新提交才进入班级统计。':entry?.coaching?'已模拟口头复核。看 Possible pattern，在 Practice to include 里选练习，点 Share worked answer。':entry?
      '使用深绿色横条切换案例师生。复核后可点 Share worked answer 分享解法，或切到七天后再换一道题。':
      '展开“单个学生演示”可以试发复测题。点 Submissions & checks 查看模拟作业，请勿输入真实资料。';
  }else{
    student.mount(screen,()=>render('teach',entry));
    if(entry)screen.scrollIntoView({block:'start'});
    hint.textContent=entry?'复测中可以说明卡在哪一步。老师发回解法后，点 View worked answer 核对。':grade==='g11'?'你是模拟学生 A。打开 Week 2，写下计算过程并逐题说明 AI 使用情况。提交后切换到教师查看。':
      '你是模拟学生 C。可以先保存 Python 草稿，切换至教师核对可见范围，回来再提交。';
  }
  return true;
}
// Eight submissions and one missing learner per grade. Use the normal
// adapter so changing a teacher observation updates the real review page.
const classroom=weeklyFixture(Array.from({length:15},(_,i)=>({
  uid:'fictional-'+i,code:'CS-'+String(100+i).padStart(8,'0'),role:'student',course:i<7?'g11':'g12'
})));
async function classSample(course,year){
  db=classroom;offset=-9;account=db.members[3];
  const {title,questions,cards}=teacher.sample(course),junior=course==='g11';
  const s={course,year,week:2,title,questions,maxima:junior?[2,3]:[5,4],due:'',open:true,policy:'hints'};
  const api=weekly(course),id=window.Weekly.key(s);
  const [primary,other,third]=junior?['bits1','pixels1','kib1']:['keep1','limits1','objects1'];
  await api.publish(s,cards);
  const pupils=db.members.filter(m=>m.role==='student'&&m.course===course);
  const counter='class Counter:\\n    def __init__(self):\\n        self.value = 0\\n    def add(self, n):\\n        self.value += n\\n\\na, b = Counter(), Counter()\\na.add(3)\\nprint(a.value, b.value)';
  const bookmark='def set_page(self, page):\\n    if 0 <= page <= self.pages:\\n        self.page = page\\n        return True\\n    return False';
  for(const [i,member] of pupils.slice(0,8).entries()){
    offset=i===5?-4:i===7?0:-9;
    account=member;
    const learner=weekly(course);
    const answers=junior?[i===5?'7.168 KiB':'7168 / 1024 = 7 KiB',
      i===3?'80 × 40 = 3200 bytes':i===0?'80 × 40 × 4 = 12800 bytes':'80 × 40 × 4 / 8 = 1600 bytes']:
      [i===3?bookmark.replace('<= page <=','< page <'):i===0?bookmark.replace('    return False','    self.page = page\\n    return False'):bookmark,
        i===5?counter.replace('a, b = Counter(), Counter()','a = b = Counter()'):counter];
    const draft=await learner.save(s,1,answers,null);
    await learner.submit(s,1,answers,draft.stamp,[i===1?'hint':'none','none']);
  }
  account=db.members[3];
  const {students}=await api.roster(s);
  for(const [i,member] of pupils.slice(0,7).entries()){
    offset=i===5?-4:-9;
    const {code}=member;
    const v=students.find(r=>r.code===code).versions[0];
    const usual=junior?1:0,question=i===5?1-usual:usual;
    const focus=i<3||i===6?primary:i<5?other:third;
    const marks=s.maxima.slice();
    if([0,3,5].includes(i))marks[question]--;
    await api.returnWork(s,code,1,{marks,comment:'Show the key step in class.'});
    async function record(data){
      const check={question,...data};
      const saved=await api.assess(s,code,1,check);
      v.checks[data.stage]={...check,...saved};
    }
    if(i===6)await record({stage:'now',outcome:'shown'});
    else await record({stage:'now',outcome:'support',focus});
    if(i===5)continue;
    offset=-6;
    if(i===6)await record({stage:'day2',outcome:'shown'});
    else if(i===2)await record({stage:'day2',variant:focus,outcome:'shown'});
    else await record({stage:'day2',variant:focus,outcome:'support',focus:i===4?primary:focus});
    offset=-1;
    if(i===1||i===6){
      const item=window.WeeklyVariants.prompt(s,v,question,'day7',cards);
      await api.issue(s,code,v,'day7',item);
      if(i===1){
        account=member;
        const learner=weekly(course);
        await learner.answerTask((await learner.inbox())[0],{stuck:true,answer:'',help:'none',
          working:junior?'I can find the number of bits. Do I divide by 8 for each icon?':
            'I know the second call fails. Which bookmark does it keep?'});
        account=db.members[3];
      }
    }else await record({stage:'day7',variant:i===4?primary:focus,outcome:i===2||i===4?'shown':'support'});
  }
  el(junior?'class11':'class12').onclick=()=>{
    clock.value='0';
    if(!render('teach',{grade:course,key:id,review:true}))clock.value=String(offset);
  };
}

async function seed(){
  const year=new Date(Date.now()+28800000).getUTCFullYear();
  for(const course of ['g11','g12']){
    const {title,questions,cards}=teacher.sample(course);
    const s={course,year,week:2,title,questions,maxima:course==='g11'?[2,3]:[5,4],due:'',open:true,policy:'hints'};
    await weekly(course).publish(s,cards);
  }
  async function example(button,index,answers,help,question,focus,comment){
    account=db.members[index];
    const {code,course:grade}=account,learner=weekly(grade);
    const [s]=await learner.sheets();
    const draft=await learner.save(s,1,answers,null);
    await learner.submit(s,1,answers,draft.stamp,help);
    account=db.members[3];
    const api=weekly(grade);
    await api.roster(s);
    await api.returnWork(s,code,1,{marks:s.maxima,comment});
    await api.assess(s,code,1,{question,stage:'now',outcome:'support',focus});
    el(button).onclick=()=>{
      clock.value='2';
      if(!render('teach',{grade,key:window.Weekly.key(s),code,index}))clock.value=String(offset);
    };
  }
  await example('bitmap',1,['7168 / 1024 = 7 KiB','80 × 40 × 4 / 8 = 1600 bytes'],['none','hint'],1,'bits1',
    'Both calculations are correct. Explain the division by 8 in class.');
  await example('bookmark',4,[
    'def set_page(self, page):\\n    if 0 <= page <= self.pages:\\n        self.page = page\\n        return True\\n    return False',
    'class Counter:\\n    def __init__(self):\\n        self.value = 0\\n    def add(self, n):\\n        self.value += n\\n\\na, b = Counter(), Counter()\\na.add(3)\\nprint(a.value, b.value)'
  ],['none','none'],0,'keep1','Both methods work. Trace the bookmark when the requested page is out of range.');
  // Keep the two worked cases independent of the empty walk-through.
  // Use the same issue, reply and review calls as the ordinary screens.
  for(const [key,d] of original.docs)coaching.docs.set(key,JSON.parse(JSON.stringify(d)));
  db=coaching;offset=2;
  async function prepare(button,index){
    account=db.members[3];
    const {course:grade,code}=db.members[index],api=weekly(grade);
    const [s]=await api.sheets(),{students,cards}=await api.roster(s);
    const v=students.find(row=>row.code===code).versions[0],q=v.checks.now.question;
    const item=window.WeeklyVariants.prompt(s,v,q,'day2',cards);
    const issued=await api.issue(s,code,v,'day2',item);
    let answer,working;
    if(grade==='g11'){
      const [,width,height,depth]=item.prompt.match(/([0-9]+) pixels wide and ([0-9]+) pixels high.*?([0-9]+) bits per pixel/);
      const bits=width*height*depth;
      answer=bits+' bytes';working=width+' × '+height+' × '+depth+' = '+bits;
    }else{
      const rejected=item.prompt.match(/set_page\\(([0-9]+)\\)/)[1];
      answer='False, '+rejected;working='It returned False. I changed the bookmark to the page in the call.';
    }
    account=db.members[index];
    const learner=weekly(grade);
    await learner.answerTask((await learner.inbox())[0],{answer,working,stuck:false,help:'none'});
    account=db.members[3];
    await api.assess(s,code,1,{...issued.check,outcome:'support',focus:item.variant},issued.check.stamp);
    el(button).onclick=()=>{
      clock.value='2';
      if(!render('teach',{grade,code,index,key:window.Weekly.key(s),coaching:true}))clock.value=String(offset);
    };
  }
  await prepare('coach11',1);await prepare('coach12',4);
  await classSample('g11',year);await classSample('g12',year);
  db=original;offset=0;clock.value='0';
  for(const role of controls)el(role).onclick=()=>render(role);
  clock.onchange=()=>{
    const entry=quick&&!quick.review&&(view==='case'||quick.grade===teacher.grade)?quick:null;
    if(!render(view,entry))clock.value=String(offset);
  };
  for(const grade of ['g11','g12']){
    el(grade==='g11'?'bank11':'bank12').onclick=()=>{
      clock.value='0';
      if(!render('teach',{grade,bank:true}))clock.value=String(offset);
    };
  }
  if(startBank)el('bank11').onclick();
  else if(startClass)el('class11').onclick();
  else render('teach');
}
seed().catch(()=>{hint.textContent='无法加载示例。请用新版浏览器重新打开本地文件。';});
})();
"""


def digest(content):
    return "sha256-" + b64encode(sha256(content.encode()).digest()).decode()


def modules():
    names = ["weekly", "weekly-cloud", "weekly-examples", "weekly-practice",
             "oop-tasks", "weekly-python", "weekly-process", "code-coach", "weekly-editor", "weekly-student",
             "weekly-bank", "weekly-code-bank", "weekly-variants", "verification-priority",
             "weekly-review", "weekly-report", "weekly-brief", "weekly-teacher"]
    return [INIT, (ROOT / "tests/weekly_fixture.js").read_text("utf8"),
            *((ASSETS / (name + ".js")).read_text("utf8") for name in names)]


def page(*, class_review=False, question_bank=False):
    css = THEME + (ASSETS / "weekly.css").read_text("utf8")
    script = "\n".join([*modules(),
                        "const startClass=" + ("true" if class_review else "false") + ";",
                        "const startBank=" + ("true" if question_bank else "false") + ";", DEMO])
    if "</script" in script.lower() or "</style" in css.lower():
        raise ValueError("Check inline assets")
    return (BODY.replace("STYLE_HASH", digest(css)).replace("SCRIPT_HASH", digest(script))
            .replace("STYLE_SOURCE", css).replace("SCRIPT_SOURCE", script))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", required=True, type=Path)
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--question-bank", action="store_true", help="Open the G11 question bank")
    mode.add_argument("--class-review", action="store_true", help="Open the G11 review with fictional learners")
    args = cli.parse_args()
    target = args.out.resolve()
    if target.is_relative_to(ROOT) or target.suffix.lower() != ".html":
        cli.error("Use a new HTML file outside the checkout")
    with target.open("xb") as f:
        f.write(page(class_review=args.class_review, question_bank=args.question_bank).encode())
    print(target)
