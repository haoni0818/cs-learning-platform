import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {createSpire} from './spire.js';
import {createTransit} from './transit.js';
const $=id=>document.getElementById(id);
const TAU=Math.PI*2;
let seed=9618;
function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;};
const mint='#4fffe2',ice='#53cdff',pink='#ff429e',violet='#a181ff',gold='#ffa64b';
function init(){
 const canvas=$('viewport'), stage=$('stage');
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.setPixelRatio(1);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.1,100);
 scene.background=new T.Color(0x060b1b);
 scene.fog=new T.FogExp2(0x12112d,.013);
 const target=new T.Vector3(0,1.25,0);
 const controls=new OrbitControls(camera,canvas);controls.enablePan=false;
 controls.enableDamping=true;controls.dampingFactor=.075;controls.target.copy(target);
 controls.minPolarAngle=.24;controls.maxPolarAngle=Math.PI*.50;
 controls.autoRotateSpeed=.42;controls.rotateSpeed=.55;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let auto=!reduced;
 function turning(on){auto=on;controls.autoRotate=auto;$('spin').setAttribute('aria-pressed',String(on));$('spin').title=on?'Pause orbit':'Start orbit';$('spin').setAttribute('aria-label',$('spin').title);}
 turning(auto);
 controls.addEventListener('start',()=>turning(false));
 $('spin').onclick=()=>turning(!auto);
 const composer=new EffectComposer(renderer);
 const useBloom=renderer.extensions.has('EXT_color_buffer_float');
 if(useBloom){
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new UnrealBloomPass(new T.Vector2(420,390),.34,.29,.87));
  composer.addPass(new OutputPass());
 }
 const sky=new T.Mesh(new T.SphereGeometry(72,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec3 v;void main(){vec3 d=normalize(v);float r=1.-max(0.,dot(d,vec3(-0.48,-.34,-.8)));float h=exp(-abs(d.y+.20)*5.);gl_FragColor=vec4(vec3(.002,.004,.014)+h*vec3(.016,.015,.074)+exp(-r*16.)*vec3(.018,.032,.065),1.);}'
 }));
 scene.add(sky);
 const ambient=new T.HemisphereLight(0xcadfff,0x6537ab,1.35);scene.add(ambient);
 for(const [x,y,z,c,v] of [[4,9,3,0xc8efff,2],[-6,3,0,0xb44dff,3],[0,5,-6,0x36daff,3.4]]){
  const l=new T.DirectionalLight(c,v);l.position.set(x,y,z);scene.add(l);
 }
 function texture(w,h,draw){
   const c=document.createElement('canvas');c.width=w;c.height=h;
   draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
 }
 const aura=texture(128,128,ctx=>{
   const g=ctx.createRadialGradient(64,64,0,64,64,64);[[0,1],[.12,.59],[.36,.2],[.73,.041],[1,0]].forEach(([i,a])=>g.addColorStop(i,'rgba(255,255,255,'+a+')'));ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 });
 function glow(parent,x,y,z,c,d,a){
   const n=new T.Sprite(new T.SpriteMaterial({map:aura,color:c,depthWrite:false,opacity:a,transparent:true,blending:T.AdditiveBlending}));
   n.position.set(x,y,z);n.scale.set(d,d,1);parent.add(n);return n;
 }
 const particles=new T.BufferGeometry(),pt=[];
 for(let k=0;k<1250;k++){const angle=rand()*TAU,radius=9+rand()*29;pt.push(Math.cos(angle)*radius,rand()*27-13,Math.sin(angle)*radius);}
 particles.setAttribute('position',new T.Float32BufferAttribute(pt,3));
 const stars=new T.Points(particles,new T.PointsMaterial({size:.041,transparent:true,color:0x799fef,opacity:.66,depthWrite:false}));scene.add(stars);
 const basic=(color,intensity=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity)});
 const steel=(c,m=.42)=>new T.MeshStandardMaterial({color:c,roughness:.5,metalness:m});
 const dark=steel('#182745'),metal=steel('#374964'),deep=steel('#101936'),roof=steel('#506188');
 const base=group(scene),districts=Array.from({length:6},()=>group(scene));
 function mesh(root,geo,mat,x=0,y=0,z=0){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);root.add(m);return m;
 }
 function ring(root,r,y,c,t=.014,i=2.2,arc=TAU){
   const m=mesh(root,new T.TorusGeometry(r,t,6,Math.max(12,Math.ceil(128*arc/TAU)),arc),basic(c,i),0,y,0);m.rotation.x=Math.PI/2;return m;
 }
 function disc(root,r,h,y,mat,segments=96,low=r){
   return mesh(root,new T.CylinderGeometry(r,low,h,segments),mat,0,y,0);
 }
 const cube=new T.BoxGeometry(),batches=new Map();
 function box(root,mat,x,y,z,sx,sy,sz,rot=0){
   if(!batches.has(root))batches.set(root,new Map());const parts=batches.get(root);
   if(!parts.has(mat))parts.set(mat,[]);
   const matrix=new T.Matrix4().makeRotationY(rot).scale(new T.Vector3(sx,sy,sz)).setPosition(x,y,z);
   parts.get(mat).push(matrix);
 }
 function flush(){
  for(const [root,set] of batches)for(const [mat,matrices] of set){
   const inst=new T.InstancedMesh(cube,mat,matrices.length);
   matrices.forEach((mat,i)=>inst.setMatrixAt(i,mat));root.add(inst);
  }
  batches.clear();
 }
 disc(base,5.25,.32,-.19,dark,96,5.16);disc(base,5.16,.22,-.43,deep,96,4.96);
 disc(base,4.97,.12,-.6,metal,96,4.67);disc(base,4.63,.18,-.735,deep,72,4.29);
 disc(base,4.12,.22,-.94,metal,24,3.65);
 ring(base,5.24,-.118,ice,.024);ring(base,5.16,-.35,violet,.026);ring(base,4.69,-.67,mint,.022);
 ring(base,4.13,-.83,pink,.019);
 const azure=basic(ice,3),bright=basic('#cdfbff',3),purple=basic(violet,2.4),aqua=basic(mint,2.4),rose=basic(pink,2.8),amber=basic(gold,2.4);
 for(let j=0;j<160;j++){
  const a=j/160*TAU,s=Math.sin(a),c=Math.cos(a);
  box(base,j%5===0?azure:metal,5.23*s,-.23,5.23*c,.087,.12,.045,a);
  box(base,j%4?metal:aqua,5*s,.014,5*c,.045,.016,j%4?.1:.175,a);
  if(j%8===0)box(base,deep,4.7*s,-.6,4.7*c,.72,.3,.38,a);
 }
 disc(base,1.28,.13,.02,metal,48);ring(base,1.27,.082,ice,.018);
 ring(base,1.66,.001,'#417195',.013,.88);ring(base,4.15,.003,'#415c8b',.012,.85);
 ring(base,4.47,.003,'#7095b2',.008,.75);ring(base,3.98,.007,'#527cab',.009,.74);
 for(let i=0;i<120;i++){
  const a=TAU*i/120,s=Math.sin(a),c=Math.cos(a);
  box(base,metal,s*4.33,.003,c*4.33,.094,.012,.018,a);
  if(i%4===0)box(base,metal,s*1.48,.01,c*1.48,.19,.012,.02,a);
  if(i%20===0){
    box(base,metal,2.77*s,.004,2.77*c,.029,.015,2.42,a);
    for(let k=0;k<6;k++)box(base,roof,s*(1.73+.067*k),.012,c*(1.73+.067*k),.39,.015,.024,a);
  }
 }
 // A texture atlas on every glass facade. Lit office floors stay aligned between buildings.
 function windows(name,colour,accent){
   const t=texture(256,512,c=>{
     c.fillStyle='#121e38';c.fillRect(0,0,256,512);
     for(let row=0;row<28;row++){
       const band=rand()>.96;
       c.fillStyle=row%4?'#1a2b4a':'#304265';c.fillRect(0,row*18,256,2);
       for(let j=0;j<12;j++){
         const n=rand();c.fillStyle=band?colour:n>.88?accent:n>.68?colour:n>.31?'#29466a':'#16223d';
         c.globalAlpha=n>.24?.94:.6;c.fillRect(6+j*21,5+row*18,16,9);
       }
       c.globalAlpha=1;
     }
   });
   return new T.MeshBasicMaterial({map:t,color:new T.Color(1.19,1.19,1.19)});
 }
 function signage(word,hue){
  const t=texture(128,384,c=>{
    c.fillStyle='#10102e';c.fillRect(0,0,128,384);c.strokeStyle=hue;c.lineWidth=6;c.strokeRect(4,4,120,376);
    c.fillStyle=hue;c.font='bold 92px monospace';c.textBaseline='middle';c.textAlign='center';
    Array.from(word).forEach((letter,i)=>c.fillText(letter,64,38+(i+.5)*304/word.length));
    for(let i=0;i<7;i++)c.fillRect(19+i*13,355,8,9);
  });
  return new T.MeshBasicMaterial({map:t,color:new T.Color(2.6,2.6,2.6)});
 }
 const sectors=[
  [Math.PI*7/6,3.05,0,ice,azure,'01'],[Math.PI*9/6,2.38,1,pink,rose,'HEX'],
  [Math.PI*5/6,3.16,2,violet,purple,'TXT'],[Math.PI*3/6,2.04,4,mint,aqua,'RGB'],
  [Math.PI*11/6,1.45,2,gold,amber,'WAV'],[Math.PI/6,1.06,5,pink,rose,'ZIP']
 ];
 for(const [a,H,id,hue,light,word] of sectors){
   const root=group(districts[id]);root.rotation.y=a;
   const glass=windows(word,hue,id%2?'#ffd3a3':'#caedff');
   const board=signage(word,hue);
   function tower(x,z,w,d,h,main=false){
     box(root,metal,x,.063,z,w+.1,.15,d+.1);
     box(root,glass,x,h/2+.1,z,w,h,d);
     box(root,dark,x,h+.125,z,w+.032,.09,d+.032);
     box(root,roof,x,h+.19,z,w*.88,.06,d*.89);
     box(root,metal,x+.07,h+.28,z,w*.48,.146,d*.55);
     for(const side of [-1,1]){
      box(root,glass,x+side*w/2,h/2+.1,z,.032,h,d+.012);
      box(root,light,x+side*w*.5,h/2+.12,z+d*.51,.026,h,.031);
     }
     box(root,main?light:metal,x,h+.137,z,w+.06,.035,d+.052);
     if(main){
       box(root,board,x+.035,h*.63,z+d/2+.018,w*.54,Math.min(1.2,h*.78),.035);
       box(root,metal,x-w*.26,h+.43,z,.035,.58,.035);
       box(root,bright,x-w*.26,h+.728,z,.036,.047,.036);
       glow(root,x-w*.26,h+.735,z,hue,.53,.94);
       glow(root,x+.08,h*.6,z+d*.5+.03,hue,1.24,.42);
       for(let i=0;i<3;i++)box(root,light,x+w*.51,h-.04-i*.10,z,.022,.032,d*.78);
     }
   }
   tower(-.43,2.73,.87,.89,H,true);tower(.52,2.48,.67,.76,H*.66);
   tower(.48,3.39,.75,.77,H*.45);tower(-1.18,3.18,.42,.69,H*.38);
   tower(1.16,3.06,.42,.58,H*.32);
   for(let i=0;i<4;i++){
    box(root,metal,-.74+i*.22,.19,3.63,.15,.38,.21);
    box(root,light,-.74+i*.22,.39,3.63,.145,.027,.2);
   }
   const arc=ring(root,3.91,.041,hue,.018,2.1,.82);arc.rotation.z=Math.PI/2-.41;
   glow(root,0,.13,3.65,hue,2.5,.27);
   glow(root,.4,H*.82,2.64,hue,2.2,.16);
 }
 const spire=group(districts[3],0,.07,0);
 const moveSpire=createSpire(T,spire,glow);
 const rail=group(districts[4]);const moveTrain=createTransit(T,rail,glow);
 flush();
 const wave=ring(scene,1,.1,mint,.019,4);wave.material.transparent=true;wave.material.depthWrite=false;
 const cars=[];
 for(let j=0;j<12;j++){
   const car=group(scene);cars.push(car);const shade=[azure,rose,amber,bright][j%4];
   mesh(car,cube,shade).scale.set(.145,.04,.055);glow(car,0,0,0,[ice,pink,gold,ice][j%4],.4,.88);
 }
 const skyRing=ring(districts[5],1.04,4.76,'#8affed',.012,2.5,Math.PI*1.69);
 const finale=group(districts[5]);const flare=glow(finale,0,4.9,0,ice,3.9,.42);
 const topics=['Number systems','Signed integers','Character encoding','Images','Sound sampling','Data compression'];
 const gifts=['Data district','Signal exchange','Code quarter','AI beacon','Maglev line','Neon harbour'];
 let level=5,stamp=-10,time=0,first=true,last=0,wide=1,distance=17,dirty=true;
 let pulse=0;
 const at=Array(6).fill(0);
 const buttons=topics.map((name,i)=>{
   const b=document.createElement('button');b.innerHTML='<b></b><span>'+name+'</span><small></small>';b.title='Preview through '+name;
   $('route').append(b);b.onclick=()=>setLevel(i+1);return b;
 });
 function setLevel(next,start=false){
   const prior=level;level=next;
   if(prior<level&&!start){stamp=time;pulse=1;}
   $('n').textContent=level+' / 6';$('progress').style.width=(100*level/6)+'%';
   $('unlock').textContent=level===6?'Replay chapter':level===5?'Complete chapter':'Complete topic '+(level+1);
   $('state').textContent=level===6?'Chapter complete':level===0?'City offline':'Chapter in progress';
   $('gift').textContent=level===6?'All districts online':level===0?'Ready to build':gifts[level-1]+' online';
   $('earned').textContent=level===6?'Chapter 1 complete':level===0?'Choose a topic':gifts[level-1]+' unlocked';
   $('note').textContent=level===6?'All six topics complete. The city is yours.':'Next unlock  ·  '+gifts[level];
   document.body.classList.toggle('complete',level===6);
   for(let i=0;i<6;i++){
    const active=i<level;
    if(start||reduced)at[i]=active?1:0;
    const b=buttons[i];b.className=active?'done':i===level?'next':'';
    b.querySelector('b').textContent=active?'✓':String(i+1);
    b.querySelector('small').textContent=i===level?'NEXT':'';
    b.setAttribute('aria-pressed',String(active));
   }
   dirty=true;
 }
 setLevel(5,true);
 $('unlockBtn').onclick=()=>setLevel(level===6?0:level+1);
 $('clear').onclick=()=>setLevel(0);
 function reset(){
  const v=new T.Vector3(.59,.545,.83).normalize().multiplyScalar(distance);
  camera.position.copy(controls.target).add(v);controls.update();dirty=true;
 }
 $('reset').onclick=reset;
 $('fullscreen').onclick=()=>{
   if(document.fullscreenElement)document.exitFullscreen();
   else if(stage.requestFullscreen)stage.requestFullscreen().catch(()=>document.body.classList.toggle('expanded'));
   else document.body.classList.toggle('expanded');
 };
 function resize(){
   const w=stage.clientWidth,h=stage.clientHeight;
   if(!w||!h)return;
   const ratio=Math.min(1.65,window.devicePixelRatio,Math.sqrt(1390000/(w*h)));
   camera.aspect=w/h;camera.updateProjectionMatrix();
   const width=Math.max(1,Math.floor(w*ratio)),height=Math.max(1,Math.floor(h*ratio));
   renderer.setSize(width,height,false);if(useBloom)composer.setSize(width,height);
   const old=distance;
   distance=Math.max(19.35,19.4/camera.aspect);
   controls.minDistance=7;controls.maxDistance=distance*1.55;
   if(first)reset();
   else camera.position.sub(target).multiplyScalar(distance/old).add(target);
   first=false;dirty=true;
 }
 new ResizeObserver(resize).observe(stage);resize();
 controls.addEventListener('change',()=>dirty=true);
 const advance=renderer.domElement;
 advance.addEventListener('webglcontextlost',e=>{e.preventDefault();$('fallback').hidden=false;});
 advance.addEventListener('webglcontextrestored',()=>{$('fallback').hidden=true;dirty=true;});
 function draw(ms){
   requestAnimationFrame(draw);
   if(document.hidden||ms-last<23)return;
   const dt=Math.min(.058,(ms-last)/1000);last=ms;time+=dt;
   controls.update(dt);
   if(reduced&&!dirty&&!auto&&time>1)return;
   dirty=false;
   for(let i=0;i<6;i++){
    const g=districts[i];
    at[i]=i<level?Math.min(1,at[i]+dt*1.42):Math.max(0,at[i]-dt*2.3);
    g.visible=at[i]>.003;g.scale.y=Math.max(.001,1-Math.pow(1-at[i],3));

   }
   const t=reduced?0:time;
   moveTrain(t);moveSpire(t);
   for(let i=0;i<cars.length;i++){
     const a=i*TAU/12+(i%2===0?.54:-.65)*t, r=i%2===0?4.23:4.39;
     cars[i].position.set(r*Math.sin(a),.07,r*Math.cos(a));cars[i].rotation.y=a;
   }
   skyRing.rotation.z=t*.77;
   flare.material.opacity=.44+Math.sin(t*2.3)*.12;
   const age=time-stamp;
   wave.visible=!reduced&&age>=0&&age<1.55;
   if(wave.visible){wave.scale.setScalar(1+age*3.35);wave.position.y=.12+(1-age/1.55)*2.9;wave.material.opacity=Math.max(0,1-age/1.55);}
   if(pulse){$('toast').classList.remove('show');void $('toast').offsetWidth;$('toast').classList.add('show');pulse=0;}
   stars.rotation.y=-t*.003;
   if(useBloom)composer.render();else renderer.render(scene,camera);
   if(!canvas.dataset.ready){canvas.dataset.ready='true';$('loading').hidden=true;}
 }
 requestAnimationFrame(draw);
}
try{init();}catch(e){$('fallback').hidden=false;$('loading').hidden=true;console.error(e);}
