// Solstice • an enamel garden orrery. Run with node orrery.cjs beside Three.js.
// All colours, relief, cutouts and clouds are geometry or vertex paint.
const T = require('three');
const fs = require('node:fs');
const path = require('node:path');
const { PI, sin, cos, abs, max, min } = Math;
const tau = 2 * PI, deg = PI / 180;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const X = v(1), Y = v(0, 1), Z = v(0, 0, 1), O = v();
const cross = (a, b) => v().crossVectors(a, b).normalize();
const add = (a, b, t = 1) => a.clone().addScaledVector(b, t);
const polar = (x, y, angle) => add(x.clone().multiplyScalar(cos(angle)), y, sin(angle));
const frame = (p, x = X, y = Y, z = cross(x, y)) => new T.Matrix4().makeBasis(x, y, z).setPosition(p);
const radial = a => polar(Z, X, a);
const tangent = a => polar(X, Z, -a);
const point = (r, h, a) => add(v(0, h), radial(a), r);
const rgb = hex => new T.Color(hex);
const mix = (a, b, t) => rgb(a).lerp(rgb(b), min(1, max(0, t)));
const groups = [];
function finish(name, metallicFactor, roughnessFactor, glow = 0) {
  const g = {
    material: { name, pbrMetallicRoughness: { metallicFactor, roughnessFactor }, emissiveFactor: rgb(glow).toArray() },
    positions: [], normals: [], colors: [], indices: [],
  };
  groups.push(g);
  return color => ({ g, color });
}
const metal = finish('Brushed brass', .51, .31, 0x261400);
const gild = finish('Gold leaf', .41, .26, 0x66410d);
const glass = finish('Kiln enamel', .15, .24);
const vitreous = finish('Gemstone', .16, .22, 0x071c24);
const stone = finish('Painted porcelain', .06, .36);
const sunlight = finish('Amber lantern', .17, .19, 0xf5790a);
const flame = finish('Sunfire trim', .21, .23, 0xffbc38);
const brass = metal(0xe1a44e), dark = metal(0x8b512a), gold = gild(0xffdf82);
const navy = glass(0x192e4b), teal = glass(0x107778);
const jade = glass(0x4fc2aa), opal = vitreous(0x8ff6d3), pearl = stone(0xffefc3);

// Accumulate indexed primitives by surface finish so each finish costs one draw.
function emit(shape, paint, matrix) {
  const { g, color } = paint;
  const start = g.positions.length / 3;
  if (matrix) shape.applyMatrix4(matrix);
  const { position, normal } = shape.attributes;
  const flat = typeof color === 'number' ? rgb(color) : null;
  for (let i = 0; i < position.count; i++) {
    const p = v().fromBufferAttribute(position, i);
    const n = v().fromBufferAttribute(normal, i).normalize();
    const c = flat || color(p, n);
    g.positions.push(...p.toArray());
    g.normals.push(...n.toArray());
    // Four 16-bit lanes keep vertex data aligned without losing dark enamel tones.
    g.colors.push(...c.toArray().map(x => Math.round(65535 * x)),65535);
  }
  const index = shape.index?.array;
  const A = v(), B = v(), C = v();
  for (let i = 0; i < (index?.length ?? position.count); i += 3) {
    const a = index ? index[i] : i, b = index ? index[i+1] : i+1, c = index ? index[i+2] : i+2;
    // Revolved end caps meet at a single point on the axis.
    A.fromBufferAttribute(position,a);
    B.fromBufferAttribute(position,b).sub(A);
    C.fromBufferAttribute(position,c).sub(A);
    if (B.cross(C).lengthSq() > 1e-23) g.indices.push(start+a, start+b, start+c);
  }
}
function lathe(profile, paint, seg = 64) {
  emit(new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), seg), paint);
}
function globe(p, radius, mat, width = 16, height = 10, axis = Y) {
  const geom = new T.SphereGeometry(radius, width, height);
  geom.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, axis));
  emit(geom, mat, frame(p));
}
function pin(a, b, r, mat, seg = 10, top = r) {
  const dir = b.clone().sub(a);
  const geom = new T.CylinderGeometry(top, r, dir.length(), seg);
  geom.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, dir.normalize()));
  emit(geom, mat, frame(a.clone().lerp(b, .5)));
}
function block(p, x, y, w, h, d, mat) {
  emit(new T.BoxGeometry(w, h, d), mat, frame(p, x, y));
}
function hoop(p, x, y, radius, wire, mat, steps = 88, sides = 6) {
  emit(new T.TorusGeometry(radius, wire, sides, steps), mat, frame(p, x, y));
}
function scroll(points, wire, mat, steps = 14, sides = 5) {
  emit(new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, wire, sides), mat);
}

