'use strict';

// The client already owns Mistakes, hint history and flashcard ratings.
// Choose skills only. GuestRecall owns the natural-week clock and variant rotation.
window.PersonalReview=(()=>{
  const topic=id=>Math.floor(id/4);
  const current=(state,id)=>Number.isInteger(id)&&id>=0&&
    (id<24||window.GuestRecall.networks?.skills.includes(id))&&
    (window.GuestNetworks?.inChapter(state,topic(id))??id<24);

  // Match only the operation in a missed part. A broad tag on a mixed paper
  // cannot tell us which part a student missed. These are stable practice
  // skill IDs, not paper question numbers or course-selector values.
  // Topic review has its own question format. Reserve a separate range for
  // those links so they never enter a scored daily session or card rotation.
  const topics={1000:'array',1001:'stack',1002:'queue',1003:'linked',
    1004:'records',1005:'trace',1006:'parameters',1007:'testing'};
  const structures=[
    [1003,/linked list|free list|next node|link pointer/],
    [1002,/\b(queue|queues|dequeue|enqueue|fifo)\b|first in first out/],
    [1001,/\b(push|pop|lifo)\b|last in first out|stack (pointer|top|index|adt)|top of (the )?stack/],
    [1004,/record (field|type|structure)|field of (the |a )?record/],
    [1000,/array (index|indices|bound|subscript)|index (of |into )?(the )?array|out of bounds|off by one/]
  ];
  const trace=[1005,/trace table|trac(e|ing) (the |a )?(algorithm|loop)|loop (counter|bound|condition)|dry run/];
  const parameters=[1006,/\b(byref|byval|parameters?)\b|pass(ed|ing)? by (value|reference)|return value/];
  const operations={
    1:[
      [3,/\bbcd\b|binary coded decimal/],[7,/\boverflow\b/],
      [4,/ones? complement/],[5,/twos? complement/],[6,/signed (binary|integer|value)/],
      [2,/hexadecimal|\bhex\b/],[1,/\b(denary|decimal) (value )?(to|into) binary|convert .* (into|to) binary/],
      [8,/uppercase|upper case/],[9,/\bascii\b|character code/],[10,/utf 8|utf8/],[11,/\bpadding\b/],
      [12,/minimum (colour|color|bit) depth/],[13,/vector (file|image|graphic)/],
      [14,/bitmap|image (file )?size|pixels? .*(height|width|bits)/],[15,/(colour|color) depth/],
      [16,/quantis|quantiz|amplitude levels/],[18,/audio (file )?size|sound (file )?size|two channels?|stereo/],
      [19,/recording (length|time|duration)|duration of (the )?(recording|clip)/],
      [17,/sampling (frequency|rate)|sample rate|number of samples|samples per channel/],
      [21,/maximum run/],[20,/run length|\brle\b/],[22,/dictionary/],[23,/space saved|compression ratio/],
      [0,/\b(kibi|mebi|gibi)byte|\b(kib|mib|gib)\b/]
    ],
    2:[
      [24,/\blan\b|\bwan\b|local area network|wide area network/],[25,/shared? resources/],[26,/internet service provider|\bisp\b/],
      [29,/peer to peer|\bp2p\b/],[30,/(thin|thick) client/],[28,/client server|client .*server/],
      [32,/bus topology/],[33,/(star|hybrid) topology/],[34,/mesh topology/],
      [36,/mac address|forward.*frame/],[37,/network interface|\bnic\b/],[38,/\brouter|routing (table|(a )?packet)/],
      [40,/copper|fibre|fiber/],[41,/wireless access|wi fi/],[42,/satellite|microwave/],
      [46,/backoff|back off|jam signal|collision recovery/],[44,/carrier sens|csma/],[45,/collision/],
      [50,/subnet|\bcidr\b/],[49,/(private|public) ip/],[48,/\bipv[46]\b|ip address/],
      [52,/(private|public|hybrid) cloud/],[53,/cloud .*scal|scal.*cloud/],[54,/cloud .*availability/],
      [57,/\bdns\b|domain name|\burl\b/],[58,/streaming|buffering/],[56,/world wide web/]
    ],
    3:[
      [97,/\bsram\b|\bdram\b|(dynamic|static) ram/],[98,/\be{0,2}prom\b|rom technology/],[96,/\bram\b|\brom\b|volatile memory/],
      [100,/hard disk|magnetic disk|\bhdd\b/],[101,/solid state|\bssd\b|flash memory/],[102,/optical (disc|disk|storage)/],
      [104,/microphone|speaker/],[105,/laser print|3d print/],[106,/touch ?screen|virtual reality/],
      [108,/embedded system/],[110,/control loop|feedback loop/],[109,/sensor|actuator/],
      [113,/\bnand\b|\bnor\b|\bxnor\b/],[114,/\bxor\b|exclusive or/],[118,/truth table/],
      [116,/intermediate (output|value)/],[117,/logic (circuit|expression)/],[112,/gate symbol/]
    ],
    4:[
      [120,/stored program|von neumann/],[128,/fetch (decode |and )?execute|fetch cycle/],
      [129,/register transfer/],[130,/interrupt/],[121,/\b(pc|mar|mdr|cir|mbr)\b|program counter/],
      [122,/control unit|\balu\b/],[124,/(address|data|control) bus|bus width/],[125,/clock speed|cache size/],
      [126,/\b(hdmi|usb)\b/],[132,/two pass|symbol table/],[134,/(relative|indexed) addressing/],
      [133,/(indirect|direct|immediate) addressing/],[137,/\b(jpe|jpn|jmp|cmp)\b|conditional (jump|branch)/],
      [136,/\b(ldd|ldi|ldx|ldr|sto|acc)\b|accumulator/],[138,/\b(out|in) instruction\b/],
      [140,/logical shift/],[141,/arithmetic shift|cyclic shift|rotate/],[142,/bitmask|mask/]
    ],
    9:[trace,...structures],10:[...structures,parameters,trace],11:[parameters,trace,...structures],
    12:[[1007,/test (data|case|stub)|boundary (value|testing)|white box|black box/]],
    13:[[62,/float(ing)? point|mantissa|exponent/],[61,/file (organisation|organization|access)|serial file|sequential file/],
      [60,/user defined|enumerated|composite type|record type|pointer type/]],
    14:[[66,/(packet|circuit) switch/],[65,/tcp ip|transport layer|internet layer|link layer/],
      [64,/\b(http|ftp|smtp|pop3|imap|dns)\b|application (layer|protocol)/]],
    15:[[68,/pipelining|pipeline|\brisc\b|\bcisc\b/],[69,/parallel process|virtual machine|\b(simd|mimd|sisd|misd)\b/],
      [70,/boolean|logic (circuit|gate)|truth table|karnaugh|flip flop|de morgan/]],
    16:[[72,/scheduling|round robin|process state/],[73,/virtual memory|page fault|paging|segmentation/],
      [74,/translat|compiler|interpreter|lexical|syntax|postfix|reverse polish|\brpn\b/]],
    17:[[77,/certificate|signature/],[78,/\b(tls|ssl|https)\b/],[76,/encrypt|decrypt|public key|private key/]],
    18:[[80,/dijkstra|heuristic|shortest path|a star|pathfinding/],[82,/neuron|neural network|activation function/],
      [81,/supervised|reinforcement learning|training data/]],
    19:[...structures,trace,parameters],
    20:[[86,/setter|set method/],[85,/getter|private attribute|encapsulation|accessor/],
      [84,/constructor|\binit\b|instantiate|class definition|instance attribute/],
      [89,/\bclause|rule (head|body)/],[90,/query|unif(y|ication)|backtracking/],[88,/predicate|\bfacts?\b/],
      ...structures,trace,parameters]
  };
  // New AS courses are appended to the registry. Resolve each three-option
  // group relative to its own chapter, never a guessed global offset.
  // Bare conjunctions and SQL keywords in ordinary English are not evidence.
  const extension={
    5:[
      [/memory management|allocat.*\bram\b/,/process (management|scheduling)|time slic/,/file management|directory entr/],
      [/defragment|disk fragmentation/,/\bback ?ups?\b/,/file compression|compression utility/],
      [/\bcompil(er|ers|ation)\b/,/interpret(er|ation)/,/\bassembler\b/],
      [/break ?point/,/single step|step through/,/watch (window|list)|variable watch/]
    ],
    6:[
      [/data privacy|privacy of data/,/data security|security of data/,/data integrity|integrity of (the )?data/],
      [/firewall/,/anti ?(malware|virus)|virus scanner/,/encrypt|ciphertext/],
      [/range check|check the range/,/length check|check the length/,/format check|pattern check/],
      [/visual (check|verification)|compare by eye/,/double (data )?entry|enter.*twice/,/check ?sum/]
    ],
    7:[
      [/open source/,/freeware/,/shareware/],
      [/copyright/,/software licen[cs]|licen[cs]e (terms|agreement)/,/code of (conduct|ethics)|professional (body|ethics)/],
      [/\bbias(ed)?\b|unfair (outcome|decision)/,/privacy|personal information/,/accountability|responsibility for.*decision/]
    ],
    8:[
      [/primary key/,/foreign key|referential integrity/,/candidate key|alternate key/],
      [/one to one|1 to 1/,/one to many|1 to (many|m)/,/many to many|junction table/],
      [/repeating group|atomic value|first normal form|\b1nf\b/,/partial depend|second normal form|\b2nf\b/,/transitive depend|third normal form|\b3nf\b/],
      [/where (clause|condition|filter)|filter (the )?(records|rows)|clause where/,/group by|grouping (the )?(rows|records)/,/order by|sort (the )?(rows|records)/],
      [/insert into|insert (a )?(new )?row/,/update (statement|query|command)|set clause/,/delete from|delete (statement|query|command)/],
      [/data dictionary|metadata/,/query process(or|ing)/,/access (control|rights)|user privilege/]
    ],
    9:[
      [/abstraction|irrelevant detail/,/decompos|subproblems/,/stepwise refinement/],
      [/for loop|count controlled|counter controlled/,/while loop|pre condition loop|pre test/,/repeat (until|loop)|post condition loop|post test/],
      [/matchcount|matching count|count (the )?(matches|matching)/,/matchtotal|total of.*match|sum.*matching/,/largestmatch|largest match|maximum.*matching/]
    ],
    10:[
      [/record (type|field|structure)|field of (a |the )?record/,/integer array|array of integers/,/array of records/],
      [/start ?pointer|head pointer|head of (the )?(linked )?list/,/free ?pointer|free list/,/next ?pointer|link pointer|next node|linked list/],
      [/dequeue|first in first out|\bfifo\b/,/\bpop\b|top of (the )?stack|queue front/,/\b(push|enqueue|lifo)\b|stack pointer|queue rear|last in first out/],
      [/readfile|read (a |the )?(line|record) from/,/writefile|write (a |the )?(line|record) to/,/\beof\b|end of file/],
      [/copy.*(old|existing) (key|item|record)/,/insert.*(sorted|ordered) file|sorted file insertion/,/append after.*(end|eof)/]
    ],
    11:[
      [/length function|string length|length of (the |a )?string/,/left function|first (four|4) characters/,/mid function|substring|middle characters/],
      [/\bbyval\b|pass(ed|ing)? by value/,/\bbyref\b|pass(ed|ing)? by reference/,/function (return|result)|return (a |the )?value/],
      [/(logical|boolean) and\b|\band operator|both conditions.*true/,/(logical|boolean) or\b|\bor operator|either condition.*true/,
        /logical not|not operator|negat(e|ing) (the )?condition/]
    ],
    12:[
      [/structure chart|module hierarchy/,/identifier table/,/pseudocode (statement|design|notation)/],
      [/test stub|\bstubs?\b/,/black box/,/white box/],
      [/\bnormal (test |interior )?(data|value)/,/extreme (test |valid )?(data|value)|boundary (value|testing)/,/abnormal (test )?(data|value)|invalid test data/],
      [/(break ?point|pause|watch|inspect).*(before (the )?(first |while )?loop|initial value|before the first test)/,
        /(break ?point|watch|inspect|pause).*(each|every|inside|loop body)|(inside|within) the loop.*(break ?point|watch|inspect)/,
        /(break ?point|pause|watch|inspect).*(after (the )?(while )?loop|final (value|result)|loop ends)/]
    ]
  };
  for(const [chapter,groups] of Object.entries(extension)){
    const course=window.GuestNetworks?.course?.(Number(chapter)+1);
    if(!course||course.end-course.first!==groups.length)continue;
    const daily=groups.flatMap((row,i)=>row.map((pattern,j)=>[4*(course.first+i)+j,pattern]));
    operations[chapter]=daily.concat(operations[chapter]||[]);
  }
  // Both courses teach assembly but they use different short exercises.
  const assembly={133:92,134:92,136:93,137:94};
  const skillName=id=>(id<24?window.PaperFocus?.name(id):window.GuestNetworks?.topics?.[topic(id)-6]?.skills?.[id%4]?.name)||'';
  const words=s=>s.normalize('NFKC').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const ref=id=>typeof id==='string'&&/^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(id);
  const day=d=>Number.isSafeInteger(d)&&d>=0&&d<3000000;
  const mark=(score,max)=>Number.isInteger(score)&&Number.isInteger(max)&&score>=0&&score<=max&&max>0&&max<=75;
  const skills=new Set(Object.values(operations).flat().map(([id])=>id).concat(Object.values(assembly)));
  function clean(value){
    if(!value||typeof value!=='object'||Array.isArray(value))return;
    const rows=[];
    for(const [id,row] of Object.entries(value)){
      if(!ref(id)||!Array.isArray(row)||row.length<4||row.length>5)continue;
      const [date,score,max,...ids]=row;
      if(!day(date)||!mark(score,max)||score===max||new Set(ids).size!==ids.length||
          !ids.every(i=>skills.has(i)||window.ExamPractice?.permits(id,max,i)))continue;
      rows.push([id,[date,score,max,...ids]]);
    }
    if(rows.length)return Object.fromEntries(rows.sort((a,b)=>b[1][0]-a[1][0]).slice(0,24));
  }
  // The synced profile carries the last seven days of completed rounds.
  // An older signal could outlive the record of a successful response.
  const horizon=7;
  function note(state,id,today,score,max,meta,result){
    if(!ref(id)||!day(today)||!mark(score,max))return '';
    const recent=clean(state.pastFocus)||{};
    for(const key in recent)if(key===id||today-recent[key][0]>=horizon||recent[key][0]>today)delete recent[key];
    const targets=new Set();
    if(score<max&&result?.score===score&&result.max===max&&Array.isArray(result.parts)&&
        Array.isArray(meta?.chapters)&&!meta.locked&&(!meta.id||meta.id===id)){
      const rules=meta.chapters.filter(Number.isInteger).flatMap(n=>operations[n]||[]);
      const gaps=result.parts.filter(p=>mark(p?.score,p?.max)&&p.score<p.max)
        .sort((a,b)=>(b.max-b.score)-(a.max-a.score));
      for(const gap of gaps){
        const point=window.ExamPractice?.match(id,max,gap);
        if(point!==undefined){
          if(point!==null)targets.add(point);
          if(targets.size>=2)break;
          continue;
        }
        const text=words([gap.loss,gap.fix].filter(s=>typeof s==='string').map(s=>s.slice(0,1200)).join(' '));
        const namesSkill=id=>{
          if(id>=144)return false;
          const name=words(skillName(id));
          return name&&(' '+text+' ').includes(' '+name+' ');
        };
        const direct=rules.find(([id])=>namesSkill(id)||(assembly[id]&&namesSkill(assembly[id])))||
          rules.find(([id,pattern])=>!topics[id]&&pattern.test(text));
        if(direct){
          targets.add(direct[0]);
          if(assembly[direct[0]])targets.add(assembly[direct[0]]);
        }
        const optional=rules.find(([id,pattern])=>topics[id]&&pattern.test(text));
        if(optional)targets.add(optional[0]);
        if(targets.size>=2)break;
      }
    }
    const ids=[...targets].slice(0,2);
    if(ids.length)state.pastFocus=clean({[id]:[today,score,max,...ids],...recent});
    else if(Object.keys(recent).length)state.pastFocus=recent;
    else delete state.pastFocus;
    const scope=window.G11Daily?.current?.(state,today,!!window.ClassCloud?.code)?.scope||state;
    const next=ids.find(i=>current(scope,i)&&!window.GuestRecall.mastered(state,i));
    return next===undefined?'':skillName(next).replace(/\s*·\s*[123]$/,'');
  }

  function paperGaps(state,today){
    const result=new Map();
    for(const [ref,[date,score,max,...ids]] of Object.entries(clean(state.pastFocus)||{})){
      const age=today-date;
      if(age<0||age>=horizon)continue;
      for(const id of ids){
        // Retire a suggestion after independent recall. Never repeat it
        // tomorrow just because a second paper tested the same operation.
        let cleared=false;
        for(let d=today;d>=date;d--){
          const rows=state.logs?.[d];
          if(!state.days?.includes(d)||!window.PaperFocus.complete(rows))continue;
          const r=rows.find(r=>r.id===id||topics[id]&&r.id===ids[0]);
          if(r&&(d>=today-1||r.correct&&r.hintUsed===false)){cleared=true;break;}
        }
        if(cleared)continue;
        const priority=3+(1-score/max)*(1-age/horizon)*(id===ids[0]?1:0.8);
        const [,series,paper,q]=ref.toUpperCase().split('_');
        const reason='Review '+series+'/'+paper+' '+q;
        if(!result.has(id)||result.get(id).priority<priority)result.set(id,{id,priority,reason,day:date});
      }
    }
    return result;
  }

  // Reuse the existing optional slot only after daily goals and priority
  // reviews. A fresh question never counts as an extra check-in.
  function topicReview(state,today,rows){
    const gaps=[...paperGaps(state,today).values()].sort((a,b)=>b.priority-a.priority);
    for(const gap of gaps){
      const id=topics[gap.id];
      if(!id)continue;
      const item=window.RecapG11?.find(t=>t.id===id);
      const prior=rows[id];
      if(!item||prior&&(prior.day>=gap.day||prior.wins?.length===3||prior.pending?.length||
        prior.day+(prior.step===2?7:1)>today))continue;
      return {type:'topic',due:today,item:{id:'paper/'+id+'/'+gap.day,topics:[id]},
        name:gap.reason,label:'Practise '+item.name};
    }
    return null;
  }

  function misses(state,id,today,optional=false){
    const rows=state.skillMisses?.[id];
    if(!Array.isArray(rows))return 0;
    const limit=window.GuestRecall.size(id);
    const datedCheck=m=>m.quickCheck===true&&Number.isSafeInteger(m.quickDay)&&m.quickDay>=0&&m.quickDay<3000000;
    const extra=m=>(m.via&8)||((m.via&4)&&!datedCheck(m));
    return new Set(rows.slice(0,limit).filter(m=>m?.corrected===false&&!window.GuestRecall?.resolvedCheck?.(m,today)&&
      Number.isInteger(m.index)&&m.index>=0&&m.index<limit&&
      Number.isInteger(m.via)&&m.via>0&&m.via<16&&(!optional||extra(m))).map(m=>m.index)).size;
  }
  const missed=n=>n>1?n+' open mistakes':'Missed question';
  function scheduled(state,today,row){
    const {id,due}=row;
    const n=misses(state,id,today);
    if(row.assisted)return {id,reason:'Used a hint',priority:2};
    if(n&&row.stage===0)return {id,reason:missed(n),priority:Math.min(n,2)};
    return {id,reason:due<today?'Review overdue':'Review due',priority:0};
  }
  function order(state,today,rows){
    // Give a difficult item at most two days' head start. Older reviews
    // eventually take precedence. Keep homework transfers in their own order.
    const work=[],skills=[];
    for(const row of rows){
      if(Number.isInteger(row.id))skills.push({row,rank:row.due-scheduled(state,today,row).priority});
      else work.push(row);
    }
    skills.sort((a,b)=>a.rank-b.rank||a.row.due-b.row.due);
    return work.concat(skills.map(s=>s.row));
  }

  const sameTask=(id,a,b)=>window.GuestRecall.sameOperation?.(id,a,b)??true;
  function recent(state,today){
    const last=new Map();
    if(!Array.isArray(state.days))return last;
    for(let day=today;day>=today-6;day--){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!window.PaperFocus.complete(rows))break;
      for(const r of rows){
        if(!last.has(r.id))last.set(r.id,{day,indices:[]});
        const activity=last.get(r.id);
        // An unaided conversion in the other direction does not settle
        // a hinted answer. Resolve only the most recent try per operation.
        if(r.correct&&r.hintUsed===true&&!activity.helped&&
            !activity.indices.some(i=>sameTask(r.id,i,r.index))){
          activity.helped=true;
          activity.source=r.index;
          activity.hintDay=day;
        }
        activity.indices.push(r.index);
      }
    }
    return last;
  }
  // Use the existing log and public question indices. Do this only when
  // opening a new, ordinary Daily prompt. Drafts and assigned variants win.
  function afterHint(state,id,today,items,preferred){
    if(!Number.isInteger(id)||!Array.isArray(items)||items.length>256||
       !items[preferred]||state.reviews?.[id]?.due!=null||
       window.GuestRecall.pendingCheck?.(state,id))return preferred;
    const activity=recent(state,today).get(id);
    if(!activity?.helped||activity.day>=today||!items[activity.source])return preferred;
    const key=i=>items[i]?.prompt?.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
    const held=new Set([key(activity.source)]);
    for(const run of Object.values(state.sessions||{})){
      if(run?.cards||!Array.isArray(run?.ids)||!run.ids.slice(run.results?.length??0).includes(id))continue;
      if(run.ids[run.pos]===id)held.add(key(run.item));
      held.add(key(run.variants?.[id]));
    }
    const seen=new Set([...activity.indices,...window.GuestRecall.wins(state,id),state.recent?.[id]].map(key));
    const options=items.map((_,i)=>i).filter(i=>sameTask(id,activity.source,i)&&key(i)&&!held.has(key(i)));
    const fresh=options.filter(i=>!seen.has(key(i)));
    const choices=fresh.length?fresh:options;
    if(!choices.length||choices.includes(preferred))return preferred;
    return choices[(today+id)%choices.length];
  }
  function suggestions(state,today,pool,topics){
    const last=recent(state,today),recall=window.GuestRecall;
    const active=new Set(recall.queue(state,today).filter(r=>r.status!=='kept').map(r=>r.id));
    const options=[],gaps=paperGaps(state,today);
    for(const id of pool){
      if(!current(state,id))continue;
      const cards=window.GoalCard.cardsFor(id);
      if(cards.includes(state.goalCards?.[today]))continue;
      const attempt=last.get(id);
      if(attempt?.day===today)continue;
      // A later quick-check miss can follow three wins in the very same
      // operation. Only its due, fresh variant can override that history.
      const quick=topics&&state.skillMisses?.[id]&&window.ChapterReview?.dailyPick(state,id,today,topics);
      if(active.has(id)||recall.mastered(state,id)){
        if(quick)options.push({id,reason:'From a chapter check',priority:2,day:quick.due,quick});
        continue;
      }
      if(gaps.has(id)){
        options.push(gaps.get(id));
        continue;
      }
      if(attempt?.helped){
        options.push({id,reason:'Used a hint',priority:3,day:attempt.hintDay});
        continue;
      }
      // A quick check has its own calendar. A same-day correction still
      // needs a different prompt on a later school week.
      if(quick){
        options.push({id,reason:'From a chapter check',priority:2,day:quick.due,quick});
        continue;
      }
      // Extra and shared questions can leave a miss without a dated review.
      // A subsequent independent pass on any variant retires that suggestion.
      const n=misses(state,id,today,true);
      if(n&&!recall.wins(state,id).length){
        options.push({id,reason:missed(n),priority:Math.min(n,2),day:today});
        continue;
      }
      // Only an explicit, dated Again rating can suggest a matching exercise.
      // A more recent daily attempt supersedes it, even on another variant.
      const again=cards.map(card=>window.GuestCards.entry(state,card))
        .filter(c=>c&&!c.known&&c.due<=today&&(!attempt||c.day>attempt.day))
        .sort((a,b)=>a.due-b.due)[0];
      if(again)options.push({id,reason:'Marked Again',priority:0,day:again.due});
    }
    return options.sort((a,b)=>b.priority-a.priority||a.day-b.day);
  }

  function personalise({state,today,ids,due,pool,pick,skip,topics,planned}){
    // ids is the temporary plan, never the stored daily session. Reserve
    // one ordinary rotation slot and every teacher choice and due review.
    if(ids.length>3||state.sessions?.daily?.day===today||state.days?.includes(today))return;
    const free=ids.filter(id=>Number.isInteger(id)&&!due.includes(id)&&id!==pick);
    const short=ids.length<3;
    if(!short&&free.length<2||short&&!topics)return;
    for(const {id,quick} of suggestions(state,today,pool,topics)){
      if(id===skip||id===pick||id===planned?.point||due.includes(id))continue;
      if(quick&&planned?.weekPoints?.includes(id)&&!planned.ids.includes(id))continue;
      if(short){
        // The rotation can be empty after three historical wins. Restore
        // at most one due chapter check without removing any planned item.
        if(!quick)continue;
        if(!ids.includes(id))ids.push(id);
        return quick;
      }
      if(ids.includes(id))return quick;
      // Preserve the G12 mix of programming and Paper 3. Replace the same
      // topic first to avoid presenting two closely related prompts.
      const match=ids.find(other=>topic(other)===topic(id));
      const programming=n=>window.GuestNetworks?.isProgramming?.(topic(n))??n>=84;
      const sameStrand=other=>other!==planned?.point&&programming(other)===programming(id);
      let replace=match??free.findLast(sameStrand);
      // Keep a lone exam point in G12 when a basic question in the same
      // strand can make room instead. A review still fits without a spare.
      const exam=n=>window.GuestNetworks?.topics?.[topic(n)-6]?.examChapter;
      if(state.chapter===3&&exam(replace)&&!exam(id)&&ids.filter(exam).length===1)
        replace=free.findLast(other=>sameStrand(other)&&!exam(other))??replace;
      if(!free.includes(replace)||replace===planned?.point)continue;
      if(planned?.ids.includes(replace)&&!planned.ids.includes(id)&&
        !ids.some(other=>other!==replace&&planned.ids.includes(other)))continue;
      ids[ids.indexOf(replace)]=id;
      return quick;
    }
  }

  function focus(state,today,ids){
    const review=window.GuestRecall.queue(state,today).filter(r=>r.status==='due'&&
      ids.includes(r.id)&&current(state,r.id));
    const first=order(state,today,review)[0];
    const choice=first?scheduled(state,today,first):suggestions(state,today,ids)[0];
    return choice?{id:choice.id,reason:choice.reason}:null;
  }
  return Object.freeze({order,personalise,focus,afterHint,clean,note,topicReview});
})();
