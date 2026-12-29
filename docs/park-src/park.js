import {grove} from './botany.js';
import {loadExhibit,studioLight} from './exhibit.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createProps} from './props.js';
import {createTour} from './tour.js';
import {layout,sites as displaySites} from './display-sites.mjs';
import models from './models.js';
const TAU=2*Math.PI;
const {sin,cos,pow,abs,sqrt}=Math;
let r=2077;
const rand=()=>((r=(r*1664525+1013904223)>>>0)/4294967296);
const pick=arr=>arr[Math.floor(rand()*arr.length)];
const colour=c=>new T.Color(c);
function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;}
function mesh(parent,geo,mat,x=0,y=0,z=0){
 const obj=new T.Mesh(geo,mat);obj.castShadow=true;obj.receiveShadow=true;
 obj.position.set(x,y,z);parent.add(obj);return obj;
}
const clay=hex=>new T.MeshStandardMaterial({color:hex,roughness:.92,flatShading:true});
const colourMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true});
const loaded={};
function flatten(parent){
 // Collapse the static props into a single coloured mesh per district.
 parent.updateWorldMatrix(true,true);
 const inv=parent.matrixWorld.clone().invert(),pieces=[];
 parent.traverse(o=>{
   if(!o.isMesh)return;
   const geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));
   const count=geom.attributes.position.count, rgb=new Float32Array(count*3);
   for(let i=0;i<count;i++)o.material.color.toArray(rgb,3*i);
   for(const key in geom.attributes)if(!['position','normal'].includes(key))geom.deleteAttribute(key);
   geom.setAttribute('color',new T.BufferAttribute(rgb,3));pieces.push(geom);
 });
 if(!pieces.length)return;
 parent.clear();const geo=mergeGeometries(pieces,false);
 pieces.forEach(p=>p.dispose());return mesh(parent,geo,colourMat);
}
const colours={woodBark:'#925431',woodBarkDark:'#674743',wood:'#c57c45',woodDark:'#935b40',leafsGreen:'#73ad50',leafsDark:'#31735d',leafsFall:'#ef934c',grass:'#71b94d',stone:'#ab9880',stoneDark:'#837769',rock:'#bdad93',rockDark:'#92866d',colorRed:'#fb6852',colorYellow:'#ffcf4f',colorPurple:'#a786ea',_defaultMat:'#fff7df'};
function add(parent,name,x,z,size,yaw=0,y=0,palette={},by='height'){
 const ref=loaded[name],n=ref.source.clone(true);
 const scale=size/ref[by];n.scale.multiplyScalar(scale);n.rotation.y=yaw;
 n.position.set(x,y-ref.min*scale,z);
 n.traverse(m=>{
  if(!m.isMesh)return;
  const key=m.material.name;
  const c=palette[key]||colours[key]||m.material.color;
  m.material=clay(c);m.castShadow=m.receiveShadow=true;
 });
 parent.add(n);return n;
}
async function load(){
 const loader=new GLTFLoader();
 await Promise.all(Object.entries(models).map(async ([name,data])=>{
  const doc=await loader.parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,'');
  const bb=new T.Box3().setFromObject(doc.scene);const s=bb.getSize(new T.Vector3());
  loaded[name]={source:doc.scene,height:s.y,width:Math.max(s.x,s.z),min:bb.min.y};
 }));
}
function bank(z){
 return 3.03+1.3*sin(z*.34+.28)-.95*sin(z*.89)*Math.exp(-z*z/140);
}
function half(z){return 1.14+.74*Math.exp(-.153*(z-3.35)**2)+.23*sin(.72*z);}
const edge=(z,dir)=>bank(z)+dir*half(z);
function path(z){return -1.03-1.09*sin(z*.59+.31)+.51*cos(z*.72);}
const terrainY=(x,z)=>Math.max(0,-z-5.3)*.068+Math.max(0,abs(x)-7)*.095;
function patch(parent,a,b,c,d,coords,paint){
 const pos=[],colors=[],idx=[];
 for(let i=0;i<=a;i++)for(let j=0;j<=b;j++){
  const s=i/a,t=j/b;
  const [x,y,z]=coords(s,t);pos.push(x,y,z);colors.push(...paint(x,y,z,s,t).toArray());
  const n=i*(b+1)+j;
  if(i&&j)idx.push(n-b-2,n-b-1,n,n-b-2,n,n-1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
 const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1,flatShading:false});
 const o=mesh(parent,g,m);o.castShadow=false;return o;
}
function surf(x,z){
 const nw=(.5+.17*sin(z*1.13+x*.78)+.11*cos(z*2.03-x*1.02)+.19*sin(x*1.32+z*.18)+.025*sin(z*13+x*21));
 return colour('#609751').lerp(colour('#ccd968'),nw);
}
function terrain(scene){
 const root=group(scene);
 for(const dir of [-1,1]){
  patch(root,42,148,0,0,(s,t)=>{
    const z=t*35-24, x=edge(z,dir)+s*dir*22;
    return [x,terrainY(x,z),z];
  },(x,y,z)=>surf(x,z));
  patch(root,4,148,0,0,(s,t)=>{
   const z=t*35-24, x=edge(z,dir)-.16*s*dir;
   return [x,terrainY(x,z)-s*(.51+terrainY(x,z)),z];
  },(x,y,z,s)=>colour('#cc9857').lerp(colour('#f9dc83'),1-s));
 }
 // Flat stream and shallows follow the same banks as the ground.
 const water=patch(root,32,170,0,0,(s,t)=>{
  const z=t*35-24;return [bank(z)+half(z)*(s*2-1),-.19,z];
 },(x,y,z,s)=>colour('#208496').lerp(colour('#9bd8b8'),.25+.095*sin(x*2.5+z*3)+.58*pow(abs(s*2-1),3)));
 water.material.emissive.setHex(0x031116);
 water.material.roughness=.3;
 water.material.onBeforeCompile=s=>{
   water.userData.clock=s.uniforms.streamTime={value:0};
   s.vertexShader='varying vec3 river;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nriver=position;');
   s.fragmentShader='varying vec3 river; uniform float streamTime;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 v=river.xz*vec2(6.5,11.4);
   float t=streamTime*.61;
   float w=sin(v.y+sin(1.7*v.x+t)+.28*sin(1.76*v.y-t)-t)+.68*cos(v.x-.53*v.y+.9*cos(1.1*v.x+t)+t);
   float f=sin(v.x+.6*sin(v.y-t))+.68*cos(2.3*v.y+v.x+t);
   diffuseColor.rgb*=1.+.085*w;
   diffuseColor.rgb+=vec3(.038,.074,.065)*smoothstep(.79,1.,1.-abs(w+.22*f));
   diffuseColor.rgb+=vec3(.29,.46,.4)*smoothstep(1.42,1.66,w)*smoothstep(-.1,1.,f);`);
 };
 for(const d of [-1,1]){
  patch(root,1,158,0,0,(s,t)=>{
   const z=t*35-24;return [edge(z,d)-d*(.075+s*(.038+.022*sin(z*7))),-.181,z];
  },()=>colour('#e6ffe0'));
 }
 for(let i=0;i<3;i++){
  patch(root,4,108,0,0,(s,t)=>{
   if(i===0){const z=t*28-19;const x=path(z)+(s*2-1)*(.49+.064*cos(z*4));return [x,terrainY(x,z)+.021,z];}
   const x=i===1?-9+t*11.49:4.2+t*10;
   return [x,terrainY(x,0)+.018, -.65+sin(x*.94)*.17+(s-.5)*1.08];
  },(x,y,z)=>colour('#d6a268').lerp(colour('#f2c685'),.3+.17*sin(x*11+z*7)));
 }
 return water;
}
function populate(scene){
 const sites=[],small=group(scene),landmarks=group(scene);
 for(let row=0;row<3;row++){
   for(let col=0;col<16;col++){
    const x=(col-7.65)*2.04+rand()*.7,z=-9.2-row*4.4+rand()*1.6;
    if(abs(x-path(z))<.85||abs(x-bank(z))<half(z)+.25)continue;
    sites.push([x,z,3+rand()*3.9,rand()<.19]);
   }
 }
 for(const [x,z,h,c] of [[-7.6,.1,4.8],[-7.1,-3.5,5.4],[-5.7,-5.6,3.2],[-3.6,-7.35,5.5],[-1.2,-6,3.7],[7.7,-6.3,5.6],[8.6,-1,5.5],[8.3,3.25,3.55],[-7.5,3.6,2.3],[6.4,4.45,2.65],[-5.55,5.4,1.75]]){
   sites.push([x,z,h,c]);
 }
 sites.push([-6.55,-2.54,4.18,'pink'],[5.72,-5.55,4.42,'pink']);
 grove(scene,rand,sites,bank,edge,half,path,terrainY);
 for(let i=0;i<290;i++){
  const z=rand()*14-8,x=rand()*17-8.5;
  if(abs(x-bank(z))<half(z)+.13||abs(x-path(z))<.65||abs(z+.65)<.7)continue;
  const name=rand()>.16?pick(['grass_large','grass_leafs','grass_leafsLarge']):pick(['flower_yellowA','flower_redA','flower_purpleB']);
  const k=name.startsWith('grass')?.06+rand()*.14:.165+rand()*.168;
  add(small,name,x,z,k,rand()*TAU,terrainY(x,z)-.012,{grass:pick(['#9cbd61','#bddd65','#75a953','#85af53'])});
 }
 for(let j=0;j<140;j++){
  const z=rand()*15-9,dir=rand()>.5?1:-1,x=edge(z,dir)+dir*(rand()-.6)*.31;
  if(abs(z+.7)<1.1)continue;
  const h=.09+rand()*.28;
  add(small,pick(['stone_largeD','stone_smallA','stone_smallB','stone_smallFlatA']),x,z,h,rand()*TAU,-.12,{stone:pick(['#a59c87','#968872','#b8ab91'])},'width');
 }
 for(let i=0;i<16;i++){
   const z=rand()*12-6;
   if(abs(z+.65)<1.8)continue;
   const x=bank(z)+half(z)*(.55+rand()*.29)*(i%2?1:-1);
   add(small,pick(['lily_large','lily_small']),x,z,.26+rand()*.32,TAU*rand(),-.175,{},'width');
 }
 for(let k=0;k<130;k++){
  const z=rand()*13-8,x=path(z)+(rand()-.5)*.84;
  const g=mesh(small,new T.DodecahedronGeometry(.039+.062*rand()),clay(pick(['#d3ad77','#ffe2a1','#ffe6ad'])),x,.027+terrainY(x,z),z);
  g.scale.set(1,.08,.63);
 }
 for(let k=0;k<4;k++)add(landmarks,'fence_simple',-6.1+1.22*k,-4.4,1.24,0,0,{},'width');
 bridgeAndMill(landmarks);
 flatten(landmarks);flatten(small);
}

// Timber footbridge with double curved balustrades and brass collars.
// The octagonal greenhouse uses individual panes and copper seams.
function bridgeAndMill(root){
 const wood=clay('#95513b'),red=clay('#ad4534'),trim=clay('#fcd092'),gold=clay('#ffbd51'),dark=clay('#473937');
 const box=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,12,7);
 function block(g,x,y,z,w,h,d,mat,angle=0){const m=mesh(g,box,mat,x,y,z);m.scale.set(w,h,d);m.rotation.z=angle;return m;}
 function ball(g,x,y,z,w,h,d,mat){const m=mesh(g,sphere,mat,x,y,z);m.scale.set(w,h,d);return m;}
 function beam(g,a,b,d,mat,w=d){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const n=block(g,...start.clone().lerp(end,.5).toArray(),d,start.distanceTo(end)+.018,w,mat);
  n.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());return n;
 }
 const bridge=group(root,bank(-.68),0,-.68);
 const y=x=>.055+.39*cos(x*1.09);
 for(let i=-13;i<=13;i++){
  const x=i*.11;
  block(bridge,x,y(x),0,.108,.077,1.31,clay(pick(['#a25839','#d8854f','#c7753c','#ae643e'])),-.4*sin(x*1.09));
 }
 for(const side of [-1,1]){
  const z=side*.572;
  for(let i=-12;i<=12;i++){
   const x=i*.115;
   if(i<12){
    for(const [v,d,mat] of [[-.102,.142,dark],[.13,.042,red],[.44,.06,red],[.53,.08,red],[.57,.04,wood]])beam(bridge,[x,y(x)+v,z],[x+.115,y(x+.115)+v,z],d,mat);
   }
   if(i%4===0){
    block(bridge,x,y(x)+.21,z,.097,.86,.097,red);
    block(bridge,x,y(x)+.61,z,.12,.038,.12,dark);
    ball(bridge,x,y(x)+.677,z,.053,.071,.053,gold);
    block(bridge,x,y(x)+.055,z,.105,.042,.105,gold);
   }else block(bridge,x,y(x)+.29,z,.031,.36,.031,trim);
  }
 }
 const hut=group(root,-3.15,0,-4.48),cream=clay('#fff3bb'),brass=clay('#c38d46'),teal=clay('#2b6760');
 const cyl=(y,top,bottom,h,mat,sides=10)=>mesh(hut,new T.CylinderGeometry(top,bottom,h,sides),mat,0,y,0);
 cyl(.14,1.36,1.51,.28,clay('#b69470'));cyl(.28,1.41,1.44,.1,trim);
 cyl(.48,1.21,1.26,.32,teal);cyl(.64,1.28,1.24,.075,cream);
 for(let i=0;i<10;i++){
  const g=group(hut);g.rotation.y=(i+.5)*TAU/10;
  block(g,0,1.23,1.143,.695,1.22,.039,clay(pick(['#547975','#6b9f92','#396567','#86b09b'])));
  for(let k=0;k<4;k++){
   const x=-.27+k*.18;
   block(g,x,1.36,1.169,.157,.91,.023,clay(pick(['#ffbe5d','#e78b37','#ffe08c','#96c8ad','#89b9a8'])));
   block(g,x+.083,1.28,1.2,.019,1.22,.031,trim);
  }
  for(const h of [.82,1.14,1.56,1.76])block(g,0,h,1.202,.75,.024,.041,cream);
  block(g,.365,1.17,1.137,.09,1.69,.09,cream);
  block(g,0,1.87,1.162,.805,.13,.12,teal);
  block(g,0,1.815,1.228,.808,.025,.024,brass);
  beam(g,[.46,1.92,1.37],[.375,2.56,1.05],.036,brass);
  beam(g,[.375,2.56,1.05],[.171,2.9,.453],.032,brass);
  if(i!==9){
   block(g,0,.78,1.24,.62,.14,.21,wood);
   for(let j=0;j<14;j++){
    const x=rand()*.57-.285;
    ball(g,x,.87+rand()*.11,1.33,.081,.06,.09,clay(pick(['#5e9236','#74952e','#ff958d','#ffc91d','#ff6753'])));
   }
  }
 }
 for(let i=0;i<8;i++){
  const t=i/8,u=(i+1)/8;
  const rad=k=>.37+1.096*sqrt(1-k*k);
  cyl(2.015+t,rad(u),rad(t)+.014,.13,clay(pick(['#37786e','#3c8177','#458879','#367266'])));
 }
 cyl(1.943,1.465,1.48,.064,brass);cyl(2.96,.388,.45,.09,brass);cyl(3.12,.282,.282,.3,cream);cyl(3.435,.03,.48,.45,teal);
 cyl(3.716,.023,.023,.38,brass);ball(hut,0,3.9,0,.084,.095,.084,gold);
 for(let i=0;i<3;i++)block(hut,-.32,.24-i*.077,1.34+.12*i,.66,.14,.25,trim);
}
function meadowObjects(scene){
 const props=createProps(T);
 const items={},flowers=group(scene);
 const petal=new T.SphereGeometry(1,6,4),stem=new T.CylinderGeometry(.008,.011,1,4);
 for(let j=0;j<79;j++){
  const a=rand()*TAU,r=.58*sqrt(rand()),x=r*cos(a)*1.7,z=r*sin(a),h=.18+rand()*.32;
  const plant=group(flowers,x,0,z);
  mesh(plant,stem,clay('#638042'),0,h*.5,0).scale.y=h;
  const core=group(plant,0,h,0);core.rotation.set(.4+rand()*.6,rand()*TAU,.22-rand()*.64);
  const c=clay(pick(['#fff7da','#fd8c66','#de5973','#fff0bc','#ac84d1']));
  for(let i=0;i<7;i++){
    const b=i*TAU/7;
    const p=mesh(core,petal,c,.052*cos(b),0,.052*sin(b));p.rotation.y=-b;p.scale.set(.049,.012,.026);
  }
  mesh(core,petal,clay('#ffb432'),0,.011,0).scale.set(.032,.023,.032);
  mesh(plant,petal,clay('#60a247'),.047,h*.42,0).scale.set(.11,.022,.032);
 }
 flatten(flowers);
 const cherry=group(scene);grove(cherry,rand,[[0,0,3.44,'pink']],bank,edge,half,path,terrainY,true);
 const boat=group(scene);
 add(boat,'canoe',0,0,1.79,0,0,{leafsFall:'#e8673c'},'width');
 add(boat,'canoe_paddle',.04,0,1.28,.85,.29,{},'width');
 const tent=group(scene);
 add(tent,'tent_detailedOpen',0,0,1.72,0,0,{colorRed:'#ff9251'});flatten(tent);
 for(const [key,obj,x,z,angle] of [
  ['lights',props.lights,-.54,-1.75,-.023],['bench',props.bench,-2.39,.66,.32],['kite',props.kite,.36,-2.67,-.14],['flowers',flowers,-3.63,1.76,0],['boat',boat,bank(2.34),2.34,1.02],
  ['books',props.books,.42,.67,-.46],['tent',tent,-4.87,-1.81,.19],['swing',props.swing,6.15,-1.95,-.47],['picnic',props.picnic,.16,2.74,.12],['cherry',cherry,-4.22,.05,.4]
 ]){
  const outer=group(scene,x,key==='boat'?-.15:.018,z);outer.add(obj);outer.rotation.y=angle;items[key]=outer;outer.visible=false;
 }
 return {items,tick(t){props.tick(t);boat.position.y=sin(t*1.68)*.031;boat.rotation.z=.04*cos(t*1.4);boat.rotation.y=sin(t*.48)*.1;}};
}
const names={cherry:'Cherry tree',kite:'Kite',lights:'Fairy lights',swing:'Swing',boat:'Canoe',picnic:'Picnic',books:'Little library',flowers:'Wildflowers',bench:'Bench',tent:'Tent'};
const $=s=>document.getElementById(s);
// A single camera-facing pin. Its tip follows the selected model while
// orbiting, and its size stays legible at the same scale on touch screens.
function createPin(){
 const art=document.createElement('canvas');art.width=art.height=96;
 const ctx=art.getContext('2d');
 ctx.beginPath();ctx.moveTo(48,90);ctx.bezierCurveTo(-64,-20,160,-20,48,90);
 ctx.fillStyle='#fffdf2';ctx.fill();
 ctx.strokeStyle='#24523f';ctx.lineWidth=5;ctx.stroke();
 ctx.beginPath();ctx.arc(48,39,15,0,TAU);ctx.fillStyle='#226547';ctx.fill();
 const map=new T.CanvasTexture(art);map.colorSpace=T.SRGBColorSpace;
 const marker=new T.Sprite(new T.SpriteMaterial({map,sizeAttenuation:false,
  depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
 marker.center.set(.5,0);marker.renderOrder=100;marker.visible=false;
 return marker;
}
async function init(){
 await load();
 const canvas=$('garden'), wrap=$('world');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.08,95);
 const render=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 render.shadowMap.enabled=true;render.shadowMap.type=T.PCFSoftShadowMap;
 render.shadowMap.autoUpdate=false;
 const sun=new T.DirectionalLight(0xffedc4,2.08);sun.position.set(-9,13,6);sun.castShadow=true;scene.add(sun);
 Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:40});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.024;sun.shadow.bias=-.00031;sun.shadow.radius=2.2;
 const ambient=new T.HemisphereLight(0xfff9e2,0xf9e1fd,1.18);scene.add(ambient);
 const rim=new T.DirectionalLight(0xffd390,.59);rim.position.set(5,7,-7);scene.add(rim);
 scene.background=colour('#ffefd0');scene.fog=new T.Fog('#ffecce',10,35);
 const water=terrain(scene);populate(scene);
 studioLight(render,scene);scene.environmentIntensity=.16;
 const {items,tick}=meadowObjects(scene);
 // Capture full-size geometry once, before any entrance animation.
 const bounds=new Map(Object.entries(items).map(([key,o])=>[key,new T.Box3().setFromObject(o,true)]));
 const marker=createPin();scene.add(marker);
 const controls=new OrbitControls(camera,canvas);
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 controls.enableDamping=!motion.matches;controls.dampingFactor=.085;controls.rotateSpeed=.53;
 motion.addEventListener('change',()=>{controls.enableDamping=!motion.matches;});
 controls.enablePan=false;controls.minPolarAngle=.42;controls.maxPolarAngle=1.33;
 controls.minAzimuthAngle=-1;controls.maxAzimuthAngle=1;
 const center=new T.Vector3(-.12,1.04,-.74);
 let camRadius=15,followLayout=true,flight=null,focused='';
 function stopFlight(){followLayout=false;flight=null;}
 controls.addEventListener('start',stopFlight);
 function frame(target,eye,animate){
  followLayout=true;flight=null;
  if(animate&&!motion.matches){
   flight={at:performance.now(),from:controls.target.clone(),start:camera.position.clone(),target,eye};
  }else{
   controls.target.copy(target);camera.position.copy(eye);controls.update();
  }
 }
 function clearPin(){
  focused='';marker.visible=false;delete canvas.dataset.focusObject;
  controls.minDistance=4.5;
 }
 function home(animate=false){
  clearPin();
  const back=new T.Vector3(.09,.438,.948).normalize();
  const right=new T.Vector3().crossVectors(camera.up,back).normalize();
  const up=new T.Vector3().crossVectors(back,right);
  const slope=Math.tan(camera.fov*Math.PI/360)*.92;
  // The foreground exhibits can fall below the frame on a wide screen.
  // Fit their floor corners once, without interrupting a manual orbit.
  const plots=galleries.plots();
  center.z=-.74+Math.max(0,...plots.map(({root})=>root.position.z-3))*.5;
  let distance=camRadius;
  for(const {root,extent} of plots){
   const radius=extent*root.scale.x;
   for(const x of [-radius,radius])for(const z of [-radius,radius]){
    const point=root.position.clone().sub(center).add(new T.Vector3(x,0,z));
    const span=Math.max(abs(point.dot(right))/camera.aspect,abs(point.dot(up)));
    distance=Math.max(distance,point.dot(back)+span/slope);
   }
  }
  controls.maxDistance=distance*1.35;
  frame(center,center.clone().addScaledVector(back,distance),animate);
 }
 function focus(key,animate=true){
  const item=items[key],box=bounds.get(key);
  if(!box||!item.visible){home(animate);return;}
  focused=key;canvas.dataset.focusObject=key;
  const target=box.getCenter(new T.Vector3());
  // The kite's tether reaches the ground. Show the sail, not the peg.
  if(key==='kite')target.set(item.position.x+1.06,box.max.y-.61,item.position.z);
  marker.position.copy(target);marker.position.y=box.max.y+.09;
  marker.visible=true;
  const angle={bench:[.64,.64,1],flowers:[.5,1.95,1],boat:[-.55,.94,1],
    picnic:[.35,1.22,1],swing:[-.52,.59,1],books:[-.4,.38,1],tent:[1.4,1.25,1]}[key];
  const back=new T.Vector3(...(angle||[.08,.43,1])).normalize();
  const right=new T.Vector3().crossVectors(camera.up,back).normalize();
  const up=new T.Vector3().crossVectors(back,right);
  const slope=Math.tan(camera.fov*Math.PI/360);
  let distance=3.65;
  if(key!=='kite'){
   const {min,max}=box;
   for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
    const p=new T.Vector3(x,y,z).sub(target);
    const span=Math.max(abs(p.dot(right))/camera.aspect/.78,abs(p.dot(up))/.69);
    distance=Math.max(distance,p.dot(back)+span/slope);
   }
  }
  // Leave room for the title and marker on narrow screens.
  target.addScaledVector(up,distance*slope*(camera.aspect<1.35?.16:.055));
  controls.minDistance=2.5;controls.maxDistance=Math.max(distance,camRadius)*1.35;
  frame(target,target.clone().addScaledVector(back,distance),animate);
 }
 function zoom(d){
   stopFlight();
   const v=camera.position.clone().sub(controls.target);
   camera.position.copy(controls.target).add(v.multiplyScalar(d));controls.update();
 }
 $('reset').onclick=()=>home(true);$('closer').onclick=()=>zoom(.8);$('farther').onclick=()=>zoom(1.25);
 const motes=new T.BufferGeometry(),specks=[];
 for(let i=0;i<119;i++)specks.push(rand()*19-10,rand()*7,rand()*13-7);
 motes.setAttribute('position',new T.Float32BufferAttribute(specks,3));
 const dust=new T.Points(motes,new T.PointsMaterial({color:0xffefab,transparent:true,opacity:.87,size:.034,depthWrite:false}));scene.add(dust);
 const gleams=[],ripple=new T.BoxGeometry(1,.006,.023),gleam=clay('#bef7ea');
 const ribbon=new T.InstancedMesh(ripple,gleam,73);scene.add(ribbon);
 for(let i=0;i<73;i++){
  const z=rand()*15-8,x=bank(z)+(rand()-.5)*1.45*half(z);
  gleams.push({x,z});
 }
 const petal=new T.InstancedMesh(new T.OctahedronGeometry(.044),clay('#ffd8cd'),49),pin=new T.Object3D();
 scene.add(petal);
 let frames=0;
 let ratio=1.2,quality=1.38,t=0,last=0,lastShadow=-100,ticks=0,fpsAt=0;
 function size(){
  const w=wrap.clientWidth,h=wrap.clientHeight;if(!w||!h)return;
  ratio=Math.min(quality,Math.max(devicePixelRatio,1.16),Math.sqrt(2000000/(w*h)));
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
  if(canvas.width!==width||canvas.height!==height)render.setSize(width,height,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();
  camRadius=Math.max(11.9,14.95/camera.aspect);
  marker.scale.setScalar(2*Math.tan(camera.fov*Math.PI/360)*30/h);
  if(followLayout&&focused)focus(focused,false);
  else if(followLayout&&!galleries.active())home();
  else controls.update();
  render.shadowMap.needsUpdate=true;
  if(frames)render.render(scene,camera);
 }

 let proposed='';
 const galleries=exhibition(scene,items,bounds,()=>{render.shadowMap.needsUpdate=true;},(target,automatic)=>{
   if(automatic&&focused)return;
   if(!target){home();return;}
   clearPin();
   const point=target.clone().add(new T.Vector3(0,1.12,0));
   frame(point,point.clone().add(new T.Vector3(.81,1.34,5.32)),false);
 },()=>{if(followLayout&&!focused)home();});
 size();new ResizeObserver(size).observe(wrap);
 function display(state,idea,selected=''){
   const list=state.items.map(s=>s.object);
   Object.entries(items).forEach(([key,o])=>{
    const on=key===idea||list.includes(key);
    if(on&&!o.visible){o.scale.setScalar(motion.matches?1:.01);o.userData.start=t;}
    o.visible=on;
   });
   galleries.arrange();
   const requested=idea||selected||'';
   if(requested!==proposed||focused&&!items[focused].visible)focus(requested);
   proposed=requested;render.shadowMap.needsUpdate=true;
 }
 display.focus=key=>{if(key)proposed=key;focus(key);};
 function paint(now){
  requestAnimationFrame(paint);
  const reduce=motion.matches;
  if(document.hidden||now-last<(reduce?66:15))return;
  const dt=Math.min(.06,(now-last)/1000);last=now;t+=dt;
  const phase=reduce?.45:t;
  if(water.userData.clock)water.userData.clock.value=phase;
  tick(phase);dust.position.x=sin(phase*.26)*.82;dust.position.y=-.2+.32*cos(phase*.57);
  gleams.forEach((m,i)=>{pin.rotation.set(0,0,0);pin.scale.set(.16+.148*cos(i*4.2+phase*.98),1,1);pin.position.set(m.x,-.18,m.z+.04*sin(i+phase*.78));pin.updateMatrix();ribbon.setMatrixAt(i,pin.matrix);});ribbon.instanceMatrix.needsUpdate=true;
  for(let i=0;i<49;i++){
   const v=(i*.721+phase*(.062+.011*(i%4)))%1;
   pin.position.set(-6.26+sin(i*6.79)+v*4.5,3.64-v*3.59,-1.4+sin(i*4.72)*2+v*1.65);
   pin.scale.set(.8,.27,1.36);pin.rotation.set(i+phase*1.6,i*13+phase*.81,phase*1.7);pin.updateMatrix();petal.setMatrixAt(i,pin.matrix);
  }
  petal.instanceMatrix.needsUpdate=true;
  for(const o of Object.values(items)){
   if(!o.visible||o.scale.x===1)continue;
   const k=reduce?1:Math.min(1,(t-o.userData.start)*1.57);
   o.scale.setScalar(k===1?1:Math.max(.01,1+2.45*pow(k-1,3)+1.45*pow(k-1,2)));render.shadowMap.needsUpdate=true;
  }
  if(flight){
   const k=reduce?1:T.MathUtils.clamp((now-flight.at)/460,0,1),ease=k*k*(3-2*k);
   controls.target.lerpVectors(flight.from,flight.target,ease);
   camera.position.lerpVectors(flight.start,flight.eye,ease);
   if(k===1)flight=null;
  }
  controls.update();
  if(t-lastShadow>.11&&(items.kite.visible||items.boat.visible||items.swing.visible)){render.shadowMap.needsUpdate=true;lastShadow=t;}
  if(!frames++){$('loading').hidden=true;canvas.dataset.ready='1';}
  if(!fpsAt)fpsAt=now;
  ticks++;
  if(now-fpsAt>=2000){
   const fps=ticks*1000/(now-fpsAt);
   canvas.dataset.fps=String(Math.round(fps));canvas.dataset.draws=String(render.info.render.calls);canvas.dataset.tris=String(render.info.render.triangles);
   if(fps<31&&!reduce&&ratio>.91){
    quality=ratio=Math.max(.9,ratio-.18);
    const w=wrap.clientWidth,h=wrap.clientHeight;
    render.setSize(Math.round(w*quality),Math.round(h*quality),false);
   }
   fpsAt=now;ticks=0;
  }
  render.render(scene,camera);
 }
 requestAnimationFrame(paint);
 if(location.pathname==='/park'&&location.protocol!=='file:')await pilot(display,galleries);
 else await interact(display);
}
import sample from './sample.js';
import {curate} from './curate.js';
const teacherMode=location.pathname==='/park'&&new URLSearchParams(location.search).get('view')==='teacher';
function exhibition(scene,items,bounds,repaint,focus,frame){
 let local=null,serial=0;
 const placed=new Map();
 // Measure props before their entrance animation. Allow for the brief 8%
 // overshoot, plus the moving kite, boat and seat. No per-frame packing.
 const props=Array.from(bounds,([key,box])=>{
   const extra=({kite:.68,boat:.2,swing:.18})[key]||0;
   return {obj:items[key],box:box.clone().expandByScalar(.1+extra+.08*box.getSize(new T.Vector3()).length())};
 });
 let obstacles=[];
 function position({root,slot,extent}){
   const {x,z,scale}=layout(slot,extent,obstacles);
   root.position.set(x,.03,z);root.scale.setScalar(scale);
 }
 function arrange(){
   obstacles=props.filter(p=>p.obj.visible).map(p=>p.box);
   placed.forEach(position);
   if(placed.size&&!local)frame();
 }
 function put(model,slot){
   const {root}=model;
   root.rotation.y=slot%2?.35:-.21;
   // Imported models are centred on their unrotated bounds. Account for
   // rotation and asymmetry rather than scaling just the longest side.
   const {min,max}=new T.Box3().setFromObject(root,true);
   const extent=Math.max(-min.x,max.x,-min.z,max.z);
   const item={...model,slot,extent};
   position(item);
   scene.add(root);repaint();
   return item;
 }
 function clear(){
   serial++;
   if(local){local.root.removeFromParent();local.dispose();local=null;focus(null);repaint();}
   $('remove').hidden=true;$('hint').textContent='';
 }
 async function preview(file,automatic=false){
   clear();
   const n=serial;
   try{
    const model=await loadExhibit(file);
    if(n!==serial){model.dispose();throw new Error('Preview closed.');}
    local=put(model,null);focus(model.root.position,automatic);
    $('remove').hidden=teacherMode;
    $('hint').textContent='Private preview · Drag to rotate the view. Nothing has been published.';
   }catch(e){$('hint').textContent='Choose a valid, self-contained GLB model up to 40 MiB.';throw e;}
 }
 $('pick').tabIndex=0;$('pick').setAttribute('role','button');
 $('pick').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('model').click();}};
 $('model').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';
   if(file)try{await preview(file);}catch{}
 };
 $('remove').onclick=clear;
 async function showSample(automatic=false){
   try{
    const raw=Uint8Array.from(atob(sample),c=>c.charCodeAt(0));
    const source=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    await preview(await new Response(source).blob(),automatic);
    $('hint').textContent='Solstice · A brass garden orrery. Example only, no credits used.';
   }catch{$('hint').textContent='The example could not load. Try importing a local GLB.';}
 }
 if(teacherMode)$('sample').hidden=true;
 else {
   $('sample').onclick=()=>showSample();
   if(new URLSearchParams(location.search).has('example'))showSample(true);
 }
 async function sync(list,headers){
   let changed=false;
   for(const [id,m] of placed){
    if(list.some(x=>x.id===id&&x.slot===m.slot))continue;
    m.root.removeFromParent();m.dispose();placed.delete(id);changed=true;repaint();
   }
   for(const {id,slot} of list){
    if(placed.has(id)||!Number.isInteger(slot)||!displaySites[slot])continue;
    const res=await fetch('/v1/park/exhibits/'+encodeURIComponent(id),{headers,cache:'no-store',mode:'same-origin',redirect:'error'});
    if(!res.ok||Number(res.headers.get('content-length'))>12*1024*1024)throw Error();
    const model=await loadExhibit(await res.blob());placed.set(id,put(model,slot));changed=true;
   }
   if(changed&&!local)frame();
 }
 return {preview,clear,sync,arrange,plots:()=>local?[...placed.values(),local]:[...placed.values()],active:()=>!!local};
}

async function pilot(display,gallery){
 const headers={'X-CS-Workspace':teacherMode?'teacher':'student'};
 const back=$('back'),input=$('input'),explain=document.querySelector('.explain'),title=document.querySelector('h2');
 back.hidden=false;$('where').textContent='Local learning preview · ';
 if(!teacherMode&&new URLSearchParams(location.search).get('from')==='community'){
   back.href='/#community';back.textContent='← Community';
 }
 $('mode').textContent=teacherMode?'Teacher':'My class';
 const say=s=>$('message').textContent=s;
 const control=$('edit').querySelector('.primary');
 const exampleList=['A brass observatory with a tiny telescope','A treehouse shaped like a teapot','A sundial with stained glass leaves'];
 $('ideas').querySelector('summary').textContent='Try a starting point';
 for(const s of exampleList){
   const b=document.createElement('button');b.type='button';b.textContent=s;b.onclick=()=>{input.value=s;input.focus();};$('examples').append(b);
 }
 input.placeholder='A windmill with petals for sails';input.minLength=10;
 control.textContent='Review →';
 if(teacherMode){
   $('board').hidden=true;$('pick').hidden=true;
   back.href='/?view=teacher';back.textContent='← Teacher home';
   await curate({mount:$('review'),preview:gallery.preview,clear:gallery.clear});
 }
 let state,writing=false,running=false,requestId='',current='',showing=false,stamp=0,oldScene='';
 const get=async path=>{
   const r=await fetch('/v1/'+path,{headers,mode:'same-origin',redirect:'error',cache:'no-store'});
   if(!r.ok)throw Error();return r.json();
 };
 function view(data){
   state=data;
   const list=data.objects;
   const n=list.length+data.exhibits.length;
   $('count').textContent=n+' addition'+(n===1?'':'s');
   if(oldScene!==JSON.stringify(list)){
    display({items:list.map(object=>({object}))},'');
    oldScene=JSON.stringify(list);
    $('recent').textContent=list.map(key=>names[key]).join(' · ');
   }
   if(teacherMode)return;
   if(!data.can_submit)showing=false;
   $('edit').hidden=!data.can_submit||showing;
   $('preview').hidden=!showing;
   $('earned').textContent=data.pending?'Chapter 1 · In review':data.can_submit?'Chapter 1 · One addition earned':data.earned?'Chapter 1 · Contributed':'Chapter 1 · In progress';
   title.textContent=data.pending?'Your idea is with your teacher.':data.can_submit?'What would you create?':data.earned?'Thanks for contributing.':'Make your mark on the park.';
   explain.textContent=data.pending?'Check back here to see what grows.':data.can_submit?'Describe one object in English. Leave out names, school details and contact information.':data.earned?'Approved additions appear here for your class.':'Pass all 30 Chapter 1 checks to propose one new object for your class.';
   $('thanks').hidden=data.can_submit||data.earned;
   if(!$('thanks').hidden){
    $('thanks').querySelector('div').hidden=true;
    $('next').textContent='Continue Chapter 1 →';$('next').onclick=()=>location.assign('/#chapter1');
   }
 }
 async function sync(){
   if(writing||running||document.hidden)return;
   running=true;const count=stamp;
   try{
    let data;
    if(teacherMode){
     const [base,ideas]=await Promise.all([get('teacher/park'),get('teacher/park/ideas')]);
     data={objects:base.items.filter(x=>x.approved).map(x=>x.object),exhibits:ideas.items.filter(x=>x.status==='published')};
    }else data=await get('park');
    if(writing||stamp!==count)return;
    view(data);
    await gallery.sync(data.exhibits,headers);
   }catch{if(!state)say('The park is reconnecting.');else $('hint').textContent='Some models could not be loaded. Retrying…';}
   finally{running=false;}
 }
 $('edit').onsubmit=e=>{
   e.preventDefault();
   if(!state?.can_submit)return;
   const text=input.value.trim();
   if(!/^[a-zA-Z0-9 ,.'!?()\-]{10,160}$/.test(text)){say('Use 10–160 English characters and simple punctuation.');return;}
   if(current!==text){current=text;requestId=crypto.randomUUID();}
   showing=true;view(state);say('');
   $('what').style.cssText='display:block;overflow-wrap:anywhere;font-size:20px';
   $('what').textContent=current;
   $('preview').querySelector('small').textContent='Only your teacher receives this idea for review.';
   $('publish').textContent='Send idea';
 };
 $('cancel').onclick=()=>{if(!writing){showing=false;view(state);input.focus();}};
 $('publish').onclick=async()=>{
   if(!showing||!state.can_submit||writing)return;
   writing=true;stamp++;$('publish').disabled=true;
   try{
    const r=await fetch('/v1/park/ideas',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({brief:current,request_id:requestId}),mode:'same-origin',redirect:'error'});
    if(!r.ok){
     if(r.status===422){showing=false;view(state);say('Please describe an object in simple English without personal details or links.');}
     else say('Your idea could not be saved. Check your place in the chapter.');
     return;
    }
    view(await r.json());current=input.value='';say('');
   }catch{say('Could not confirm delivery. You can safely retry.');}
   finally{writing=false;$('publish').disabled=false;}
 };
 await sync();setInterval(sync,5500);document.addEventListener('visibilitychange',sync);
}
import {matchIdea} from './prompt.js';
import {classRoom} from './room.js';
async function interact(display){
 const seed=()=>({items:[{seat:1,object:'bench'},{seat:2,object:'flowers'}],revision:0,canUndo:false});
 let state=seed(),idea='',seat=3,waiting=false;
 const offline=location.protocol==='file:'||location.pathname.endsWith('/park-sample.html')||
   location.pathname.endsWith('/docs/class-park.html');
 const msg=$('message');
 let inFlight=false;
 let editor=$('input');
 const examples={cherry:'Plant a cherry blossom tree',lights:'Hang fairy lights along the path',boat:'Add a canoe to the stream',picnic:'Lay out a picnic blanket',swing:'Build a swing',tent:'Pitch a tent',kite:'Fly a kite',books:'Add a little library',flowers:'Add wildflowers',bench:'Put a bench beside the path'};
 const joined=new URLSearchParams(location.search).get('room')==='1';
 const room=joined&&window.parent!==window?window.parent.ClassGarden?.connect(window):null;
 if(joined&&!room?.preview)return classRoom(display,names,examples,room);
 const tour=createTour({names,focus:display.focus});
 const count=room?.course==='g12'?2:7;
 if(offline)document.querySelector('.cap .sub').textContent=(room?room.course.toUpperCase()+' / ':'')+'Sample park';
 if(room){
   $('back').textContent='← Back';
   $('back').onclick=e=>{e.preventDefault();room.close();};
   if(seat>count)seat=1;
 }
 function say(s){msg.textContent=s;}
 function seen(){return state.items.map(x=>x.object);}
 function busy(){return state.items.some(x=>x.seat===seat);}
 function refresh(){
   display(state,idea,tour.update(state.items,seat,idea));
   $('seat').value=seat;
   $('count').textContent=state.items.length+' of '+count+' added';
   $('earned').textContent=busy()?'Chapter 1 · Contributed':'Chapter 1 · One addition earned';
   $('preview').hidden=!idea;$('edit').hidden=!!idea||busy();$('thanks').hidden=!busy();
   $('undo').hidden=!state.canUndo;
   $('next').hidden=state.items.length>=count;
   $('what').textContent=idea?names[idea]:'';
   $('recent').textContent=state.items.map(s=>names[s.object]).join('  ·  ');
   $('examples').replaceChildren();
   Object.entries(examples).forEach(([key,value])=>{
      if(seen().includes(key))return;
      const b=document.createElement('button');b.type='button';b.textContent=names[key];b.onclick=()=>{editor.value=value;preview();};
      $('examples').append(b);
   });
   for(const o of $('seat').options)o.textContent='Student '+o.value+(state.items.some(x=>String(x.seat)===o.value)?'  ✓':'');
 }
 function preview(){
   if(waiting||busy())return;
   const result=matchIdea(editor.value,seen());
   if(result.error){say(result.error);return;}
   say('');idea=result.object;refresh();$('publish').focus({preventScroll:true});
 }
 function select(id){if(waiting)return;seat=id;idea='';editor.value='';say('');refresh();}
 async function sync(initial=false){
   if(offline||inFlight||waiting||document.hidden)return;
   inFlight=true;
   try{
    const r=await fetch('/state',{cache:'no-store'});if(!r.ok)throw Error();
    const update=await r.json();
    if(waiting||(!initial&&update.revision<=state.revision))return;
    state=update;if(initial)seat=[3,4,5,6,7,1,2].find(n=>!state.items.some(x=>x.seat===n))||3;
    if(busy()||seen().includes(idea))idea='';
    if(!initial)say('The class park just changed.');
    refresh();
   }catch{say('The park is offline. Reconnecting…');}finally{inFlight=false;}
 }
 async function change(undo){
  if(waiting||(!undo&&(!idea||busy())))return;
  waiting=true;$('publish').disabled=$('undo').disabled=true;
  const data=undo?{revision:state.revision}:{revision:state.revision,seat,object:idea};
  try{
   if(offline){
    if(undo)state.items.pop();else state.items.push({seat,object:idea});
    state.revision++;state.canUndo=state.items.length>2;
   }else{
    const r=await fetch(undo?'/undo':'/add',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!r.ok&&r.status!==409)throw Error();
    state=await r.json();
    if(!r.ok){idea='';refresh();say('The park has changed. Please choose again.');return;}
   }
   idea='';editor.value='';say(undo?'Addition removed.':'');refresh();
  }catch{say('Unable to save. Please try again.');}
  finally{waiting=false;$('publish').disabled=$('undo').disabled=false;}
 }
 $('seat').hidden=false;
 $('publish').onclick=()=>change(false);$('undo').onclick=()=>change(true);
 $('seat').onchange=e=>select(Number(e.target.value));
 $('next').onclick=()=>select([1,2,3,4,5,6,7].find(n=>!state.items.some(x=>x.seat===n))||seat);
 $('cancel').onclick=()=>{if(waiting)return;idea='';refresh();editor.focus({preventScroll:true});};
 $('edit').onsubmit=e=>{e.preventDefault();preview();};
 for(let i=1;i<=count;i++)$('seat').add(new Option('Student '+i,String(i)));
 $('mode').textContent=offline?'Offline preview':'Shared preview';
 refresh();await sync(true);
 if(!offline){setInterval(()=>sync(),2300);document.addEventListener('visibilitychange',()=>sync());}
}
init().catch(e=>{console.error(e);$('loading').textContent='The park could not load. Please use a browser with WebGL 2 enabled.'});
