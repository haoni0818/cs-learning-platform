'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const window={
  GuestCards:{entry:(state,id)=>state.cardReviews?.[id]},
  NetworkExplain:{ready:state=>state.network},
  G12Recall:{ready:state=>state.short},
  CasePractice:{misses:state=>state.cases||[],describe:()=>({type:'Be the Examiner',topic:'Images'})},
  CSLab:{misses:state=>state.labs||[],describe:()=>({topic:'Sound'})}
};
vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/next-review.js','utf8'),{window});
const pick=(state,deck={},skills=[])=>window.NextReview.pick({state,today:45,
  current:id=>id>=24&&id<60,skills,deck:{ready:[],...deck},
  skillName:id=>'Skill '+id,cardName:id=>'Deck '+Math.floor(id/10)});
const network={id:24,index:1,name:'Network reach',day:42};
const short={id:'rules',index:0,name:'Rules',day:40};

test('A completed day offers one retry from the current course and respects saved progress',()=>{
  const state={chapter:2,network,short,labs:[{day:40,correct:false}],cases:[{day:41,corrected:false}]};
  const first=JSON.stringify(state);
  assert.equal(pick(state).item,network);
  assert.equal(pick({...state,chapter:3}).item,short);
  assert.equal(pick({...state,chapter:1}).type,'lab');
  assert.equal(pick({...state,chapter:1,labs:[{day:40,correct:true}]}).type,'case');
  assert.equal(JSON.stringify(state),first);
  assert.equal(pick({labs:[{day:45,correct:false}],cases:[{day:45,corrected:false}]}),null);
  assert.equal(pick({chapter:3,network}),null);
});

test('Resume interrupted work and give scheduled homework precedence over an optional retry',()=>{
  const other={day:45,ids:[0,1],pos:1};
  const local={day:45,ids:[24,28],pos:1};
  const state={chapter:2,network,sessions:{scheduled:other}};
  assert.equal(pick(state,{},[24]).item,network);
  assert.equal(state.sessions.scheduled,other);
  assert.equal(pick({...state,sessions:{review:local}}).name,'Skill 28');
  assert.equal(pick({...state,sessions:{review:{...local,day:44}}}).item,network);
  assert.equal(pick({...state,sessions:{}},{},[25,26]).label,'Review 2 questions');
  assert.equal(pick({...state,sessions:{}},{},['homework']).type,'scheduled');
  assert.equal(pick(state,{paused:{ids:[60,61],pos:1}}).label,'Resume 1 flashcard');
  assert.equal(pick(state,{apply:{day:45,ids:[28],results:[]}}).type,'apply');
});

test('Older due cards can precede a self-check, ties favour a missed explanation',()=>{
  const state={chapter:2,network,cardReviews:{60:{due:42}}};
  const deck={ready:[60,61,62,63,70]};
  assert.equal(pick(state,deck).label,'Review 4 flashcards');
  state.cardReviews[60].due=43;
  assert.equal(pick(state,deck).item,network);
  assert.equal(pick({chapter:2},{ready:[60]}).label,'Review 1 flashcard');
});
