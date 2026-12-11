import * as THREE from 'three'
import type { BasementRoomId } from './basement_original_scenes'

export type OriginalWindowSnow = {
 group: THREE.Group
 update: (elapsed:number,intensity:number)=>void
 dispose: ()=>void
}
const ROOMS=new Set<BasementRoomId>(['room','services','people','blog','showcase'])
export function createOutdoorTraffic(root:THREE.Object3D,reduced:MediaQueryList){
 const templates=root.children.filter(child=>/^Car_\d+$/.test(child.name))
 const group=new THREE.Group();group.name='SOYVERSE_ORIGINAL_OUTDOOR_TRAFFIC'
 type Lane={initial:[number,number,number],target:[number,number,number],rotationZ?:number,car:THREE.Object3D|null,frontWheel:THREE.Object3D|null,backWheel:THREE.Object3D|null,speed:number,nextStart:number,moving:boolean}
 const lanes:Lane[]=[
  {initial:[50,-.2,4],target:[-50,-.2,4],car:null,frontWheel:null,backWheel:null,speed:0,nextStart:0,moving:false},
  {initial:[-50,-.2,9],target:[50,-.2,9],rotationZ:-Math.PI/2,car:null,frontWheel:null,backWheel:null,speed:0,nextStart:0,moving:false}
 ]
 const spawn=(lane:Lane,elapsed:number)=>{if(!templates.length)return;lane.car?.removeFromParent();const template=templates[Math.min(Math.floor(Math.random()*templates.length),templates.length-1)];const car=template.clone(true);lane.car=car;lane.frontWheel=car.children[0]??null;lane.backWheel=car.children[1]??null;if(lane.rotationZ!==undefined)car.rotation.z=lane.rotationZ;lane.speed=Math.floor(30*Math.random()+50);lane.nextStart=elapsed+Number((5*Math.random()+5).toFixed(1));lane.moving=false;car.position.set(...lane.initial);group.add(car)}
 lanes.forEach(lane=>spawn(lane,0))
 return{group,count:templates.length,update(delta:number,elapsed:number,room:BasementRoomId){group.visible=ROOMS.has(room);if(!group.visible)return;for(const lane of lanes){if(!lane.car)continue;if(!lane.moving&&elapsed>=lane.nextStart)lane.moving=true;if(!lane.moving)continue;const direction=lane.target[0]>lane.initial[0]?1:-1;lane.car.position.x+=.277778*lane.speed*delta*direction;if(!reduced.matches){const wheelDelta=.277778*lane.speed*delta;lane.frontWheel&&(lane.frontWheel.rotation.x+=wheelDelta);lane.backWheel&&(lane.backWheel.rotation.x+=wheelDelta)}if(direction>0?lane.car.position.x>=lane.target[0]:lane.car.position.x<=lane.target[0])spawn(lane,elapsed)}}}
}
export function createOriginalWindowSnow():OriginalWindowSnow{
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64
 const context=canvas.getContext('2d')
 if(context){const gradient=context.createRadialGradient(32,32,0,32,32,28);gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.35,'rgba(255,255,255,.9)');gradient.addColorStop(1,'rgba(255,255,255,0)');context.fillStyle=gradient;context.fillRect(0,0,64,64)}
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
 const material=new THREE.PointsMaterial({color:0xf4f7ff,map:texture,size:.075,transparent:true,opacity:0,depthWrite:false,sizeAttenuation:true})
 const group=new THREE.Group();group.name='SOYVERSE_ORIGINAL_WINDOW_SNOW';group.visible=false
 const clouds:{points:THREE.Points,base:Float32Array,seeds:Float32Array,height:number}[]=[]
 const specs=[
  {center:[3,3,-2],size:[6,7,1.2],count:48},
  {center:[0,5,2],size:[10,10,1.5],count:72},
  {center:[1,5,5],size:[10,10,1.5],count:72},
  {center:[6.15,3.5,-5.18],size:[8.7,7,0.65],count:106},
  {center:[7.4,5.6,-31],size:[15,7,2],count:82},
  {center:[7.4,6,-36],size:[16,8,4],count:70}
 ] as const
 specs.forEach((spec,index)=>{
  const positions=new Float32Array(spec.count*3),base=new Float32Array(spec.count*3),seeds=new Float32Array(spec.count)
  for(let i=0;i<spec.count;i++){const offset=i*3;positions[offset]=base[offset]=spec.center[0]+(Math.random()-.5)*spec.size[0];positions[offset+1]=base[offset+1]=spec.center[1]+(Math.random()-.5)*spec.size[1];positions[offset+2]=base[offset+2]=spec.center[2]+(Math.random()-.5)*spec.size[2];seeds[i]=Math.random()}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3))
  const points=new THREE.Points(geometry,material);points.name='SOYVERSE_WINDOW_SNOW_'+(index+1);points.frustumCulled=false;group.add(points);clouds.push({points,base,seeds,height:spec.size[1]})
 })
 return{group,update(elapsed,intensity){group.visible=intensity>.001;material.opacity=.68*intensity;clouds.forEach((cloud,cloudIndex)=>{const attribute=cloud.points.geometry.getAttribute('position') as THREE.BufferAttribute;const positions=attribute.array as Float32Array;for(let i=0;i<cloud.seeds.length;i++){const offset=i*3,seed=cloud.seeds[i],fall=(elapsed*(.26+seed*.28)+seed*cloud.height)%cloud.height;positions[offset]=cloud.base[offset]+Math.sin(elapsed*(.28+seed*.32)+seed*20+cloudIndex)*(.07+seed*.1);positions[offset+1]=cloud.base[offset+1]+cloud.height*.5-fall;positions[offset+2]=cloud.base[offset+2]+Math.cos(elapsed*.2+seed*16)*.04}attribute.needsUpdate=true})},dispose(){clouds.forEach(cloud=>cloud.points.geometry.dispose());material.dispose();texture.dispose()}}
}
