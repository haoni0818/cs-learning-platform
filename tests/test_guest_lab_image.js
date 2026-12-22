'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/lab-image.js'),'utf8'),{window});
const {rasterise}=window.LabImage;
const size=320*200;

test('image resampling averages each source block before reducing colour depth',()=>{
  const source=new Uint8ClampedArray(4*size);
  source.set([255,0,0,255],0);
  source.set([0,255,0,255],4);
  source.set([0,0,255,255],320*4);
  source.set([255,255,255,255],321*4);
  const half=rasterise(source,160,24);
  const quarter=rasterise(source,80,24);
  assert.equal(half.length,4*160*100);
  assert.equal(quarter.length,4*80*50);
  assert.deepEqual([...half.slice(0,8)],[128,128,128,255,0,0,0,255]);
  assert.deepEqual([...quarter.slice(0,4)],[32,32,32,255]);
  assert.deepEqual([...rasterise(source,160,1).slice(0,4)],[255,255,255,255]);
  assert.throws(()=>rasterise(source,0,24),/Invalid/);
  assert.throws(()=>rasterise(source,320,3),/Invalid/);
});

test('a full RGB test chart reaches each palette bound and survives a 24-bit pass unchanged',()=>{
  const chart=new Uint8ClampedArray(4*size);
  for(let i=0;i<size;i++){
    chart.set([Math.round((i%40)*255/39),Math.round(Math.floor(i/40)%40*255/39),
      Math.round(Math.floor(i/1600)*255/39),255],4*i);
  }
  for(const bits of [1,4,8]){
    const rgba=rasterise(chart,320,bits);
    assert.equal(new Set(new Uint32Array(rgba.buffer)).size,2**bits);
  }
  assert.ok(Buffer.from(rasterise(chart,320,24)).equals(Buffer.from(chart)));
});
