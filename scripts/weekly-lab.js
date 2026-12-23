// Disposable student and teacher accounts. The demo seeds one private draft
// with a reproducible error. All later edits use the normal weekly clients.
const teacher=window.WeeklyTeacher,student=window.WeeklyStudent;
const el=id=>document.getElementById(id),W=window.Weekly;
const screen=el('student'),panel=el('weekly-teacher'),picker=el('lab-task'),note=el('hint');
const clock=el('clock'),api=weekly('g12');
let role='learner',current='',busy=false;
const firstDraft=[
  'class PrintQueue:',
  '    def __init__(self, size):',
  '        self.jobs = [None] * size',
  '        self.front = 0',
  '        self.count = 0',
  '',
  '    def put(self, job):',
  '        if self.count == len(self.jobs):',
  '            return False',
  '        rear = self.front + self.count',
  '        if rear >= len(self.jobs):',
  '            return False',
  '        self.jobs[rear] = job',
  '        self.count += 1',
  '        return True',
  '',
  '    def take(self):',
  '        if self.count == 0:',
  '            return None',
  '        job = self.jobs[self.front]',
  '        self.front = (self.front + 1) % len(self.jobs)',
  '        self.count -= 1',
  '        return job'
].join('\n');
function updateGuide(){} // The shared in-memory adapter calls this after writes.
function option(s){
  const key=W.key(s);
  if(!Array.from(picker.children).some(item=>item.value===key))
    W.add(picker,'option','',W.titleOf(s)).value=key;
}
function restore(){picker.value=current;clock.value=String(offset);}
async function switchView(next,key,bank=false){
  if(busy||!student.prepareLeave()||teacher.editing()&&!window.confirm('放弃当前尚未保存的教师编辑？')){
    restore();return;
  }
  busy=true;
  const reporting=next==='report',teaching=reporting||next==='teacher';
  teacher.reset();student.stop();screen.replaceChildren();
  role=next;
  account=db.members[teaching?3:2];
  offset=Number(clock.value);
  current=key;restore();
  for(const id of ['learner','teacher','report'])el(id)?.setAttribute('aria-pressed',String(id===role));
  panel.hidden=!teaching;screen.hidden=teaching;
  if(teaching){
    note.textContent=reporting?'第 2、3 周有模拟记录。点 All weeks → Period report 可合并两周。切到学生 C，提交时选择分享摘要，再回来查看变化。':
      bank?'选择编程题，点 Start assignment 编辑并试发。切回学生即可查看新作业。':
      '这里只显示正式提交的版本。打开学生 C 的作业查看源代码，模拟口头复核后可切换到两天后。';
    panel.open=true;
    teacher.start('g12',bank?{python:true}:{key,review:reporting?'report':false});
  }else{
    const sheets=await weekly('g12').sheets();
    const fresh=sheets.find(s=>!Array.from(picker.children).some(item=>item.value===W.key(s)));
    for(const s of sheets)option(s);
    if(fresh){current=W.key(fresh);restore();}
    const selected=sheets.find(s=>W.key(s)===current);
    const demo=selected?.week===2&&(await weekly('g12').work(selected)).draft?.answers[0]===firstDraft;
    const pending=(await weekly('g12').inbox()).some(t=>t.sheet===current&&t.state==='sent');
    note.textContent=pending?'老师发来了复测题。点 Open check 作答，写出你判断的依据。':demo?
      '模拟草稿里有一处错误。先点 Check code，看看队列取走一个元素后，为什么没法复用空位。':
      '空白编程题可点 Insert starter。老师只看到已提交的答案，草稿不会交给老师。';
    student.mount(screen,()=>switchView('teacher',current),pending?null:current);
  }
  busy=false;
}
async function start(){
  const year=new Date().getUTCFullYear();
  const queue=window.WeeklyCodeBank.get('g12','py-queue');
  const tasks=[queue,...window.WeeklyCodeBank.list('g12').filter(item=>item!==queue)];
  for(const [i,item] of tasks.entries()){
    const s={course:'g12',year,week:i+2,title:item.title,due:'',open:true,policy:'hints',
      questions:[item.prompt],maxima:[item.marks]};
    await api.publish(s,[item.cards]);option(s);
  }
  account=db.members[2];
  const learner=weekly('g12');
  const sheet=(await learner.sheets()).find(s=>s.week===2);
  await learner.save(sheet,1,[firstDraft],null);
  if(reportLab){
    await reportLab();
    el('report').onclick=()=>switchView('report',current);
  }
  picker.onchange=()=>switchView(role,picker.value);
  clock.onchange=()=>switchView(role,current);
  el('learner').onclick=()=>switchView('learner',current);
  el('teacher').onclick=()=>switchView('teacher',current);
  el('bank').onclick=()=>switchView('teacher',current,true);
  await switchView(reportLab?'report':'learner',W.key(sheet));
}
start().catch(()=>{note.textContent='演示未能载入。请用新版桌面浏览器重新打开此文件。';});
})();