// A folded lozenge with a bright raised spine. Used on the plinth, rings and sun.
function leaf(p, x, y, w, h, d, mat) {
  const geo = new T.OctahedronGeometry(1).scale(w, h, d);
  emit(geo, mat, frame(p, x, y));
}
function star(p, x, y, r, mat, rays = 4) {
  for (let i = 0; i < rays; i++) {
    const theta = tau * i / rays;
    const r1 = r * (rays === 8 && i % 2 ? .64 : 1);
    const dir = polar(x, y, theta);
    leaf(add(p, dir, r1 * .42), polar(x, y, theta - PI / 2), dir, r1 * .22, r1 * .59, r * .14, mat);
  }
}
function sector(center, x, y, r, width, depth, a, b, paint, pieces = 12) {
  // Solid annular segment with crisp edges, even when viewed from behind.
  const geo = new T.LatheGeometry([
    [r - width / 2,-depth / 2], [r + width / 2,-depth / 2], [r + width / 2,depth / 2],
    [r - width / 2,depth / 2], [r - width / 2,-depth / 2],
  ].map(([u, h]) => new T.Vector2(u,h)), pieces, a, b-a);
  emit(geo, paint, frame(center, y, cross(x, y), x));
  if (b-a < tau - 1e-5) {
    for (const t of [a, b]) {
      const u = polar(x, y, t);
      block(add(center, u, r), u, polar(x, y, t + PI/2), width + .005, .012, depth + .006, brass);
    }
  }
}

// Turned, stepped foot. The shoulder and the frieze are separate fired pieces.
lathe([[0,0],[.63,0],[.675,.022],[.681,.048],[.67,.066],[.647,.074]], dark);
lathe([[.646,.068],[.673,.08],[.673,.098],[.655,.109],[.624,.11]], brass);
lathe([[.628,.103],[.628,.135],[.61,.155],[.61,.295],[.63,.315],[.63,.34]], navy);
lathe([[.627,.31],[.659,.318],[.664,.332],[.657,.352],[.616,.367]], brass);
lathe([[.618,.361],[.602,.383],[.522,.438],[.472,.46],[.393,.471],[.33,.502],[0,.502]], teal);
for (const [r, h, w] of [[.676,.042,.008],[.63,.129,.008],[.614,.158,.007],[.614,.294,.007],
  [.664,.334,.009],[.611,.373,.012],[.491,.457,.008],[.377,.48,.009]]) {
  hoop(v(0,h),X,Z,r,w,gold,64,5);
}
for (let i = 0; i < 16; i++) {
  const a = i * tau/16, z = radial(a), x = tangent(a);
  const q = point(.611,.226,a);
  leaf(q,x,Y,.078,.063,.014,brass);
  leaf(add(q,z,.011),x,Y,.057,.044,.018,i % 4 ? jade : opal);
  for (const s of [-1, 1]) {
    const t = a + s*.142, b =  point(.612,.226,t);
    leaf(b,tangent(t),Y,.029,.01,.011,gold);
  }
  globe(point(.618,.226,a + PI/16),.013,gold,6,4);
  const slope = add(z,Y,-.63).normalize();
  leaf(point(.552,.417,a),x,slope,.041,.072,.009,brass);
  leaf(point(.553,.424,a),x,slope,.022,.055,.008,jade);
}
for (let i=0;i<96;i++) {
  const a = tau*i/96, major=i%4===0;
  block(point(.631,.118,a),tangent(a),Y,major ? .012 : .007,major ? .021 : .011,.006,gold);
}
// The front and rear dial badges each carry a miniature North Star.
for (const a of [0,PI]) {
  const z = radial(a), x=tangent(a), p=point(.612,.226,a);
  pin(p,add(p,z,.037),.095,brass,24,.087);
  pin(add(p,z,.037),add(p,z,.041),.077,navy,24);
  hoop(add(p,z,.042),x,Y,.08,.006,gold,28,5);
  star(add(p,z,.046),x,Y,.071,gold,8);
  globe(add(p,z,.057),.016,opal,8,6);
}

// The winding key is set into the side of the frieze.
const axle = v(.974, 0, .227).normalize();
const key = d => add(v(0,.216), axle, d);
pin(key(.598),key(.682),.065,dark,18);
pin(key(.665),key(.69),.057,gold,18);
pin(key(.67),key(.807),.026,brass,10);
for (const s of [-1,1]) hoop(add(key(.849),Y,s*.046),axle,Y,.051,.012,brass,20,6);
pin(key(.788),key(.859),.032,brass,10,.011);

