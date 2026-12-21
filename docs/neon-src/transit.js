// The guideway and its cars use the same arc-length parametrisation. Local +X
// points towards the front of each car. Cross sections are pairs of [out, up].
export function createTransit(T, root, glow) {
  const RX = 5.05, RZ = 4.60, Y = .90, N = 256, TAU = Math.PI * 2;
  const line = new T.Group();
  line.name = 'Orbital maglev';
  root.add(line);

  const metal = (color, roughness = .44, metalness = .48) =>
    new T.MeshStandardMaterial({color, metalness, roughness, side: T.DoubleSide, flatShading: true});
  const lit = (color, intensity = 1) => new T.MeshBasicMaterial({
    color: new T.Color(color).multiplyScalar(intensity), side: T.DoubleSide, toneMapped: false
  });
  const graphite = metal(0x273452), steel = metal(0x697da3), edge = metal(0xb4cde3);
  const pearl = metal(0xe6f1fa,.29,.27), black = metal(0x0e1932,.22,.24);
  const blue = lit(0x3a96d9), aqua = lit(0x5dffff,1.28), purple = lit(0xa074ff);
  const lamp = lit(0xfff9ed,1.7), red = lit(0xff3056,1.4), gold = lit(0xffb065);

  // Batch every rigid assembly by material. No per-frame allocations or rebuilds.
  function batch(parent) {
    const data = new Map();
    function quad(m,a,b,c,d) {
      if (!data.has(m)) data.set(m,[]);
      data.get(m).push(...a,...b,...c,...a,...c,...d);
    }
    function join(a,b,mats,close=true) {
      for(let i=0; i<a.length-(close ? 0 : 1); i++) {
        const j=(i+1)%a.length;
        quad(Array.isArray(mats) ? mats[i] : mats,a[i],a[j],b[j],b[i]);
      }
    }
    function end(m,ring,centre) {
      if(!data.has(m)) data.set(m,[]);
      for(let i=0;i<ring.length;i++) data.get(m).push(...centre,...ring[i],...ring[(i+1)%ring.length]);
    }
    function box(m,x,y,z,dx,dy,dz,frame=(a,b,c)=>[a,b,c]) {
      const slice=h=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
        frame(x+u*dx/2,y+h*dy/2,z+v*dz/2));
      const bottom=slice(-1),top=slice(1);
      join(bottom,top,m);
      quad(m,...bottom);quad(m,...top);
    }
    function finish() {
      for(const [material, vertices] of data) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        if(!material.isMeshBasicMaterial) geometry.computeVertexNormals();
        parent.add(new T.Mesh(geometry,material));
      }
    }
    return {quad,join,end,box,finish};
  }

  const guide = batch(line), distances = new Float64Array(N+1);
  function frame(t) {
    const s=Math.sin(t),c=Math.cos(t),v=Math.hypot(RX*c,RZ*s);
    const tx=RX*c/v,tz=-RZ*s/v;
    return (along,up,out)=>[RX*s+tx*along-tz*out,up,RZ*c+tz*along+tx*out];
  }
  const frames=Array.from({length:N+1},(_,i)=>frame(i*TAU/N));
  for(let i=1;i<=N;i++) {
    const a=frames[i-1](0,0,0), b=frames[i](0,0,0);
    distances[i]=distances[i-1]+Math.hypot(b[0]-a[0],b[2]-a[2]);
  }
  const length=distances[N];
  function loop(shape,mats) {
    let prev;
    for(const f of frames) {
      const next=shape.map(([z,y])=>f(0,Y+y,z));
      if(prev) guide.join(prev,next,mats);
      prev=next;
    }
  }
  loop([[-.090,-.116],[.090,-.116],[.173,-.054],[.173,-.034],[.173,-.019],
        [.173,0],[-.173,0],[-.173,-.019],[-.173,-.034],[-.173,-.054]],
       [graphite,graphite,steel,aqua,steel,graphite,steel,blue,steel,graphite]);
  for(const side of [-1,1]) {
    const z=side*.111;
    loop([[z-.018,0],[z-.018,.024],[z+.018,.024],[z+.018,0]], [steel,edge,steel,graphite]);
  }
  loop([[-.032,.001],[-.026,.018],[.026,.018],[.032,.001]], [black,blue,black,graphite]);

  // Flared Y brackets, inset lights, service collars and insulated guide joints.
  for(let i=0;i<N;i+=2) {
    const f=frames[i];
    guide.box(steel,0,Y+.002,0,.028,.007,.308,f);
    if(i%8===0) {
      guide.box(graphite,0,Y-.048,0,.043,.083,.366,f);
      guide.box(i%16===0?gold:purple,0,Y-.042,.185,.032,.032,.007,f);
    }
    if(i%16!==0) continue;
    const ring=(y,a,b)=>[[-a,-b],[a,-b],[a,b],[-a,b]].map(([x,z])=>f(x,y,z));
    guide.box(graphite,0,.043,0,.225,.086,.214,f);
    guide.box(steel,0,.102,0,.166,.062,.159,f);
    guide.join(ring(.13,.062,.055),ring(.58,.045,.047),graphite);
    guide.join(ring(.58,.045,.047),ring(.755,.116,.134),steel);
    guide.box(graphite,0,.762,0,.27,.075,.335,f);
    guide.box(purple,0,.714,.117,.161,.015,.012,f);
    guide.box(blue,0,.382,.056,.019,.35,.006,f);
  }
  guide.finish();

  const cars=[];
  for(let i=0;i<3;i++) {
    const car = new T.Group(), mesh=batch(car);
    car.name = ['Cab','Coach','Tail'][i];
    line.add(car);
    cars.push(car);
    // The rear cab has the same sculpted end in reverse. Both ends slope
    // down to a recessed light bar below a continuous wraparound windscreen.
    const sign=i===2?-1:1;
    function section(x,w,roof) {
      const belt=.167;
      const shoulder=belt+.71*(roof-belt);
      return [[-.73*w,.052],[.73*w,.052],[.95*w,.084],[w,.138],
        [w,.152],[w,belt],[.97*w,shoulder],[.79*w,roof-.014],
        [.56*w,roof],[-.56*w,roof],[-.79*w,roof-.014],[-.97*w,shoulder],
        [-w,belt],[-w,.152],[-w,.138],[-.95*w,.084]].map(([z,y])=>[sign*x,y,z]);
    }
    const profile=[[-.385,.158,.335],[-.35,.185,.367],[-.31,.189,.378],
      ...(i===1?[[.31,.189,.378],[.35,.185,.367],[.385,.158,.335]]
               :[[.133,.189,.378],[.213,.181,.36],[.317,.157,.291],[.359,.132,.235],[.389,.107,.19]])];
    const rings=profile.map(r=>section(...r));
    for(let j=1;j<rings.length;j++) {
      const glass=i!==1&&j>=5;
      mesh.join(rings[j-1],rings[j],[black,graphite,pearl,blue,pearl,black,
        glass?black:pearl,glass?black:pearl,glass?black:pearl,glass?black:pearl,
        glass?black:pearl,black,pearl,blue,pearl,graphite]);
    }
    mesh.end(graphite,rings[0],[-sign*.385,.15,0]);
    mesh.end(i===1?graphite:pearl,rings.at(-1),[sign*profile.at(-1)[0],.127,0]);
    mesh.box(black,0,.055,0,.625,.058,.216);
    mesh.box(steel,-sign*.067,.384,0,.314,.021,.164);
    for(let j=0;j<5;j++) mesh.box(graphite,sign*(-.18+j*.039),.396,0,.019,.006,.117);
    if(i!==2) mesh.box(black,-.403,.14,0,.085,.126,.163);
    for(const side of [-1,1]) {
      const limit=i===1?.309:.131;
      const pane=(x,y)=>[sign*x,y,side*(.191-.005*(y-.167)/.15)];
      // A dark continuous glass band with a luminous horizon and mullions.
      mesh.quad(blue,pane(-.307,.19),pane(limit,.19),pane(limit,.271),pane(-.307,.271));
      mesh.quad(aqua,pane(-.307,.266),pane(limit,.266),pane(limit,.286),pane(-.307,.286));
      for(let x=-.26;x<limit;x+=.102) mesh.box(black,sign*x,.234,side*.19,.011,.113,.01);
      for(const x of [-.274,i===1?.272:.103]) {
        mesh.box(pearl,sign*x,.193,side*.190,.026,.197,.008);
        mesh.box(aqua,sign*x,.119,side*.194,.009,.05,.002);
      }
      if(i!==1) {
        const color=i===0?lamp:red;
        mesh.box(color,sign*.391,.134,side*.063,.012,.028,.061);
        mesh.box(color,sign*.368,.136,side*.124,.043,.02,.011);
        glow(car,sign*.401,.136,side*.069,i===0?'#aeffff':'#ff243d',i===0?.205:.15,.64);
      }
    }
    if(i===2) {
      for(const side of [-1,1]) {
        mesh.quad(red,[-.39,.127,.068*side],[-.39,.139,.068*side],
                      [-.56,.138,.074*side],[-.56,.135,.074*side]);
      }
    }
    mesh.finish();
  }
  const start=distances[29];
  function update(seconds) {
    const head=start+seconds*1.51;
    for(let i=0;i<cars.length;i++) {
      const d=((head-i*.826)%length+length)%length;
      let k=Math.min(N-1,Math.floor(N*d/length));
      while(distances[k]>d) k--;
      while(distances[k+1]<d) k++;
      const t=TAU*(k+(d-distances[k])/(distances[k+1]-distances[k]))/N;
      const s=Math.sin(t), c=Math.cos(t);
      cars[i].position.set(RX*s,Y,RZ*c);
      cars[i].rotation.y=Math.atan2(RZ*s,RX*c);
    }
  }
  update(0);
  return update;
}
