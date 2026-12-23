'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
require('../web/school-ui/term-help.js');

// Exercise the same text-only renderer with a small in-memory question.
function question(inside=''){
  const parentNode={};
  const doc={createElement};
  function createElement(tag){
    return {
      tag,ownerDocument:doc,content:[],attrs:{},
      closest:selector=>selector.split(',').includes(inside),
      append(...nodes){this.content.push(...nodes);},
      replaceChildren(){this.content=[];},
      after(node){parentNode.note=node;node.parentNode=parentNode;},
      remove(){delete parentNode.note;},
      setAttribute(name,value){this.attrs[name]=value;},
      removeAttribute(name){delete this.attrs[name];},
      get textContent(){return this.content.map(v=>typeof v==='string'?v:v.textContent).join('');},
      set textContent(value){this.content=[value];}
    };
  }
  const parent=createElement('h2');
  parent.parentNode=parentNode;
  return {parentNode,render(text){
    globalThis.TermHelp.render(parent,text);
    assert.equal(parent.textContent,text);
    return parent.content.filter(c=>c.tag==='button');
  }};
}

test('plain text, abbreviations and units preserve the exact prompt',()=>{
  const {render}=question();
  const words=render('<img> ABCD IPX XPath 10kHz 4 ms | PCM PCM UTF-8 ASCII BCD RLE RGB LANs LAN IPv4 CSMA/CD DNS');
  assert.deepEqual(words.map(b=>b.textContent),['kHz','ms','PCM','UTF-8','ASCII','BCD','RLE','RGB','LANs','IPv4','CSMA/CD','DNS']);
  assert.ok(words.every(b=>b.type==='button'&&b.attrs['aria-expanded']==='false'));
});

test('one definition at a time, no calculations, no stale hint on a new question',()=>{
  const {render,parentNode}=question();
  const [pcm,rate]=render('Sample PCM at 8 kHz.');
  assert.equal(parentNode.note,undefined);
  pcm.onclick();
  assert.match(parentNode.note.textContent,/pulse-code modulation/i);
  rate.onclick();
  assert.equal(pcm.attrs['aria-expanded'],'false');
  assert.equal(rate.attrs['aria-describedby'],parentNode.note.id);
  assert.match(parentNode.note.textContent,/kilohertz/i);
  assert.doesNotMatch(parentNode.note.textContent,/[0-9]|PCM/);
  rate.onclick();
  assert.equal(parentNode.note.hidden,true);
  pcm.onclick();
  render('A different prompt');
  assert.equal(parentNode.note,undefined);
});

test('avoid nested controls and prompts asking for an expansion',()=>{
  for(const tag of ['label','button','a','summary','code','pre'])assert.deepEqual(question(tag).render('PCM'),[]);
  for(const text of ['What does PCM stand for?', 'Define RLE.', 'What is a LAN?', 'Expand RGB.']){
    assert.deepEqual(question().render(text),[]);
  }
});

test('network glossary keeps longer abbreviations intact and skips definitions',()=>{
  const {render}=question();
  const labels=['URL','HTTP','HTTPS','WLAN','LAN','WAP','NIC','WNIC','NAT','TTL','FTP'];
  assert.deepEqual(render(labels.join(' ')).map(b=>b.textContent),labels);
  assert.deepEqual(render('What does WNIC stand for?'),[]);
});