// Clockwork and the fluted jade socket beneath the central axle.
lathe([[0,.493],[.316,.493],[.318,.53],[.289,.552],[0,.553]],dark,48);
lathe([[.303,.508],[.335,.512],[.335,.535],[.304,.539]],brass,48);
for (let i = 0; i < 32; i++) {
  const a = i*tau/32;
  block(point(.338,.523,a),tangent(a),Y,.031,.025,.037,brass);
}
lathe([[.264,.539],[.26,.573],[.195,.606],[.178,.648],[.14,.674],[0,.674]],teal,40);
lathe([[.184,.626],[.19,.643],[.19,.666],[.135,.694],[.096,.696],[0,.696]],brass,40);
for (let i=0;i<12;i++) globe(point(.247,.579,i*tau/12),.018,gold,7,4);
pin(v(0,.682),v(0,1.48),.038,brass,16,.029);
lathe([[.09,.69],[.078,.743],[.052,.776],[.043,.897],[.055,.946],[.035,.972]],navy,24);
for (const h of [.751,.927,.968,1.205]) {
  const r = h < .79 ? .082 : .055;
  pin(v(0,h-.013),v(0,h+.013),r,gold,16,r*.97);
}

// Opposed acanthus brackets carry the weight of the open meridian.
for (const s of [-1,1]) {
  const P = (x,y,z=0) => v(x*s,y,z);
  scroll([P(.095,.634),P(.237,.696),P(.453,.668),P(.638,.756),P(.714,.864),P(.735,.973)],.028,brass,20,8);
  scroll([P(.253,.497),P(.351,.551),P(.404,.691),P(.351,.803),P(.255,.792),P(.247,.729),P(.292,.738)],.014,gold,22);
  for (const side of [-1,1]) {
    const q = P(.51,.716,.024*side);
    const y = v(s*.82,.572,0).normalize(), x = v(.572,-s*.82,0).normalize();
    leaf(q,x,y,.055,.146,.017,brass);
    leaf(add(q,Z,.013*side),x,y,.036,.116,.012,jade);
  }
  globe(P(.709,.923),.053,teal,10,6);
}

// Celestial meridian. The two rails are joined by a pierced laurel garland.
const hub = v(0,1.603,0);
const up = v(0,.994,-.11).normalize(), front = cross(X,up);
const meridian = a => polar(X,up,a);
const arch = (r,a,f=0) => add(add(hub,meridian(a),r),front,f);
hoop(hub,X,up,.955,.021,brass,128,8);
hoop(hub,X,up,1.05,.019,brass,144,8);
for (const r of [.956,1.05]) hoop(add(hub,front,.014),X,up,r,.0065,gold,128,5);
for (let i=0;i<4;i++) {
  const a = i*PI/2;
  const w = (i%2 ? 15 : 11)*deg;
  sector(hub,X,up,1.002,.089,.039,a-w,a+w,navy);
  for (let k=-4;k<=4;k++) {
    const b=a+k*w/5;
    block(arch(1.002,b,.023),meridian(b),meridian(b+PI/2),k%2 ? .026 : .047,.009,.007,gold);
  }
  const b = a + w, end = a+PI/2-(i%2 ? 11 : 15)*deg;
  const step = (end-b)/5;
  for (let k=0;k<5;k++) {
    const u = b+step*(k+.5);
    for (const s of [-1,1]) {
      const arc = [-1,-.5,0,.5,1].map(t=>arch(1.003+s*.033*(1-t*t),u+t*step*.5));
      scroll(arc,.0095,gold,6,5);
    }
    leaf(arch(1.003,u),meridian(u),meridian(u+PI/2),.019,.057,.015,jade);
    globe(arch(1.003,u-step*.5),.021,brass,6,4);
  }
}
for (const s of [-1,1]) {
  const c=arch(1.002,s>0?0:PI);
  pin(add(c,X,-.102),add(c,X,.102),.041,brass,12);
  pin(add(c,front,-.046),add(c,front,.046),.076,brass,16);
  pin(add(c,front,.045),add(c,front,.057),.059,teal,16);
  star(add(c,front,.062),X,up,.053,gold);
  globe(add(c,front,.074),.021,opal,8,5);
}
const crown = arch(1.151,PI/2);
pin(arch(1.023,PI/2),crown,.025,brass);
hoop(crown,X,up,.104,.012,brass,32,6);
star(crown,X,up,.155,gold,8);
globe(crown,.037,opal,12,7);

