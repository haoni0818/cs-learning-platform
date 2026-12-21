// Foliage is built once. Each spray is a small painted branch, not a billboard facing the camera.
import * as T from 'three';
const {sin,cos,sqrt,PI}=Math, TAU=2*PI,V=T.Vector3,C=T.Color;
function sprayTexture(rnd){
 const surface=document.createElement('canvas');surface.width=surface.height=256;
 const ctx=surface.getContext('2d');
 function leaf(x,y,len,angle,tint){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-len*.5,-len*.35,-len*.12,-len*.78,0,-len);ctx.bezierCurveTo(len*.08,-len*.85,len*.47,-len*.39,0,0);ctx.fill();
  ctx.fillStyle='rgba(255,255,225,.22)';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-len);ctx.bezierCurveTo(len*.08,-len*.85,len*.47,-len*.39,0,0);ctx.fill();ctx.restore();
 }
 for(let j=0;j<285;j++){
  const angle=rnd()*TAU,radius=sqrt(rnd())*98,x=128+radius*cos(angle),y=128+radius*sin(angle);
  leaf(x,y,14+22*rnd(),angle+PI*.5+(rnd()-.5)*2.8,'hsl(51 25% '+(60+rnd()*38)+'%)');
 }
 const tex=new T.CanvasTexture(surface);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 return tex;
}
export function grove(scene,rnd,sites,bank,edge,half,path,elevation,single=false){
 let verts=[],colors=[],normals=[],uv=[],indices=[];
 const trunks=new T.InstancedMesh(new T.CylinderGeometry(.51,1,1,8),new T.MeshStandardMaterial({roughness:1}),single?64:2900);
 const unit=new V(0,1,0),dummy=new T.Object3D();let stems=0;
 function branch(a,b,r){
  const dir=b.clone().sub(a);
  dummy.quaternion.setFromUnitVectors(unit,dir.clone().normalize());
  dummy.scale.set(r,dir.length()*1.06,r);
  dummy.position.copy(a).lerp(b,.5);dummy.updateMatrix();
  trunks.setMatrixAt(stems,dummy.matrix);trunks.setColorAt(stems++,new C('#72412c').lerp(new C('#be8259'),rnd()*.72));
 }
 function bunch(p,w,h,light,dark,far){
  const n=far?12:41;
  for(let i=0;i<n;i++){
   const a=i*2.4+.35*rnd(),s=(i+.5)/n*2-1,r=sqrt(1-s*s)*(.82+rnd()*.25);
   const nx=r*cos(a),nz=r*sin(a),tilt=.15+rnd()*.82;
   const size=(far?1.02:.59)*w*(.7+.38*rnd()),yaw=rnd()*TAU;
   const dx=size*cos(yaw),dz=size*sin(yaw),hi=size*sqrt(1-tilt*tilt);
   const m=verts.length/3;
   const shade=Math.min(1,Math.max(.02,.62+.36*s+.23*rnd()-.22*nx));
   const rgb=dark.clone().lerp(light,shade*shade);
   for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    verts.push(p.x+nx*w+u*dx+v*dz*tilt,p.y+s*h+v*hi,p.z+nz*w+u*dz-v*dx*tilt);
    const normal=new V(.61*nx+.27*u*cos(yaw),.86+.5*s,.61*nz-.2*u*sin(yaw)).normalize();
    normals.push(...normal.toArray());colors.push(...rgb.toArray());uv.push((1+u)/2,(1+v)/2);
   }
   indices.push(m,m+1,m+2,m,m+2,m+3);
  }
 }
 for(const [x,z,H,tint] of sites){
  const w=H*(.218+.097*rnd()),far=z<-9.5,origin=new V(x,elevation(x,z)-.06,z),pink=tint==='pink';
  const palette=pink?['#e67a97','#ffe1de']:tint?['#b9512a','#ffc066']:[
   ['#185b4d','#a5c957'],['#34704c','#bdd94b'],['#236455','#83b94e'],['#477537','#cadf69'],['#19524e','#72bc71']][Math.floor(rnd()*5)];
  const lo=new C(palette[0]),hi=new C(palette[1]);
  const center=origin.clone().add(new V((rnd()-.5)*H*.14,H*.38,0)),top=center.clone().add(new V((rnd()-.5)*w,.46*H,(rnd()-.5)*w));
  branch(origin,center,H*.053);branch(center,top,H*.035);
  const clusters=far?6:14;
  for(let i=0;i<clusters;i++){
   const a=i*2.399+sin(x),v=i/clusters,r=w*(.7+.48*rnd())*sqrt(1-v);
   const end=top.clone().add(new V(r*cos(a),H*(v*.425-.295+rnd()*.09),r*sin(a)));
   const base=center.clone().lerp(top,v*.7),mid=base.clone().lerp(end,.63);mid.y-=.055*H;
   branch(base,mid,H*.019);branch(mid,end,H*.013);
   bunch(end,(.41+rnd()*.275)*w,.12*H,hi,lo,far);
  }
 }
 trunks.count=stems;trunks.castShadow=trunks.receiveShadow=true;scene.add(trunks);
 for(let i=0;!single&&i<114;i++){
  const z=rnd()*12-8,x=rnd()*18-9;
  if(Math.abs(x)<5.1&&z>-4.25||Math.abs(x-bank(z))<half(z)+.32||Math.abs(x-path(z))<.82||Math.abs(z+.65)<.8)continue;
  bunch(new V(x,elevation(x,z)+.27,z),.27+rnd()*.48,.15+rnd()*.27,new C('#b7d251'),new C('#275f38'),false);
 }
 const geometry=new T.BufferGeometry();
 for(const [k,a,s] of [['position',verts,3],['normal',normals,3],['color',colors,3],['uv',uv,2]])geometry.setAttribute(k,new T.Float32BufferAttribute(a,s));
 geometry.setIndex(indices);
 const leafMat=new T.MeshLambertMaterial({emissive:0x101709,map:sprayTexture(rnd),side:T.DoubleSide,vertexColors:true,alphaTest:.36,shadowSide:T.DoubleSide});
 leafMat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('normal *= faceDirection;','');};
 const crowns=new T.Mesh(geometry,leafMat);crowns.castShadow=crowns.receiveShadow=true;scene.add(crowns);
 if(single)return;
 // Curved meadow blades with sunlit tips, clustered along stream and footpath.
 const pos=[],rgb=[],idx=[];
 for(let i=0;i<6550;i++){
  const z=rnd()*13-7,x=rnd()*16-8,dist=Math.abs(x-bank(z))-half(z),track=Math.min(Math.abs(x-path(z)),Math.abs(z+.65-.17*sin(x*.94)));
  if(dist<.08||track<.53||((track>1.3&&dist>.54)&&rnd()>.31))continue;
  const h=.048+rnd()*.095+(dist<.38?.16:0);
  const bottom=new C('#537832').lerp(new C('#90ac49'),rnd()),tip=new C('#d4df57').lerp(new C('#93bd3d'),rnd());
  for(let j=0;j<5;j++){
   let a=rnd()*TAU,r=rnd()*.074,v=h*(.38+rnd()*.91),d=.013+.01*rnd();
   const xx=x+r*cos(a),zz=z+r*sin(a),y=elevation(xx,zz)-.005,m=pos.length/3;
   pos.push(xx-d*cos(a),y,zz+d*sin(a),xx+d*cos(a),y,zz-d*sin(a),xx+v*.61*sin(a)+.03,y+v,zz+v*.63*cos(a));
   rgb.push(...bottom.toArray(),...bottom.toArray(),...tip.toArray());idx.push(m,m+1,m+2);
  }
 }
 const meadow=new T.BufferGeometry();meadow.setAttribute('position',new T.Float32BufferAttribute(pos,3));meadow.setAttribute('color',new T.Float32BufferAttribute(rgb,3));meadow.setIndex(idx);
 const blades=new T.Mesh(meadow,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));scene.add(blades);
}
