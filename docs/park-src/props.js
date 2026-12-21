import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local metres. Each rigid assembly shares one vertex-coloured draw call.
export function createProps(T) {
  const birch=0xe7ad69, oak=0xbf7844, dark=0x7b4b34, honey=0xf5b350, pine=0x327151,
        fir=0x225645, iron=0x204b44, sage=0x79af73, paper=0xffefc9, coral=0xe75442,
        red=0xb93935, pink=0xfa9274, sun=0xffc449, blue=0x438d9c, ink=0x365777,
        silver=0xd4ddd3, rope=0xe8c38a;
  const group=name=>{const g=new T.Group();g.name=name;return g};
  const bench=group('Garden bench'),lights=group('Festival lights'),kite=group('Paper kite'),
        picnic=group('Picnic blanket'),books=group('Little library'),swing=group('Swing set');
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.81,side:T.DoubleSide});
  const porcelain=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffbf62,
    emissiveIntensity:.32,roughness:.47});
  let pieces=[];
  function add(g,c,x=0,y=0,z=0,rotation) {
    if(rotation) {
      if(rotation.isQuaternion)g.applyQuaternion(rotation);
      else g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    }
    g.translate(x,y,z);
    if(g.index) {const old=g;g=old.toNonIndexed();old.dispose()}
    g.deleteAttribute('uv');
    const a=new Float32Array(g.attributes.position.count*3),color=new T.Color(c);
    for(let i=0;i<a.length;i+=3)color.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    if(!g.attributes.normal)g.computeVertexNormals();
    pieces.push(g);
  }
  function finish(parent,material=matte) {
    const mesh=new T.Mesh(mergeGeometries(pieces),material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    for(const g of pieces)g.dispose();
    pieces=[];
  }
  function box(c,x,y,z,w,h,d,r=0,rot) {
    const n=r?3:1,g=new T.BoxGeometry(w,h,d,n,n,n);
    if(r) {
      const p=g.attributes.position;
      const bevel=Math.min(r,.45*Math.min(w,h,d));
      // The two inner rows of each face sit just inside a chamfered rim.
      for(let i=0;i<p.count;i++) {
        const a=[p.getX(i),p.getY(i),p.getZ(i)],half=[w/2,h/2,d/2];
        const outer=a.map((v,j)=>Math.abs(v)>half[j]*.8);
        const offset=bevel/Math.sqrt(outer.filter(Boolean).length);
        p.setXYZ(i,...a.map((v,j)=>Math.sign(v)*(half[j]-bevel+(outer[j]?offset:0))));
      }
      g.computeVertexNormals();
    }
    add(g,c,x,y,z,rot);
  }
  function rod(c,a,b,r,rb=r,n=8) {
    const v=V(...b).sub(V(...a)),m=V(...a).add(V(...b)).multiplyScalar(.5);
    const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),v.clone().normalize());
    add(new T.CylinderGeometry(rb,r,v.length(),n),c,m.x,m.y,m.z,q);
  }
  const ball=(c,x,y,z,r,sy=1,sx=1,sz=1)=>add(new T.IcosahedronGeometry(r,1).scale(sx,sy,sz),c,x,y,z);
  function string(c,coords,r) {
    const curve=new T.CatmullRomCurve3(coords.map(p=>V(...p)));
    add(new T.TubeGeometry(curve,Math.max(10,coords.length*3),r,6,false),c);
  }
  function tri(c,a,b,d) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...d],3));
    add(g,c);
  }

  // Garden bench. Front and rear feet are splayed, with curved cast armrests.
  for(const s of [-1,1]) {
    const x=s*.705;
    for(const k of [-1,1]) {
      rod(iron,[x,.04,k*.282],[x,.423,k*.179],.043,.035);
      box(fir,x,.031,k*.282,.15,.062,.12,.016);
    }
    box(fir,x,.408,0,.085,.086,.596,.012);
    rod(iron,[x,.36,-.199],[x,1.005,-.338],.038);
    string(fir,[[x,.43,.222],[x,.645,.257],[x,.687,.111],[x,.671,-.262]],.031);
    box(birch,x,.705,.017,.09,.045,.41,.014,[.045,0,0]);
    rod(fir,[x,.277,-.215],[x,.277,.215],.023);
    for(const y of [.626,.785,.944])ball(iron,x,y,-.19-(y-.62)*.207,.016);
  }
  rod(iron,[-.71,.302,0],[.71,.302,0],.023);
  for(let i=0;i<5;i++)box(i%2?honey:birch,0,.47,.238-i*.118,1.85,.059,.106,.012);
  for(let i=0;i<3;i++)box([birch,honey,birch][i],0,.626+.159*i,-.219-.033*i,
    1.85,.141,.057,.011,[-.205,0,0]);
  finish(bench);

  // A second catenary carries the little canvas flags below the globe lamps.
  const sag=x=>2.45-.38*(1-(x/2.6)**2);
  for(const x of [-2.6,2.6]) {
    rod(oak,[x,0,0],[x,2.52,0],.086,.061,9);
    rod(dark,[x,0,0],[x,.19,0],.094);
    rod(birch,[x,.194,0],[x,.22,0],.094);
    for(const y of [2.245,2.42,2.45])rod(rope,[x,y,0],[x,y+.027,0],.077);
    ball(birch,x,2.52,0,.067,.48);
  }
  for(const drop of [0,.21])
    string(dark,Array.from({length:11},(_,i)=>{const x=(i-5)*.52;return [x,sag(x)-drop,0]}),drop?.009:.014);
  const bulbs=[];
  for(let i=-5;i<=5;i++) {
    const x=i*.47,y=sag(x),drop=i%2?.083:.049;
    rod(iron,[x,y,0],[x,y-drop,0],.015);
    rod(fir,[x,y-drop,0],[x,y-drop-.044,0],.032,.038);
    bulbs.push([i%2?0xffeac0:0xffaf4e,x,y-drop-.086,0,.064,1.09]);
  }
  for(let i=0;i<12;i++) {
    const x=(i-5.5)*.417,y=sag(x)-.21;
    tri([coral,sun,paper,blue][i%4],[x-.132,sag(x-.132)-.21,0],
        [x+.031,y-.255,.054],[x+.132,sag(x+.132)-.21,0]);
  }
  finish(lights);
  for(const args of bulbs)ball(...args);
  finish(lights,porcelain);

  // The kite and its bridle rotate around the peg, leaving the anchor fixed.
  box(oak,0,.086,0,.06,.172,.065,.01);
  const sail=group('Kite and line');
  kite.add(sail);sail.position.y=.135;
  const centre=[1.08,3.67,.072],l=[.626,3.63,0],r=[1.534,3.71,0],
        up=[1.038,4.09,0],down=[1.153,2.995,0];
  finish(kite);
  string(paper,[[0,0,0],[.22,.93,-.04],[.59,2.06,.053],[.957,3.38,.22]],.006);
  for(const point of [up,l,r,down])rod(birch,point,centre,.012);
  for(const point of [up,down])rod(paper,[.957,3.38,.22],point,.005,undefined,5);
  tri(coral,up,l,centre);tri(sun,up,centre,r);
  tri(sun,l,down,centre);tri(coral,centre,down,r);
  for(const [a,b] of [[up,l],[l,down],[down,r],[r,up]])rod(red,a,b,.011);
  ball(paper,...centre,.033);
  finish(sail);
  const ribbon=group('Ribbon');
  sail.add(ribbon);ribbon.position.set(...down);
  string(coral,[[0,0,0],[.124,-.235,0],[.452,-.461,.052],[.361,-.804,0],[.613,-1.05,.054]],.012);
  for(const [x,y,z,c] of [[.124,-.235,0,sun],[.452,-.461,.052,coral],[.361,-.804,0,sun],[.613,-1.05,.054,coral]]) {
    for(const s of [-1,1])tri(c,[x,y,z],[x+s*.095,y+.055,z+.012],[x+s*.092,y-.043,z-.014]);
    ball(red,x,y,z,.025);
  }
  finish(ribbon);
  // Woven picnic rug. The colours are in the mesh, so no texture loads.
  box(red,0,.017,0,2.05,.029,1.38,.01);
  for(let x=0;x<14;x++)for(let z=0;z<9;z++) {
    const x0=(x-7)*.142,x1=x0+.142,z0=(z-4.5)*.145,z1=z0+.145;
    const c=[paper,0xf8aaa0,0xda514c][(x%2)+(z%2)];
    tri(c,[x0,.033,z0],[x1,.033,z1],[x1,.033,z0]);
    tri(c,[x0,.033,z0],[x0,.033,z1],[x1,.033,z1]);
  }
  for(const s of [-1,1])for(let j=0;j<24;j++)
    box(j%2?paper:coral,1.044*s,.021,(j-11.5)*.055,.07,.012,.024);
  box(oak,-.47,.178,-.23,.65,.29,.431,.044);
  for(let j=0;j<5;j++)box(j%2?birch:0xd09354,-.47,.09+j*.058,-.23,.67,.036,.45,.014);
  for(let j=0;j<7;j++)box(0xe6ae70,-.75+j*.094,.198,-.001,.029,.265,.014,.006);
  box(birch,-.47,.338,-.23,.701,.05,.47,.018);
  box(dark,-.47,.363,-.23,.62,.012,.387,.005);
  string(oak,[[-.807,.269,-.23],[-.78,.546,-.23],[-.623,.683,-.23],[-.47,.706,-.23],
    [-.317,.683,-.23],[-.16,.546,-.23],[-.133,.269,-.23]],.026);
  for(const [x,y,z,c] of [[-.65,.393,-.137,coral],[-.46,.4,-.115,sun],[-.3,.386,-.147,sage],
    [-.55,.437,-.291,sage],[-.36,.43,-.304,coral],[.04,.115,.13,red]]) {
    ball(c,x,y,z,.085,1.04);
    rod(dark,[x,y+.061,z],[x+.018,y+.122,z],.009);
    ball(pine,x+.054,y+.108,z,.037,.37,1.22,.55);
  }
  for(const [x,z,h,c] of [[.508,-.373,.449,blue],[.753,-.242,.345,sage]]) {
    rod(c,[x,.036,z],[x,h-.062,z],.092,.092,14);
    rod(silver,[x,h-.062,z],[x,h-.025,z],.092,.062,14);
    rod(iron,[x,h-.025,z],[x,h+.042,z],.064,.064,12);
    rod(paper,[x,.078,z],[x,.099,z],.093,.093,14);
  }
  rod(paper,[.477,.037,.198],[.477,.072,.198],.206,.228,18);
  rod(0xffdd92,[.477,.073,.198],[.477,.077,.198],.181,.181,18);
  for(let j=-1;j<=1;j++)ball(j===0?oak:birch,.477,.105,.198+j*.103,.096,.532,1.38,.65);
  rod(blue,[-.451,.034,.314],[-.451,.187,.314],.077,.092,12);
  rod(dark,[-.451,.187,.314],[-.451,.19,.314],.08,.08,12);
  string(blue,[[-.38,.162,.314],[-.311,.162,.314],[-.31,.103,.314],[-.382,.083,.314]],.015);
  finish(picnic);

  // Open book exchange. Recessed shelves, varied spines and little brass bands.
  box(oak,0,.453,0,.146,.906,.155,.013);
  box(dark,0,.066,0,.231,.132,.235,.016);
  for(const s of [-1,1])rod(birch,[0,.647,0],[s*.312,.879,0],.035);
  box(dark,0,1.285,-.177,.88,.779,.052,.013);
  for(const x of [-.43,.43])box(oak,x,1.29,0,.071,.79,.392,.011);
  for(const y of [.916,1.264,1.609])box(birch,0,y,.004,.925,.057,.431,.01);
  for(const y of [.947,1.295]) {
    let x=-.363;
    for(let i=0;i<9;i++) {
      const w=[.083,.063,.091,.074][i%4],h=.172+.021*((i*3+Math.round(y*10))%6);
      const c=[blue,red,honey,pine,paper,coral,ink,sage,oak][(i+(y>1?3:0))%9];
      box(c,x+w/2,y+h/2,.029,w,h,.26,.006);
      box(paper,x+w/2,y+h-.009,.032,w*.8,.01,.205);
      box(c===paper?oak:paper,x+w/2,y+h-.055,.161,w*.86,.009,.005);
      if(i%3===0)box(sun,x+w/2,y+.044,.161,w*.86,.011,.005);
      x+=w+.005;
    }
  }
  tri(birch,[-.47,1.61,.151],[.47,1.61,.151],[0,1.909,.151]);
  rod(fir,[0,1.721,.148],[0,1.721,.177],.057,.057,12);
  for(const s of [-1,1]) {
    box(pine,.265*s,1.757,0,.663,.08,.587,.013,[0,0,-s*.536]);
    box(fir,.536*s,1.579,0,.05,.055,.592,.01);
  }
  rod(sage,[0,1.926,-.3],[0,1.926,.3],.039);
  finish(books);

  for(const s of [-1,1]) {
    const x=1.043*s;
    for(const k of [-1,1]) {
      rod(oak,[x,0,.738*k],[x,2.36,-.053*k],.077,.07,9);
      rod(fir,[x,.013,.733*k],[x,.201,.671*k],.082,.08,9);
    }
    box(birch,x,.8,0,.097,.112,.995,.012);
    rod(iron,[x-.099,.81,0],[x+.099,.81,0],.035);
    rod(oak,[x,1.796,0],[x*.656,2.193,0],.05);
  }
  rod(birch,[-1.277,2.218,0],[1.277,2.218,0],.094,.094,10);
  for(const x of [-1.25,-.348,.348,1.25])rod(fir,[x-.033,2.218,0],[x+.033,2.218,0],.099,.099,10);
  finish(swing);
  const seat=group('Hanging seat');
  swing.add(seat);seat.position.y=2.218;
  for(const x of [-.347,.347]) {
    rod(rope,[x,-.056,0],[x,-1.422,0],.018);
    for(const s of [-1,1])rod(rope,[x,-1.416,0],[x,-1.742,.134*s],.014);
    rod(dark,[x,-1.433,0],[x,-1.372,0],.027);
  }
  box(honey,0,-1.751,0,.833,.077,.341,.019);
  for(const x of [-.347,.347])for(const z of [-.134,.134])ball(oak,x,-1.803,z,.034,.76);
  finish(seat);
  function tick(seconds) {
    const t=seconds;
    sail.rotation.z=.037*Math.sin(.85*t)+.013*Math.sin(1.86*t);
    sail.rotation.x=-.082+.042*Math.cos(.65*t);
    sail.rotation.y=.091*Math.sin(1.034*t);
    ribbon.rotation.z=.14*Math.sin(2.3*t);
    ribbon.rotation.x=.18*Math.cos(1.9*t);
    seat.rotation.x=.089*Math.sin(2.36*t);
  }
  tick(0);
  return {bench,lights,kite,picnic,books,swing,tick};
}