// A pendulum hung by the real intersection of two circular arcs.
const crescent = arch(.763,PI/2,.009);
{
  const R=.106, r=.093, d=.053, tilt=.4;
  const a=Math.acos((R*R+d*d-r*r)/(2*R*d));
  const b=Math.acos((R*cos(a)-d)/r);
  const shape=new T.Shape();
  shape.absarc(0,0,R,a,tau-a,false);
  shape.absarc(d,0,r,tau-b,b,true);
  const geom=new T.ExtrudeGeometry(shape,{
    depth:.019,steps:1,curveSegments:16,bevelThickness:.004,bevelSize:.003,bevelSegments:2,
  });
  geom.translate(0,0,-.0095);
  geom.rotateZ(tilt);
  emit(geom,gold,frame(crescent,X,up));
  const hanging=add(crescent,X,-.037);
  pin(add(hanging,up,.081),add(hanging,up,.198),.006,brass,8);
  hoop(add(hanging,up,.123),X,up,.022,.005,gold,16,5);
  pin(add(crescent,up,.175),add(crescent,up,.202),.021,brass,10);
  const spark=add(add(crescent,X,.046),up,.008);
  star(spark,X,up,.06,gold);
  globe(add(spark,front,.01),.016,opal,8,5);
  pin(add(spark,up,.046),add(spark,up,.184),.0032,brass,6);
  for (const side of [-1,1]) {
    const x=side*.168, length=side===1?.112:.061;
    const jewel=add(arch(.943-length,PI/2),X,x);
    pin(jewel,add(jewel,up,length),.004,brass,6);
    globe(add(jewel,up,.031),.011,gold,6,4);
    leaf(jewel,X,up,.018,.03,.012,opal);
  }
}

// The gilded sun has a double corona and flame-shaped, alternating rays.
const lantern = sunlight((p,n) => mix(0xf6690e,0xfff78c,
  .21 + .66*n.y + .29*n.z + .065*cos(n.y*17+sin(n.x*5))));
globe(hub,.255,lantern,36,24);
hoop(hub,X,up,.277,.011,flame(0xffde4b),64);
hoop(hub,X,up,.296,.0065,gold,64,5);
for (let i=0;i<20;i++) {
  const a=i*tau/20, radial=meridian(a+.083), along=meridian(a+PI/2+.083);
  const length=i%2 ? .066 : .109;
  leaf(arch(.289+length*.5,a),along,radial,.028,length*.56,.016,flame(0xffcc36));
  if (!(i%2)) globe(arch(.411,a+.017),.014,gold,7,4);
}

// All bodies lie on physical wire tracks. Their poles turn independently.
function orbit(radius, roll, tilt, wire, mat=gold) {
  const a=roll*deg, b=tilt*deg;
  const x=polar(X,Y,a), y=polar(v(-sin(a),cos(a)),Z,b-PI/2);
  hoop(hub,x,y,radius,wire,mat,112,6);
  return angle=>add(hub,polar(x,y,angle*deg),radius);
}
const outer=orbit(1.237,24,10,.013);
const crossing=orbit(1.154,-23,16,.0115);
const inner=orbit(.777,-55,18,.009);
const equator=orbit(.585,4,9,.0085,brass);
function bearings(track, angle, radius) {
  const center=track(angle), u=track(angle+1).sub(track(angle-1)).normalize();
  for (const s of [-1,1]) {
    const tip=add(center,u,s*radius);
    pin(add(tip,u,-.007*s),add(tip,u,.014*s),.027,brass,12,.022);
    pin(add(tip,u,.014*s),add(tip,u,.019*s),.023,gold,12,.017);
  }
}
function striped(p, r, axis, stripes, width=24, height=20) {
  const mat=stone((pos,n)=>{
    const t=(n.dot(axis)+1)*.5+.011*sin(11*n.x+3*n.y+5*n.z);
    const k=min(stripes.length-1,Math.floor(t*stripes.length));
    return rgb(stripes[k]);
  });
  globe(p,r,mat,width,height,axis);
}
const saturn=outer(-4);
const satX=polar(X,Y,-.42), satY=polar(polar(X,Y,PI/2-.42),Z,-1.33);
striped(saturn,.152,cross(satX,satY),[
  0x99563f,0xe99556,0xffd589,0xffedc5,0xdc8348,0xfaba73,0xffdfae,0xf7c985,0xffedb8,
]);
sector(saturn,satX,satY,.216,.066,.009,0,tau,brass,52);
sector(saturn,satX,satY,.232,.024,.011,0,tau,pearl,52);
hoop(saturn,satX,satY,.262,.008,gold,50,5);
hoop(saturn,satX,satY,.18,.006,gold,48,5);
bearings(outer,-4,.152);
const jupiter=crossing(177);
striped(jupiter,.145,v(-.19,.96,.21).normalize(),[
  0xaa4827,0xe87f48,0xfac888,0xde6e39,0xffd391,0xe38247,0xae3e31,0xffebc1,0xffbd83,0xf38d56,0xffdb8a,
],30,30);
const spot = new T.SphereGeometry(1,16,8).scale(.041,.018,.009);
spot.rotateZ(.19);
spot.rotateX(.29);
spot.rotateY(.38);
emit(spot,stone(0xa23c22),frame(add(jupiter,v(.052,-.041,.125))));
const io=add(jupiter,v(-.155,.146,.021));
pin(jupiter,io,.0045,brass,6);
globe(io,.025,pearl,10,6);
bearings(crossing,177,.145);
const ice=outer(188);
striped(ice,.107,v(.61,.78,.13).normalize(),[0x174481,0x215fa4,0x3a8acc,0x3fa6c8,0x68d6ce,0xa4f6de],20,14);
hoop(ice,Y,v(.44,0,.898).normalize(),.145,.006,gold,32,5);
bearings(outer,188,.107);
const earth=inner(182);
globe(earth,.114,stone((p,n)=>{
  const m=sin(9*n.x+3*n.y)*.41 + cos(7*n.y-4*n.z)*.42 + sin(12*n.z+4*n.y)*.32;
  if (abs(n.y)>.89) return rgb(0xfcf6cb);
  return m>.12 ? mix(0x49ba89,0xc3d765,m) : mix(0x165795,0x38c1cd,n.y*.6+.46);
}),28,18);
const moon=add(earth,v(.158,.092,.027));
pin(earth,moon,.005,brass,6);
globe(moon,.033,pearl,12,8);
bearings(inner,182,.114);
globe(crossing(-29),.088,stone((p,n)=>mix(0xb93c28,0xff9b45,.45+.3*sin(n.x*8+n.y*5)+.18*n.y)),18,12);
bearings(crossing,-29,.088);
globe(equator(-8),.067,glass(0xffb458),14,10);
globe(equator(204),.046,stone(0xb49685),12,8);
globe(inner(1),.07,vitreous(0x54d7d1),16,10);

