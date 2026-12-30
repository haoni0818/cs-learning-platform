'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const script=readFileSync(path.join(__dirname,'../deploy/vercel/studio.js'),'utf8');
const proposal=(key,recipe,state,reason)=>({id:key.repeat(32),recipe,state,reason,
  custom:true,wording:'Rewrite number '+key});

async function library(rows){
  let editor;
  const window={scrollY:0,StudioEditor:{},StudioLog:{list:()=>({mine:[],plays:[]})},
    StudioClass:{validId:id=>/^[a-f0-9]{32}$/.test(id)},
    StudioCodes:{parse:recipe=>{
      const [,skill,index,style]=recipe.split('/').map(Number);
      return {kind:0,skill,index,style};
    }},
    StudioRemixView:{edit:(_,api)=>{editor=api;}}};
  vm.runInNewContext(script,{window});
  const all=[];
  function add(parent,tag,cls,textContent){
    const node={parent,tag,cls,textContent,isConnected:true,setAttribute(){},focus(){},replaceChildren(){},remove(){}};
    all.push(node);return node;
  }
  const button=(parent,cls,text,click)=>Object.assign(add(parent,'button',cls,text),{click});
  const cloud={studioReasons:{conditions:'Include all conditions.'},myProposals:async()=>rows};
  window.QuestionStudio.mount({}, {add,button,cloud,target:'#studio/mine'});
  await new Promise(resolve=>setImmediate(resolve));
  return {all,editor:()=>editor};
}

test('return notes are visible ahead of pending work and follow the specific revision into the editor',async()=>{
  const {all,editor}=await library([
    proposal('a','2/2/5/0','pending'),
    proposal('b','2/2/3/0','declined','conditions'),
    proposal('c','2/2/3/1','declined','conditions'),
    proposal('d','2/2/7/0','declined','unknown')
  ]);
  const notes=all.filter(n=>n.cls==='studio-revision-note');
  assert.equal(notes.length,2);
  assert.equal(notes[0].parent.parent.parent.tag,'div');
  assert.equal(notes[1].parent.parent.parent.tag,'details');
  assert.match(all.find(n=>n.parent?.cls==='studio-inbox'&&n.tag==='p').textContent,/1 to revise/);
  assert.equal(all.find(n=>n.tag==='strong'&&n.parent?.parent?.cls==='studio-submission').textContent,'Rewrite number b');
  all.find(n=>n.textContent==='Revise').click();
  assert.equal(editor().initialWording,'Rewrite number b');
  assert.equal(editor().revisionId,'b'.repeat(32));
  assert.equal(editor().revisionNote,'Teacher feedback · Include all conditions.');
});

test('a newer submission in another style retires the old reminder without deleting the note',async()=>{
  const {all}=await library([
    proposal('a','2/2/3/1','approved'),
    proposal('b','2/2/3/0','declined','conditions')
  ]);
  assert(!all.some(n=>n.textContent?.includes('to revise')));
  const note=all.find(n=>n.cls==='studio-revision-note');
  assert.equal(note.parent.parent.parent.tag,'details');
  assert.equal(note.parent.parent.parent.open,false);
});
