'use strict';

// Labels describe the application task, not a diagnosis of why it went wrong.
window.P3Insights=(()=>{
  const topics={
    'd13-63_1':['13.2','哈希冲突与线性探测','Linear probing','给两个键相同的初始地址，让学生标出第二个键的落点。','Give two keys the same address and ask where the second key goes.'],
    'd13-83_1':['13.3','浮点数解码','Floating-point decoding','先分别读出尾数和指数，再算十进制值。','Decode the mantissa and exponent separately before multiplying.'],
    'd13-83_2':['13.3','浮点数规格化','Normalisation','把尾数左移一位，让学生解释指数要怎样变才能保持数值不变。','Shift the mantissa left once. Ask how to keep the value unchanged.'],
    'd13-97_1':['13.3','上溢和下溢','Overflow and underflow','分别给出过大的数和过于接近零的非零数，让学生指出表示范围的哪一端被越过。','Use one large value and one tiny non-zero value. Identify which limit each exceeds.'],
    'd14-21_1':['14.1','网络分层与数据单元','Network data units','让学生按发送顺序给 TCP、IP 和以太网的数据单元命名。','Ask students to label the data units at the TCP, IP and Ethernet stages.'],
    'd14-33_1':['14.1','邮件收发协议','Email protocols','让学生给发信和跨设备同步邮件分别选择协议。','Ask for one protocol to send mail and another to synchronise two devices.'],
    'd15-15_1':['15.1','流水线周期数','Pipeline timing','先画出第一条指令占用的周期，再填第二条指令的完成时间。','Draw the first instruction, then mark when the second finishes.'],
    'd15-50_1':['15.2','全加器真值表','Full-adder truth table','用三个输入中恰好有两个 1 的情况，分别求和位和进位。','Set exactly two inputs to 1. Ask for the sum bit and the carry bit.'],
    'd15-58_1':['15.2','JK 触发器时序','JK flip-flop timing','先标出有效时钟沿，再逐个更新输出状态。','Mark the active clock edges before tracing the output.'],
    'd15-70_1':['15.2','卡诺图 · 单组化简','K-map · one group','圈出一组后，只保留整组内取值不变的变量。','Circle one group and keep only the variables that stay fixed.'],
    'd15-74_1':['15.2','半加器组合','Two half adders','先算两个半加器各自的进位，再合并进位。','Find both carry signals before combining them.'],
    'd15-77_1':['15.2','NOR 锁存器','NOR latch','先标出初始输出，再按输入变化顺序逐步跟踪反馈。','Mark the initial output, then trace the feedback after each input change.'],
    'd15-78_1':['15.2','卡诺图 · 两组化简','K-map · two groups','用另一张卡诺图，先让学生圈组，再分别写出乘积项，检查有没有漏掉重叠的格子。','Use a fresh map. Ask students to circle the groups and explain which cell they share.'],
    'd16-09_1':['16.1','进程状态转换','Process states','给出一次 I/O 请求和一次完成事件，让学生画出状态变化。','Trace the process state when an I/O request starts and when it completes.'],
    'd16-17_1':['16.1','FCFS 与 SJF 等待时间','FCFS and SJF waiting time','先画甘特图，再用开始时间减去到达时间，逐个计算等待时间。','Draw the timeline and subtract each arrival time from the start time.'],
    'd16-22_1':['16.1','最短剩余时间调度','Shortest remaining time','在每个新进程到达时，比较就绪进程的剩余时间。','At each arrival, compare the remaining CPU times.'],
    'd16-22_2':['16.1','轮转调度','Round robin','每个时间片结束时，写一次就绪队列。','Write down the ready queue at the end of each time slice.'],
    'd16-30_1':['16.1','分页地址转换','Page translation','分开写页号和偏移量，查页表后检查偏移量有没有改变。','Split the address and check whether the offset changes after translation.'],
    'd16-35_1':['16.1','FIFO 与 LRU 页面置换','FIFO and LRU','用相同的访问序列，检查命中后两种算法各自会更新什么。','Run the same reference string and compare what changes on a hit.'],
    'd16-40_1':['16.1','分段边界检查','Segment bounds','比较最后一个有效偏移量和第一个越界偏移量。','Compare the last valid offset with the first invalid offset.'],
    'd16-49_1':['16.2','词法分析','Lexical analysis','在一行赋值语句中划分词素，再标出标识符。','Separate the lexemes in one assignment, then mark the identifiers.'],
    'd16-53_1':['16.2','错误类型辨析','Error classification','用缺少括号和类型不匹配两个例子，判断哪个阶段能发现错误。','Compare a missing bracket with a type mismatch and name the checks that detect them.'],
    'd16-68_1':['16.2','语法图','Syntax diagrams','选一个边界字符串，让学生逐条指出走过的路径。','Pick a borderline string and trace its path through the diagram.'],
    'd16-72_1':['16.2','中缀转逆波兰式','Infix to RPN','把同一个表达式加上不同的括号，比较两个后缀序列。','Change the brackets and compare the two postfix sequences.'],
    'd16-72_2':['16.2','逆波兰式 · 运算顺序','RPN · operand order','用减法或除法检查先出栈的是左操作数还是右操作数。','Use a subtraction or division to test which operand is popped first.'],
    'd16-76_1':['16.2','逆波兰式 · 栈跟踪','RPN · stack trace','让学生用一组新数字演示减法。先标出右操作数，再写出运算后完整的栈。','Trace a new subtraction. Mark the right operand and write the whole stack after the operation.'],
    'd17-12_1':['17.1','公钥与私钥的用途','Public and private keys','先指出谁是接收者，再判断发送和接收分别使用哪把密钥。','Identify the recipient before selecting the keys for sending and receiving.'],
    'd17-49_1':['17.1','量子密钥分发 · 筛选','QKD · sifting','先逐列标记双方基相同的位置，再抄出保留的比特。','Mark matching bases before writing down the retained bits.']
  };
  // Structural coverage of the full pack, independent of student activity
  // or the teacher's current publication. No private text is needed.
  function coverage(ids){
    const rows=new Map();
    for(const key of ids){
      const chapter=key.slice(1,3);
      if(!rows.has(chapter))rows.set(chapter,{chapter,cards:0,checks:0,open:0});
      const type=key.startsWith('f')?'cards':window.P3Pairs.tasks.includes(key)?'checks':'open';
      rows.get(chapter)[type]++;
    }
    return [...rows.values()].sort((a,b)=>a.chapter.localeCompare(b.chapter));
  }
  const dayLabel=d=>new Date(d*86400000).toISOString().slice(0,10);
  const counts=()=>({known:0,wrong:0,fixed:0,again:0,againWrong:0,help:0});
  function add(c,r){
    if(r.outcome==='help'){c.help++;return}
    if(r.rating==='known'){
      c.known++;
      if(r.outcome!=='first')c.wrong++;
      if(r.outcome==='fixed')c.fixed++;
    }else{
      c.again++;
      if(r.outcome!=='first')c.againWrong++;
    }
  }
  function summarise(data,{days=0,unit=''}={}){
    const {rows,today,week}=data;
    if(!Number.isInteger(today)||!Array.isArray(week)||week.length!==2||
      !week.every(w=>Number.isSafeInteger(w.size)&&w.size>=0&&Number.isSafeInteger(w.submitted)&&
        w.submitted>=0&&w.submitted<=w.size)||!Array.isArray(rows))throw Error('Incomplete report');
    const seen=new Map(),people=new Set(),paired=new Set(),total=counts(),groups=new Map();
    const start=days?today-days+1:0;
    for(const row of rows){
      if(!window.P3Pairs.valid(row)||!Object.hasOwn(topics,row.task)||!Number.isSafeInteger(row.day)||
        row.day<0||row.day>today||!Number.isSafeInteger(row.person)||row.person<0||row.person>=week[1].size)
        throw Error('Invalid round record');
      const key=row.person+'/'+row.task,old=seen.get(key);
      if(old){
        if(old.day!==row.day||old.rating!==row.rating||old.outcome!==row.outcome)throw Error('Conflicting first attempts');
        continue;
      }
      seen.set(key,row);
      if(row.day<start||unit&&topics[row.task][0]!==unit)continue;
      people.add(row.person);
      if(row.outcome!=='help')paired.add(row.person);
      if(!groups.has(row.task))groups.set(row.task,{task:row.task,...counts()});
      add(groups.get(row.task),row);add(total,row);
    }
    const list=[...groups.values()].sort((a,b)=>b.wrong-a.wrong||b.known-a.known||a.task.localeCompare(b.task));
    return {list,total,shared:people.size,paired:paired.size,start,today,week,unit};
  }
  // Exports contain cohort counts only. No account ID, person index or response.
  function csv(summary,english,source){
    const output=[english?
      ['Source','From (Shanghai)','Through','Unit','Task','Got it · checked','Got it · missed','Of those · corrected',
        'Again · checked','Again · missed','Help before check']:
      ['来源','起始日期（上海）','截至日期','单元','应用题','自评记住首答数','其中首答错','首答错后自行改对','仍需复习首答数','其中首答错','先看提示或解法']];
    for(const row of summary.list){
      const t=topics[row.task];
      output.push([source,summary.start?dayLabel(summary.start):english?'All':'全部',dayLabel(summary.today),
        t[0],t[english?2:1],row.known,row.wrong,row.fixed,row.again,row.againWrong,row.help]);
    }
    return '\ufeff'+output.map(c=>c.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n');
  }
  return Object.freeze({topics,dayLabel,coverage,summarise,csv});
})();