// Compact GLB 2.0 with one static mesh, no runtime dependencies or external URIs.
const doc={
  asset:{version:'2.0',generator:'Solstice garden workshop'},
  scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0,name:'Solstice', rotation:[0,sin(.14),0,cos(.14)]}],
  meshes:[{primitives:[]}], materials:[], accessors:[], bufferViews:[], buffers:[],
};
const binary=[];
let bytes=0,triangles=0;
function field(array, type, componentType, size, options={}) {
  const data=Buffer.from(array.buffer);
  const target=type==='SCALAR'?34963:34962;
  const bufferView=doc.bufferViews.push({buffer:0,byteLength:data.length,byteOffset:bytes,target})-1;
  const pad=Buffer.alloc((-data.length)&3);
  binary.push(data,pad);
  bytes+=data.length+pad.length;
  return doc.accessors.push({bufferView,componentType,type,count:array.length/size,...options})-1;
}
for (const {material,positions,normals,colors,indices} of groups) {
  const array=new Float32Array(positions);
  const box=new T.Box3().setFromArray(array);
  if (positions.length/3>65535 || !positions.every(Number.isFinite)) throw Error('Invalid geometry');
  const attributes={
    POSITION:field(array,'VEC3',5126,3,{min:box.min.toArray(),max:box.max.toArray()}),
    NORMAL:field(new Float32Array(normals),'VEC3',5126,3),
    COLOR_0:field(new Uint16Array(colors),'VEC4',5123,4,{normalized:true}),
  };
  doc.meshes[0].primitives.push({attributes,material:doc.materials.push(material)-1,
    indices:field(new Uint16Array(indices),'SCALAR',5123,1)});
  triangles+=indices.length/3;
}
doc.buffers.push({byteLength:bytes});
const json=Buffer.from(JSON.stringify(doc));
const metadata=Buffer.concat([json, Buffer.alloc((-json.length)&3,32)]);
const size=28+metadata.length+bytes;
if (triangles > 60000 || size > 3*1024*1024) throw Error('Exceeded budget: '+triangles+' triangles, '+size+' bytes');
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const glb=Buffer.concat([
  Buffer.from('glTF'),word(2),word(size),word(metadata.length),Buffer.from('JSON'),metadata,
  word(bytes),Buffer.from('BIN\0'),...binary,
]);
fs.writeFileSync(path.join(__dirname,'orrery.glb'),glb);
console.log(triangles+' triangles, '+glb.length+' bytes, '+groups.length+' materials');
