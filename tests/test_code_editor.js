'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function editor(value,limit=6000){
  let saved=0,checked=0;
  const window={};
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/code-coach.js'),'utf8'),
    {window,Event,getComputedStyle:()=>({lineHeight:'23px'})});
  const field={value,maxLength:limit,selectionStart:0,selectionEnd:0,clientHeight:400,
    focus(){},setAttribute(){},dispatchEvent(e){if(e.type==='input')saved++;},
    setRangeText(text,start,end,mode){
      this.value=this.value.slice(0,start)+text+this.value.slice(end);
      this.selectionEnd=start+text.length;
      this.selectionStart=mode==='select'?start:this.selectionEnd;
    }
  };
  const indent=window.CodeCoach.bindEditor(field,()=>checked++);
  const select=(a,b=a)=>{field.selectionStart=a;field.selectionEnd=b;};
  const key=(key,mods={})=>{
    let handled=false;
    field.onkeydown({key,...mods,preventDefault(){handled=true;}});
    return handled;
  };
  return {field,select,key,indent,counts:()=>[saved,checked]};
}

test('a method selected from a diagnostic survives indentation, including a trailing newline',()=>{
  const start='class Book:\n',method='    def get_year(self):\n        return self.__year\n';
  const e=editor(start+method+'other = 1');
  e.select(start.length,start.length+method.length);
  e.indent();
  assert.equal(e.field.value,start+'        def get_year(self):\n            return self.__year\nother = 1');
  e.key('Tab',{shiftKey:true});
  assert.equal(e.field.value,start+method+'other = 1');
  assert.deepEqual(e.counts(),[2,0]);
});

test('editor respects the size limit and composition and leaves keyboard focus escapable',()=>{
  const e=editor('class A:',13);
  e.select(8);
  assert.equal(e.key('Enter',{isComposing:true}),false);
  e.key('Enter');
  assert.equal(e.field.value,'class A:\n    ');
  e.key('Tab');
  assert.equal(e.field.value,'class A:\n    ');
  e.key('Escape');
  assert.equal(e.key('Tab'),false);
  e.key('Enter',{ctrlKey:true});
  e.field.readOnly=true;
  assert.equal(e.key('Enter',{metaKey:true}),false);
  assert.deepEqual(e.counts(),[1,1]);
});
