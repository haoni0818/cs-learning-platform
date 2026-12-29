import test from 'node:test';
import assert from 'node:assert/strict';
import {layout,sites} from '../docs/park-src/display-sites.mjs';

const box=(x0,x1,z0,z1)=>({min:{x:x0,z:z0},max:{x:x1,z:z1}});
const overlaps=(a,b)=>a.min.x<b.max.x&&a.max.x>b.min.x&&a.min.z<b.max.z&&a.max.z>b.min.z;
function footprint(slot,extent,props){
  const {x,z,scale}=layout(slot,extent,props);
  const r=extent*scale;
  assert.ok(scale>0&&Number.isFinite(scale));
  return box(x-r,x+r,z-r,z+r);
}

test('Solstice and the library occupy separate ground, regardless of which appears first',()=>{
  // World-space bounds of the built-in assets, rounded outwards.
  const books=box(-.22,1.06,.15,1.19),picnic=box(-1,1.31,1.93,3.55);
  const flowers=box(-4.62,-2.56,1.11,2.39);
  const sample=footprint(null,1.20,[]);
  for(const prop of [books,picnic,flowers]){
    assert.deepEqual(sample,footprint(null,1.20,[prop]));
    assert.ok(!overlaps(sample,prop));
  }
  const legacy=layout(0,.5,[]);
  assert.deepEqual([legacy.x,legacy.z],[.64,1.17]);
  assert.ok(!overlaps(footprint(0,1.2,[books]),books));
  assert.deepEqual(layout(0,.5,[]),legacy);
});

test('even a full gallery leaves a separate preview plot for every legacy occupancy pattern',()=>{
  assert.equal(sites.length,7);
  for(let mask=0;mask<64;mask++){
    const occupied=sites.slice(0,6).flatMap(([[x,z]],i)=>
      mask&(1<<i)?[box(x-.1,x+.1,z-.1,z+.1)]:[]);
    const occupiedPlots=[...occupied];
    // An extreme extent exercises the maximum footprint at each yaw.
    for(const slot of [0,1,2,3,4,5,6,null]){
      const plot=footprint(slot,3,occupied);
      assert.ok(!occupiedPlots.some(b=>overlaps(plot,b)),String(mask)+' / '+slot);
      occupiedPlots.push(plot);
    }
  }
});
