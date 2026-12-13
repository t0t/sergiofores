import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRealEnvironment } from './real-environment.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { createLocomotion, resetLocomotion, advanceLocomotion, observeLocomotion, stepSimulation, MAX_FRAME_TIME, WALK_SPEED, RUN_SPEED, angleDelta } from './locomotion.js';
import { createCar, CAR } from './vehicle.js';
import { findEntranceClimbTarget, createClimbMotion, advanceClimbMotion } from './climbing.js';
import { createEnvironment } from './environment.js';
import { MeshoptDecoder } from './vendor/meshoptimizer/meshopt_decoder.module.js';
import { createPostprocess } from './postproceso.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Web de Sergio Forés: los modelos y texturas cuelgan de este módulo, no de la página que lo carga.
const ASSETS=new URL('./assets/',import.meta.url).href;
// Web de Sergio Forés: versión de los datos (meta.version) en la dirección de lo que cambia, para que el navegador
// no sirva copias viejas del modelo, la luz o los módulos del estudio.
const VER=()=>meta?.version?'?v='+meta.version:'';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;
// Sombra del sol en dos capas: la 0 (cerca, nítida, sigue a Sergio) y la 1 (todo el solar, fija, pintada una vez).
// La luz 1 no alumbra (intensidad 0); solo presta su mapa donde la 0 no llega, con un fundido en el borde.
// Una tercera luz con sombra (la 2: el sol del norte de la web) usa su propio mapa, sin capas.
{
  const C=THREE.ShaderChunk,orig='directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  if(!C.lights_fragment_begin.includes(orig))console.warn('Sombras en dos capas: three ha cambiado, queda una sola capa');
  C.lights_fragment_begin=C.lights_fragment_begin.replace(orig,`#if ( NUM_DIR_LIGHT_SHADOWS >= 2 ) && defined( SHADOWMAP_TYPE_PCF )
		#if ( UNROLLED_LOOP_INDEX == 0 )
		directLight.color *= ( directLight.visible && receiveShadow ) ? sunCascadeShadow() : 1.0;
		#elif ( UNROLLED_LOOP_INDEX > 1 )
		${orig}
		#endif
		#else
		${orig}
		#endif`);
  C.shadowmap_pars_fragment+=`
#if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS >= 2 ) && defined( SHADOWMAP_TYPE_PCF )
float sunCascadeShadow(){
	vec3 c=vDirectionalShadowCoord[ 0 ].xyz/vDirectionalShadowCoord[ 0 ].w;
	vec2 e=min(c.xy,1.0-c.xy);
	float w=c.z<1.0?smoothstep(0.0,0.06,min(e.x,e.y)):0.0;
	float s=1.0;
	if(w>0.0)s=getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
	if(w<1.0)s=mix(getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ),s,w);
	return s;
}
#endif`;
}
const $ = id => document.getElementById(id);
const canvas = $('game');
// Con postproceso, el suavizado lo hace el búfer HDR (MSAA); ?nopost vuelve al render directo.
const wantPost=!/[?&]nopost\b/.test(location.search);const CALM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({canvas,antialias:!wantPost,powerPreference:'high-performance'});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('Se ha perdido la imagen. Recargando…',60000);});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();
scene.background=new THREE.Color('#b6d2d7');
scene.fog=new THREE.Fog('#b6d2d7',65,180);
// Con la pantalla de pie (teléfono en vertical) 62° de alto dejan 31° de ancho y no se ve por dónde se anda:
// se abre el campo vertical, hasta 90°, para conservar el horizontal que tiene una pantalla cuadrada.
const FOV=62,FOV_DE_PIE=90,fovFor=aspect=>aspect>=1?FOV:Math.min(FOV_DE_PIE,2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV/2))/aspect)));
const camera=new THREE.PerspectiveCamera(fovFor(innerWidth/innerHeight),innerWidth/innerHeight,.06,300);
const post=wantPost?createPostprocess(renderer,scene,camera):null;
let photographicEnvironment=null;
const ambientSky=new THREE.HemisphereLight('#d7edf7','#8e8f74',2);
scene.add(ambientSky);
const sun=new THREE.DirectionalLight('#fff1d2',3.3);
sun.position.set(-15,28,-20);sun.target.position.set(3,0,0);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-27,right:27,top:25,bottom:-25,near:1,far:90});
sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;
scene.add(sun,sun.target);
const sunFar=new THREE.DirectionalLight('#ffffff',0);sunFar.castShadow=true;sunFar.shadow.autoUpdate=false;scene.add(sunFar,sunFar.target);sunFar.shadow.needsUpdate=true;
let sunNorte=null;   // segundo sol de la web (configureNorthSun)
const floor=new THREE.Mesh(new THREE.CircleGeometry(180,96),new THREE.MeshStandardMaterial({color:'#a6ab8e',roughness:1}));
floor.rotation.x=-Math.PI/2;floor.position.y=-4.5;floor.receiveShadow=true;scene.add(floor);

let ready=false,playing=false,firstPerson=false,openHouse=false,avatar,mixer,idleAction,walkAction,runAction,airAction,climbAction,mantleAction,torso;
// Rest behaviour: standing still, Sergio looks around and later sits on the floor.
// Moving or jumping stands him up first; the camera stays free to look around meanwhile.
let lookAction,sitDownAction,sitAction,lookBlend=0,sitBlend=0;
const rest={state:'stand',timer:0,t:0,looks:0},REST={lookAfter:6,lookAgain:9,sitAfter:22,standUp:1.5,chairUp:1.4};
// Seats: sofas, chairs, armchairs and benches. E (or the touch button) sits Sergio on the nearest one;
// moving or E again stands him up where he was. The clip root is the seated pelvis (avatar_rest.py).
let eggDownAction=null,eggSitAction=null,eggInfo={seatHeightM:.57,startForwardM:.45},chairDownAction,chairSitAction,chairBlend=0,seat=null,seatNear=false,seatBoxCache=null;
let seatInfo={seatHeightM:.45,startForwardM:.45,backM:.2};
let loungeDownActions={},loungeLieAction=null,seatClips=null,loungeInfo={seatHeightM:.33,sideM:.58,hingeBehindM:.34,backDeg:35};
const seatMeshes=[],SEAT_NAME=/sofa|silla|sillon|sillón|butaca|banco|taburete|chair|stool|bench|puff|tumbona/,seatRay=new THREE.Raycaster();seatRay.firstHitOnly=true;
let yaw=Math.PI*.5,pitch=0,vy=0,grounded=false,elapsed=0,accumulator=0,gaitPhase=0,lastGaitDistance=0,cameraDistance=3.15;
let climbMotion=null,climbView=null,climbBlend=0,jumpArmed=0,climbCooldown=0;
const EYE_HEIGHT=1.64;
const motion=createLocomotion();
const leanRotation=new THREE.Quaternion(),leanBasis=new THREE.Quaternion(),leanInverse=new THREE.Quaternion(),avatarWorldRotation=new THREE.Quaternion();
const previousTorsoLean=new THREE.Quaternion();let torsoLeanApplied=false;
const player=new THREE.Vector3(11,0,1.3),camTarget=new THREE.Vector3();
const windowLeaves=[],movables=[],mirrors=[];
const keys={},viewFaders=[],colliders=[],groundColliders=[],cameraColliders=[],climbWalls=[],climbTops=[],roofs=[],doors=[],water=[],mapMeshes=[];
let POIS=[],meta={},mapSegments=[],visited=new Set(),lastPlace='';
const ray=new THREE.Raycaster(),groundRay=new THREE.Raycaster();ray.firstHitOnly=true;groundRay.firstHitOnly=false;
const downward=new THREE.Vector3(0,-1,0),radius=.28,stepHeight=.29,SHIN_RADIUS=.16;   // radius: half the shoulder width (Sergio, 05/12: he sank into the walls at .23)
let drag=null,touchMove={x:0,y:0},toastTimeout,frame=0,lastHUD=0,lastFrame=performance.now();
let lastSafeGround=null,unsupportedTime=0;
let car=null,driving=false,carNear=false,carShadowAt=null,carReverseView=false;   // the garage Tesla (vehicle.js)
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const b2t=p=>V(p[0],p[2],-p[1]);

function toast(text,ms=2800){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('visible'),ms);}
// Broadphase (Sergio, 10/12/2026: «va muy lento el juego»): about 1.800 colliders and some 200 rays per step,
// each ray tested every mesh in the scene, 20–28 ms a step. A ray that stays within BROAD_R of the last refresh
// point tests only what lies there; doors, sliding leaves, chairs and the car are always in.
const BROAD_R=10,broad={at:V(1e9,0,0),lists:new Map(),boxes:new WeakMap(),dynamic:new Set()};
function broadBox(m){let b=broad.boxes.get(m);if(!b){m.updateWorldMatrix(true,false);b=new THREE.Box3().setFromObject(m);broad.boxes.set(m,b);}return b;}
function nearObjects(list,origin,far){
  if(list!==colliders&&list!==cameraColliders)return list;
  if(player.distanceToSquared(broad.at)>2.25){
    broad.at.copy(player);broad.lists.clear();const sphere=new THREE.Sphere(broad.at.clone(),BROAD_R+1.5);
    for(const l of [colliders,cameraColliders])broad.lists.set(l,l.filter(m=>broad.dynamic.has(m)||broadBox(m).intersectsSphere(sphere)));
  }
  return origin.distanceTo(broad.at)+far<=BROAD_R?broad.lists.get(list):list;
}
function setupBroadphase(){
  broad.dynamic=new Set([...doors.map(d=>d.mesh),...windowLeaves.map(l=>l.mesh),...movables.flatMap(u=>u.meshes),...(car?car.own:[])]);
  broad.at.set(1e9,0,0);
}
// Then each ray keeps only what its own segment's box touches (a cached world box per static piece).
const segBox=new THREE.Box3(),segEnd=V(),segList=[];
function hitsAt(origin,dir,far,objects=colliders){
  ray.set(origin,dir);ray.near=0;ray.far=far;let list=nearObjects(objects,origin,far);
  if(Number.isFinite(far)&&(list===broad.lists.get(colliders)||list===broad.lists.get(cameraColliders)||list===colliders||list===cameraColliders)){
    segBox.makeEmpty().expandByPoint(origin).expandByPoint(segEnd.copy(origin).addScaledVector(dir,far)).expandByScalar(.02);segList.length=0;
    for(const m of list)if(broad.dynamic.has(m)||broadBox(m).intersectsBox(segBox))segList.push(m);list=segList;
  }
  return ray.intersectObjects(list,false).filter(h=>!h.object.userData.doorOpen);
}
// Plan holes cut at load (meta.planHoles): a rectangle in Blender XY removed from a flat piece, with every vertex
// attribute (normals, UVs, light-map UVs) interpolated along the cut. For pieces whose hole in the .blend lags behind.
function cutPlanHoles(root){
  for(const spec of meta.planHoles??[]){
    const [x0,y0,x1,y1]=spec.rectBlenderXY,zmin=-y1,zmax=-y0;   // Blender XY → three.js XZ
    root.traverse(m=>{
      if(!m.isMesh||!matchesSourceName(m,spec.object))return;
      m.updateWorldMatrix(true,false);const inv=m.matrixWorld.clone().invert(),src=m.geometry,names=Object.keys(src.attributes);
      const index=src.index,count=index?index.count:src.attributes.position.count,out={};for(const k of names)out[k]=[];
      const w=new THREE.Vector3(),vert=i=>{const v={};for(const k of names){const at=src.attributes[k];v[k]=[];for(let c=0;c<at.itemSize;c++)v[k].push(at.getComponent(i,c));}w.fromBufferAttribute(src.attributes.position,i).applyMatrix4(m.matrixWorld);v.x=w.x;v.z=w.z;return v;};
      const lerp=(a,b,t)=>{const v={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};for(const k of names)v[k]=a[k].map((x,c)=>x+(b[k][c]-x)*t);return v;};
      const split=(poly,key,cut,keepBelow)=>{const keep=[],rest=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=a[key]-cut,db=b[key]-cut;
        (da<0?keep:rest).push(a);if(da*db<0){const v=lerp(a,b,da/(da-db));keep.push(v);rest.push(v);}}
        return keepBelow?[keep,rest]:[rest,keep];};
      const emit=poly=>{for(let i=1;i+1<poly.length;i++)for(const v of [poly[0],poly[i],poly[i+1]])for(const k of names)out[k].push(...v[k]);};
      let removed=0;
      for(let t=0;t<count;t+=3){
        let poly=[0,1,2].map(j=>vert(index?index.getX(t+j):t+j));
        const xs=poly.map(v=>v.x),zs=poly.map(v=>v.z);
        if(Math.max(...xs)<=x0||Math.min(...xs)>=x1||Math.max(...zs)<=zmin||Math.min(...zs)>=zmax){emit(poly);continue;}
        let keep;removed++;
        [keep,poly]=split(poly,'x',x0,true);if(keep.length>2)emit(keep);if(poly.length<3)continue;
        [keep,poly]=split(poly,'x',x1,false);if(keep.length>2)emit(keep);if(poly.length<3)continue;
        [keep,poly]=split(poly,'z',zmin,true);if(keep.length>2)emit(keep);if(poly.length<3)continue;
        [keep,poly]=split(poly,'z',zmax,false);if(keep.length>2)emit(keep);
      }
      if(!removed)return;
      const g=new THREE.BufferGeometry();for(const k of names){const at=src.attributes[k];g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(out[k]),at.itemSize,at.normalized));}
      g.computeBoundingBox();g.computeBoundingSphere();if(src.boundsTree)g.computeBoundsTree({indirect:true});m.geometry=g;
    });
  }
}
// Scattered vegetation (Geometry Nodes instances: meadows, wheat, canes, the garage creeper) comes out of Blender
// as 1.900 meshes, one draw call each. Static and never touched, so each meadow is merged into one mesh per
// material. Anything the game moves, fades or collides with stays apart.
// Web de Sergio Forés: brisa en las plantas. Cada hoja se mueve unos milímetros (meta.windM) con su propio compás y
// con rachas que cruzan el patio; lo que está a ras de la base de su pieza (tronco, maceta) no se mueve: el peso
// de cada vértice es su altura sobre el punto más bajo de su malla, hasta WIND_RISE. Con «reducir movimiento», nada.
const windTime={value:0},windGeoms=new WeakSet(),windMats=new WeakSet(),WIND_RISE=.4;
function addWind(m,materials){
  const g=m.geometry,p=g?.attributes.position;if(!p||m.isSkinnedMesh)return;
  if(!windGeoms.has(g)){
    windGeoms.add(g);m.updateWorldMatrix(true,false);
    const e=m.matrixWorld.elements,n=p.count,h=new Float32Array(n),w=new Uint8Array(n);let lo=Infinity;
    for(let i=0;i<n;i++){h[i]=e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i);if(h[i]<lo)lo=h[i];}
    for(let i=0;i<n;i++)w[i]=Math.min(255,(h[i]-lo)/WIND_RISE*255);
    g.setAttribute('wind',new THREE.BufferAttribute(w,1,true));
  }
  const amp=(meta.windM??.006).toFixed(4);
  for(const mt of materials){
    if(windMats.has(mt))continue;windMats.add(mt);
    const previous=mt.onBeforeCompile,key=mt.customProgramCacheKey?.()??'';
    mt.onBeforeCompile=(sh,r)=>{previous?.call(mt,sh,r);sh.uniforms.windTime=windTime;
      sh.vertexShader='attribute float wind;uniform float windTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;float ph=wp.x*2.1+wp.z*1.7+wp.y*1.3,gust=.4+.6*(.5+.5*sin(windTime*.4+wp.x*.23+wp.z*.19));
      transformed+=vec3(sin(windTime*1.7+ph),sin(windTime*2.3+ph*1.3)*.35,cos(windTime*1.4+ph*.8))*(wind*gust*${amp}/length(modelMatrix[0].xyz));}`);};
    mt.customProgramCacheKey=()=>'wind|'+key;mt.needsUpdate=true;
  }
}
function mergeScatteredPlants(){
  const busy=new Set([...colliders,...cameraColliders,...groundColliders,...climbTops,...viewFaders,...roofs,...water,...mapMeshes,...broad.dynamic]);
  const groups=new Map();
  scene.traverse(m=>{
    if(!m.isMesh||!/^GN_Instance/.test(m.name)||busy.has(m)||!m.visible||Array.isArray(m.material)||m.isSkinnedMesh||m.morphTargetInfluences)return;
    const g=m.geometry,key=[m.parent.uuid,m.material.uuid,Object.keys(g.attributes).sort().join(),m.castShadow,m.receiveShadow].join('|');
    let e=groups.get(key);if(!e)groups.set(key,e={parent:m.parent,material:m.material,list:[]});e.list.push(m);
  });
  let before=0,after=0;
  for(const e of groups.values()){
    if(e.list.length<2)continue;
    e.parent.updateWorldMatrix(true,true);const inv=e.parent.matrixWorld.clone().invert();
    const geoms=e.list.map(m=>{
      let g=m.geometry.clone();if(!g.index){const n=g.attributes.position.count,idx=new (n>65535?Uint32Array:Uint16Array)(n);for(let i=0;i<n;i++)idx[i]=i;g.setIndex(new THREE.BufferAttribute(idx,1));}
      const mat=inv.clone().multiply(m.matrixWorld);g.applyMatrix4(mat);
      if(mat.determinant()<0){const I=g.index.array;for(let i=0;i<I.length;i+=3){const t=I[i+1];I[i+1]=I[i+2];I[i+2]=t;}}
      for(const k of Object.keys(g.morphAttributes))delete g.morphAttributes[k];return g;
    });
    const merged=mergeGeometries(geoms,false);if(!merged)continue;
    const mesh=new THREE.Mesh(merged,e.material);mesh.name='GN_merged_'+e.parent.name;mesh.castShadow=e.list[0].castShadow;mesh.receiveShadow=e.list[0].receiveShadow;
    mesh.userData.sourceName=e.parent.userData?.name??e.parent.name;e.parent.add(mesh);
    for(const m of e.list)m.removeFromParent();before+=e.list.length;after++;
  }
  return {before,after};
}
// Small pieces (cups, books, handles, under 25 cm): no shadow, and hidden beyond a distance that grows with their
// size. With them, 4.300 meshes cast shadows and each frame drew 5.000–10.000 calls.
const smallPieces=[];let smallTimer=0;
function setupSmallPieces(){
  const keep=new Set();avatar?.traverse(o=>keep.add(o));if(car)for(const m of car.own)keep.add(m);for(const m of roofs)keep.add(m);for(const d of doors)keep.add(d.mesh);for(const M of mirrors)keep.add(M.mesh);
  const sphere=new THREE.Sphere(),scale=V();
  scene.traverse(m=>{
    if(!m.isMesh||keep.has(m)||!m.visible||m.isSkinnedMesh||!m.geometry)return;
    if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
    sphere.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);if(sphere.radius>=.25)return;
    m.castShadow=false;smallPieces.push({mesh:m,centre:sphere.center.clone(),far:14+sphere.radius*90});
  });
}
function cullSmallPieces(dt){
  smallTimer-=dt;if(smallTimer>0)return;smallTimer=.25;
  const c=camera.position;for(const p of smallPieces)p.mesh.visible=p.centre.distanceToSquared(c)<p.far*p.far;
}
// Static batching for drawing (11/12): each frame drew ~1.900 meshes, plus ~1.400 again into the sun's near shadow,
// one call each. Everything that never moves, fades or toggles is redrawn as one mesh per material, shadow flags
// and 12 m cell (so frustum culling still works). The originals stay in the scene as they were (visible, same
// geometry and BVH) for rays, seats and names; only their material becomes an invisible stand-in with the same
// side, so three skips them when drawing while raycasts still see the right faces. Small pieces are merged per
// cell too and the cell keeps their distance culling.
const STATIC_CELL=12,hiddenStandIns=new Map();let staticDraw=null;
function hiddenStandIn(side){let h=hiddenStandIns.get(side);if(!h){h=new THREE.MeshBasicMaterial({visible:false,side});h.name='game_dibujo_fundido';hiddenStandIns.set(side,h);}return h;}
function floatCopy(at){const n=at.count,s=at.itemSize,a=new Float32Array(n*s);for(let i=0;i<n;i++)for(let c=0;c<s;c++)a[i*s+c]=at.getComponent(i,c);return new THREE.BufferAttribute(a,s);}
function mergeStaticForDraw(root){
  const t0=performance.now(),keep=new Set([...roofs,...doors.map(d=>d.mesh),...water,...viewFaders,...mirrors.map(M=>M.mesh),...louvres.map(L=>L.mesh),...windowLeaves.map(l=>l.mesh),...movables.flatMap(u=>u.meshes),...broad.dynamic]);
  avatar?.traverse(o=>keep.add(o));if(car)for(const m of car.own)keep.add(m);
  const small=new Map(smallPieces.map(p=>[p.mesh,p])),groups=new Map(),box=new THREE.Box3(),centre=V();
  root.updateMatrixWorld(true);
  root.traverse(m=>{
    if(!m.isMesh||m.isInstancedMesh||m.isSkinnedMesh||keep.has(m)||!m.visible||!m.geometry?.attributes.position||Array.isArray(m.material)||!m.material?.visible)return;
    if(m.morphTargetInfluences||Object.keys(m.geometry.morphAttributes).length||m.material.transparent||m.material.transmission>0)return;
    for(let o=m;o;o=o.parent)if(!o.visible)return;
    box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
    const g=m.geometry,attrs=Object.keys(g.attributes).sort().map(k=>k+g.attributes[k].itemSize).join(),sp=small.get(m);
    const key=[m.material.uuid,attrs,m.castShadow,m.receiveShadow,!!sp,Math.floor(centre.x/STATIC_CELL),Math.floor(centre.z/STATIC_CELL)].join('|');
    let e=groups.get(key);if(!e)groups.set(key,e={material:m.material,list:[],small:[]});e.list.push(m);if(sp)e.small.push(sp);
  });
  let before=0,after=0;const smallCells=[];
  for(const e of groups.values()){
    if(e.list.length<2)continue;
    const geoms=e.list.map(m=>{
      const src=m.geometry,g=new THREE.BufferGeometry();
      for(const k of Object.keys(src.attributes))g.setAttribute(k,floatCopy(src.attributes[k]));
      const n=src.attributes.position.count;let idx;
      if(src.index){idx=new Uint32Array(src.index.count);for(let i=0;i<idx.length;i++)idx[i]=src.index.getX(i);}else{idx=new Uint32Array(n);for(let i=0;i<n;i++)idx[i]=i;}
      if(m.matrixWorld.determinant()<0)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}
      g.setIndex(new THREE.BufferAttribute(idx,1));g.applyMatrix4(m.matrixWorld);return g;
    });
    const merged=mergeGeometries(geoms,false);if(!merged)continue;
    merged.computeBoundingBox();merged.computeBoundingSphere();
    const mesh=new THREE.Mesh(merged,e.material);mesh.name='game_dibujo_fundido';mesh.castShadow=e.list[0].castShadow;mesh.receiveShadow=e.list[0].receiveShadow;
    mesh.matrixAutoUpdate=false;mesh.updateMatrixWorld(true);root.add(mesh);
    for(const m of e.list){m.material=hiddenStandIn(m.material.side);m.castShadow=false;}
    if(e.small.length){
      const c=merged.boundingSphere.center.clone();let far=0;for(const p of e.small)far=Math.max(far,p.far+p.centre.distanceTo(c));
      for(const p of e.small){p.mesh.visible=true;const i=smallPieces.indexOf(p);if(i>=0)smallPieces.splice(i,1);}
      smallCells.push({mesh,centre:c,far});
    }
    before+=e.list.length;after++;
  }
  smallPieces.push(...smallCells);
  return {before,after,ms:Math.round(performance.now()-t0)};
}
const headRay=new THREE.Raycaster(),upward=new THREE.Vector3(0,1,0);
// Web de Sergio Forés (11/12/2026): «Sergio NO puede moverse más allá de la zona del estudio, chill y techo» y
// «no debe poder caminar más allá de la zona sur del techo». meta.confinamiento, en metros de Blender:
//   suelo: zonas pisables abajo (patio y estudio); cada una, un rectángulo y, si la lleva, una diagonal que la
//          recorta por el norte (y ≤ a + b·x: la fachada del salón);
//   cubierta: lo pisable arriba (la franja sur), en una o varias zonas · hueco: el aire sobre el patio, por donde se sube y se baja; lleva
//          la misma diagonal, porque la cubierta del salón vuela sobre ese triángulo y no se pisa.
// El borde es una pared invisible, también en el aire: un paso que saldría de lo permitido no se da.
function allowedAt(x,y,h){
  const K=meta.confinamiento,en=z=>x>=z.rect[0]&&x<=z.rect[2]&&y>=z.rect[1]&&y<=z.rect[3]&&(!z.diagonal||y<=z.diagonal[0]+z.diagonal[1]*x);
  return h>=K.alturaCubierta?[].concat(K.cubierta).some(en)||en(K.hueco):K.suelo.some(en);
}
function confine(old){
  if(!meta.confinamiento||allowedAt(player.x,-player.z,player.y))return false;
  if(old&&allowedAt(old.x,-old.z,old.y)){
    // Se intenta conservar el avance en un eje (deslizar a lo largo del borde); si no, no se mueve.
    if(allowedAt(player.x,-old.z,player.y)){player.z=old.z;return false;}
    if(allowedAt(old.x,-player.z,player.y)){player.x=old.x;return false;}
    if(allowedAt(old.x,-old.z,player.y)){player.x=old.x;player.z=old.z;return false;}
  }
  recoverSafeGround();return true;
}
function floorAt(p,reach=12){
  groundRay.set(V(p.x,p.y+stepHeight+.04,p.z),downward);groundRay.near=0;groundRay.far=reach;
  const hits=groundRay.intersectObjects(groundColliders,false).filter(hit=>!hit.object.userData.doorOpen);
  for(const hit of hits){
    if(!hit.face)continue;
    const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
    // The exported terrain has reversed triangle winding in several patches.
    // These explicitly classified ground meshes support from either side.
    const minUp=hit.object.userData.walkableTerrain?.2:.55;
    if(Math.abs(normal.y)>minUp)return hit.point.y;
  }
  return null;
}
function recoverSafeGround(){
  if(!lastSafeGround){spawn(POIS[0],true);return;}
  player.copy(lastSafeGround);vy=0;grounded=true;unsupportedTime=0;
  climbMotion=climbView=null;climbBlend=0;jumpArmed=0;climbCooldown=.6;
  resetLocomotion(motion,yaw);gaitPhase=0;lastGaitDistance=0;accumulator=0;
  if(avatar)avatar.position.copy(player);
  updateCamera(.1,true);toast('De vuelta a suelo firme');
}
function canStand(p){for(let i=0;i<8;i++){const a=i*Math.PI/4;const d=V(Math.cos(a),0,Math.sin(a));for(const h of [.65,1.35])if(hitsAt(V(p.x,p.y+h,p.z),d,radius+.025).length)return false;}return true;}
function spawn(poi,silent=false){
  const target=poi.three?V(...poi.three):b2t(poi.pos);
  let chosen=null;
  for(const distance of [0,.3,.6,.9,1.2,1.6,2]){for(let j=0;j<(distance?16:1);j++){
    const p=target.clone().add(V(Math.cos(j*Math.PI/8)*distance,0,Math.sin(j*Math.PI/8)*distance));
    const ground=floorAt(p,1.4);if(ground===null||Math.abs(ground-target.y)>.8)continue;p.y=ground+.015;
    if(canStand(p)){chosen=p;break;}
  }if(chosen)break;}
  driving=false;player.copy(chosen??target);vy=0;grounded=true;unsupportedTime=0;rest.state="stand";rest.timer=0;rest.looks=0;seat=null;
  if(chosen)lastSafeGround=chosen.clone();
  yaw=poi.yaw??Math.PI*.5;pitch=0;
  if(poi.look){const d=b2t(poi.look).sub(player);yaw=Math.atan2(-d.x,-d.z);}
  resetLocomotion(motion,yaw);gaitPhase=0;lastGaitDistance=0;accumulator=0;
  climbMotion=climbView=null;climbBlend=0;jumpArmed=0;climbCooldown=0;
  if(avatar){avatar.position.copy(player);avatar.rotation.y=yaw;}
  updateCamera(.1,true);if(!silent)toast(poi.name);
}
// Thin horizontal pieces (worktop slab, stool seats, shelves) fall between the horizontal rays: Sergio walked
// half into the kitchen island (Sergio, 10/12: «sigue hundiéndose o semiatravesando objetos duros»). Rays down
// the body's outline, from above the head to knee height, find anything that would sit inside him.
// The top stops at 1,65 m: under a lower beam he ducks, as a person would. The basement door's lintel is 1,71 m
// above the stair's second step (Sergio, 10/12: «no puedo entrar al sótano»).
const BODY_RING=[...Array(12)].map((_,i)=>V(Math.cos(i*Math.PI/6),0,Math.sin(i*Math.PI/6))),bodyTop=1.65,bodyKnee=.45;
function bodyIntrusion(p){
  const push=V();let hits=0;
  for(const d of BODY_RING)for(const r of [radius*.55,radius*.95]){
    if(hitsAt(V(p.x+d.x*r,p.y+bodyTop,p.z+d.z*r),downward,bodyTop-bodyKnee).length){push.sub(d);hits++;break;}
  }
  return hits?push:null;
}
function slideMove(delta){
  // Sweep in small substeps and slide along the real mesh surface.
  const count=Math.max(1,Math.ceil(delta.length()/.08));const part=delta.clone().divideScalar(count);
  for(let n=0;n<count;n++){
    const before=player.clone();let remaining=part.clone();
    for(let iteration=0;iteration<3;iteration++){
      const length=remaining.length();if(length<.0001)break;const dir=remaining.clone().divideScalar(length);
      // At shin height the body is narrower than the shoulders: on the basement stair (23 cm treads) the shoulder
      // radius met the next riser before a foot could land on the step (Sergio, 10/12).
      let nearest=null,nearestR=radius;
      for(const h of [.36,.65,.76,1.05,1.42]){
        const r=h<.5?SHIN_RADIUS:radius,hit=hitsAt(V(player.x,player.y+h,player.z),dir,length+radius)[0];
        if(hit&&(!nearest||hit.distance-r<nearest.distance-nearestR)){nearest=hit;nearestR=r;}
      }
      if(!nearest){player.add(remaining);break;}
      const normal=nearest.face.normal.clone().transformDirection(nearest.object.matrixWorld);normal.y=0;
      // The clearance is the radius measured across the wall, not along the step: at a glancing angle a ray
      // along the step reaches the wall far ahead while the body's side is already inside it.
      const facing=normal.lengthSq()<.001?1:Math.max(.15,Math.abs(dir.dot(normal.normalize())));
      const allowed=Math.max(0,nearest.distance-(nearestR+.006)/facing);player.addScaledVector(dir,allowed);
      remaining.addScaledVector(dir,-allowed);
      if(normal.lengthSq()<.001)break;if(normal.dot(dir)>0)normal.negate();
      remaining.addScaledVector(normal,-Math.min(0,remaining.dot(normal)));
    }
    // A substep that puts a slab or a seat inside the body is undone; it slides along whatever axis stays free.
    if(!seat&&bodyIntrusion(player)&&!bodyIntrusion(before)){
      const moved=player.clone().sub(before);player.copy(before);
      for(const axis of [V(moved.x,0,0),V(0,0,moved.z)])if(axis.lengthSq()>1e-8){player.add(axis);if(bodyIntrusion(player))player.sub(axis);}
    }
  }
}
// After each move, push the body out of any wall it still overlaps (sideways contact, a door closing on him,
// a leaf sliding back): rays all round at hip, chest and head height, out along the wall's horizontal normal.
function depenetrate(){
  for(let pass=0;pass<3;pass++){
    let best=null,bestDepth=.002;
    for(let i=0;i<12;i++){const a=i*Math.PI/6,dir=V(Math.cos(a),0,Math.sin(a));
      for(const h of [.5,.95,1.42]){
        const hit=hitsAt(V(player.x,player.y+h,player.z),dir,radius)[0];if(!hit||!hit.face)continue;
        const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);if(Math.abs(n.y)>.7)continue;
        n.y=0;n.normalize();if(n.dot(dir)>0)n.negate();
        const depth=radius-hit.distance*Math.abs(dir.dot(n));   // overlap measured across the wall
        if(depth>bestDepth){bestDepth=depth;best=n;}
      }}
    if(!best)break;player.addScaledVector(best,Math.min(bestDepth,.08));
  }
  // Out from under a slab he is already inside (spawned, pushed by a door): step away from the side it is on.
  if(!seat)for(let pass=0;pass<4;pass++){const out=bodyIntrusion(player);if(!out||out.lengthSq()<1e-6)break;out.normalize();player.addScaledVector(out,.04);}
}
// Patio windows as sliding leaves (Sergio, 05/12: «los ventanales del patio deben ser correderos y correrse para
// abrirse cuando pase el personaje»). Each pane in the .blend is one sheet of glass from jamb to jamb; here it is
// split into leaves of about meta.slidingWindows.leaf metres on two alternating tracks. A leaf near Sergio slides
// over its neighbour and stops blocking once a body-wide gap is open; it slides back when he has gone.
const SLIDING_WINDOWS={names:[   // corredera_patio_4 pivots (meta.swingDoors; Sergio, 06/12)
  
  'hoja_corredera_dormitorio_patio','ventanal_dormitorio_norte','ventanal_dormitorio_sur',
  'ventanal_dormitorio_principal','ventanal_estudio_noelia_esquina_este','ventanal_estudio_noelia_esquina_norte',
  'ventanal_estudio_oeste_patio'],leaf:1.4,near:1.25,speed:1.6,track:.03};
function setupSlidingWindows(root){
  const spec={...SLIDING_WINDOWS,...(meta.slidingWindows??{})},panes=[];
  root.updateMatrixWorld(true);
  root.traverse(m=>{if(m.isMesh&&spec.names.some(n=>matchesSourceName(m,n)))panes.push(m);});
  const patio=V();for(const m of panes)patio.add(new THREE.Box3().setFromObject(m).getCenter(V()));patio.divideScalar(Math.max(1,panes.length));
  for(const m of panes){
    const p=m.geometry.attributes.position,pts=[];for(let i=0;i<p.count;i++)pts.push(V().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));
    let a=pts[0],b=pts[0],best=0;for(const x of pts)for(const y of pts){const d=Math.hypot(x.x-y.x,x.z-y.z);if(d>best){best=d;a=x;b=y;}}
    const u=V(b.x-a.x,0,b.z-a.z).normalize(),n=V(-u.z,0,u.x);
    let s0=Infinity,s1=-Infinity,t0=Infinity,t1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const q of pts){const s=q.x*u.x+q.z*u.z,t=q.x*n.x+q.z*n.z;s0=Math.min(s0,s);s1=Math.max(s1,s);t0=Math.min(t0,t);t1=Math.max(t1,t);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
    const L=s1-s0,count=L<1.5?1:Math.max(2,Math.round(L/spec.leaf)),w=L/count,depth=Math.max(t1-t0,.012),tm=(t0+t1)/2;
    // A single leaf slides towards the patio's middle (the side the next pane is on), never into the corner.
    const lone=(patio.x*u.x+patio.z*u.z)>(s0+s1)/2?1:-1;
    m.visible=false;
    for(let k=0;k<count;k++){
      const sc=s0+(k+.5)*w,track=k%2?spec.track:0,c=u.clone().multiplyScalar(sc).addScaledVector(n,tm+track);c.y=(y0+y1)/2;
      const g=new THREE.BoxGeometry(w-.006,y1-y0,depth);g.computeBoundsTree?.();
      const leaf=new THREE.Mesh(g,m.material);leaf.name=m.name+'_hoja_'+(k+1);leaf.userData.sourceName=m.userData.sourceName??m.name;
      leaf.position.copy(c);leaf.rotation.y=Math.atan2(-u.z,u.x);leaf.castShadow=false;leaf.receiveShadow=true;
      scene.add(leaf);leaf.updateMatrixWorld(true);colliders.push(leaf);   // world coordinates
      const dir=count===1?lone:(k<count-1?1:-1);
      windowLeaves.push({mesh:leaf,home:c.clone(),axis:u.clone().multiplyScalar(dir),open:count===1?w*.9:w*.94,u,s0:sc-w/2,s1:sc+w/2,tn:tm,travel:0,speed:spec.speed,near:spec.near});
    }
  }
}
function updateWindowLeaves(dt){
  for(const L of windowLeaves){
    // Distance from Sergio to the leaf's own span, in plan.
    const s=player.x*L.u.x+player.z*L.u.z,t=player.x*-L.u.z+player.z*L.u.x;
    const ds=Math.max(0,L.s0-s,s-L.s1),dist=Math.hypot(ds,t-L.tn);
    const target=dist<L.near?L.open:0;
    if(L.travel!==target){
      L.travel=target>L.travel?Math.min(target,L.travel+L.speed*dt):Math.max(target,L.travel-L.speed*dt);
      L.mesh.position.copy(L.home).addScaledVector(L.axis,L.travel);L.mesh.updateMatrixWorld(true);
    }
    L.mesh.userData.doorOpen=L.travel>Math.min(.62,L.open*.6);
  }
}
// Mosquiteras: black perforated sheet (Sergio, 05/12: «deben ser perforadas y de color negro»). The .blend draws the
// holes procedurally (4,2 mm every 6 mm); here a small tiling alpha map does it, with UVs laid flat on the sheet in
// metres, so it reads as perforated up close and as a dark veil from afar (mipmaps average the holes).
function perforateScreens(root){
  const pitch=meta.screenPerforation?.pitch??.006,hole=meta.screenPerforation?.hole??.7;
  let map=null;
  root.traverse(m=>{
    if(!m.isMesh)return;const mats=Array.isArray(m.material)?m.material:[m.material];
    if(!mats.every(x=>/mosquitera/i.test(x.name)))return;
    if(!map){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,64,64);
      g.fillStyle='#000';g.beginPath();g.arc(32,32,32*hole,0,Math.PI*2);g.fill();
      map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;}
    const geo=m.geometry.clone(),pos=geo.attributes.position;m.updateMatrixWorld(true);
    const nrm=new THREE.Vector3(),a=V(),b=V(),c3=V();
    a.fromBufferAttribute(pos,0).applyMatrix4(m.matrixWorld);b.fromBufferAttribute(pos,1).applyMatrix4(m.matrixWorld);c3.fromBufferAttribute(pos,2).applyMatrix4(m.matrixWorld);
    nrm.subVectors(b,a).cross(V().subVectors(c3,a));nrm.y=0;if(nrm.lengthSq()<1e-9)nrm.set(0,0,1);nrm.normalize();
    const u=V(-nrm.z,0,nrm.x),uv=new Float32Array(pos.count*2),w=V();
    for(let i=0;i<pos.count;i++){w.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);uv[2*i]=w.dot(u)/pitch;uv[2*i+1]=w.y/pitch;}
    geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.computeBoundsTree?.();m.geometry=geo;
    const mat=new THREE.MeshStandardMaterial({name:mats[0].name,color:0x050505,roughness:.55,metalness:.4,alphaMap:map,transparent:true,depthWrite:false,side:THREE.DoubleSide});
    m.material=mat;m.castShadow=false;
  });
}
// Chairs and stools Sergio pushes as he walks into them (Sergio, 05/12: «haz que el personaje pueda mover sillas,
// taburetes»). One unit per chair (its meshes move together), a plan circle for contact, and walls, furniture and
// other chairs stop it: they are found with the same colliders Sergio walks against.
const MOVABLE=/(?:^|\s)(?:game_)?(?:silla|dining_chair|taburete|chair|stool)/;
function setupMovables(root){
  const units=new Map();root.updateMatrixWorld(true);
  root.traverse(m=>{
    if(!m.isMesh||!m.visible||!MOVABLE.test(meshName(m).toLowerCase()))return;
    const own=MOVABLE.test((m.parent?.name??'').toLowerCase())&&m.parent!==root?m.parent:null;
    const key=own??(m.parent?.uuid+'|'+m.name.replace(/_\d$/,''));
    if(!units.has(key))units.set(key,{meshes:[]});units.get(key).meshes.push(m);
  });
  for(const u of units.values()){
    const box=new THREE.Box3();for(const m of u.meshes)box.expandByObject(m);
    const c=box.getCenter(V()),size=box.getSize(V());if(size.y>1.4||Math.max(size.x,size.z)>.9)continue;   // not a chair
    u.set=new Set(u.meshes);u.center=V(c.x,0,c.z);u.r=Math.max(size.x,size.z)/2+.02;movables.push(u);
  }
}
function moveUnit(u,delta){
  for(const m of u.meshes){const w=m.getWorldPosition(V()).add(delta);m.position.copy(m.parent?m.parent.worldToLocal(w):w);m.updateMatrixWorld(true);}
  u.center.add(V(delta.x,0,delta.z));seatBoxCache=null;
}
function pushMovables(movement){
  const step=movement.length();if(step<1e-5)return;
  const next=player.clone().add(movement);
  for(const u of movables){
    const d=V(u.center.x-next.x,0,u.center.z-next.z),dist=d.length(),reach=u.r+radius;
    if(dist>=reach||movement.dot(V(u.center.x-player.x,0,u.center.z-player.z))<=0)continue;
    const dir=d.normalize();let amount=reach-dist+.004;
    for(const h of [.12,.3,.55]){
      ray.set(V(u.center.x,player.y+h,u.center.z),dir);ray.near=0;ray.far=u.r+amount;
      const hit=ray.intersectObjects(colliders,false).find(x=>!u.set.has(x.object)&&!x.object.userData.doorOpen);
      if(hit)amount=Math.min(amount,Math.max(0,hit.distance-u.r-.01));
    }
    const needed=reach-dist+.004;
    if(amount>0)moveUnit(u,dir.clone().multiplyScalar(amount));
    // A chair that cannot go further stops Sergio too: its thin legs and seat slip between his collision rays.
    if(amount<needed){movement.addScaledVector(dir,-(needed-amount));next.copy(player).add(movement);}
  }
}
function doorBlocksView(door){
  const viewRay=doorBlocksView.ray??(doorBlocksView.ray=new THREE.Raycaster());viewRay.firstHitOnly=true;
  for(const height of [1,1.5]){
    const direction=V(player.x,player.y+height,player.z).sub(camera.position),distance=direction.length();
    if(distance<.15)continue;
    viewRay.set(camera.position,direction.multiplyScalar(1/distance));viewRay.near=.04;viewRay.far=distance-.08;
    if(door.bounds&&!viewRay.ray.intersectsBox(door.bounds))continue;
    if(viewRay.intersectObject(door.mesh,false).length)return true;
  }
  return false;
}
function doorRoomContains(position,room,margin=.12){
  if(position.y<room.feetZRange[0]||position.y>room.feetZRange[1])return false;
  const x=position.x,y=-position.z,points=room.polygonBlenderXY;let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[j],[bx,by]=points[i],dx=bx-ax,dy=by-ay;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
    if((x-ax-t*dx)**2+(y-ay-t*dy)**2<=margin*margin)return true;
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside;
}
// Sectional doors (the garage): the leaf runs along its guide (house-meta sectionalDoors, Blender local frame of
// the leaf: x inward, y up). Closed until Sergio comes near; then it climbs and folds under the ceiling.
function makeSectionalDoor(d,spec){
  const geo=d.mesh.geometry,ud=d.mesh.userData,T0=+(ud.recorrido_actual??spec.travelNow??0),open=+(ud.recorrido_abierta??spec.travelOpen??2.5);
  const G=spec.guide.map(([x,y])=>new THREE.Vector2(x,y)),cum=[0];for(let i=1;i<G.length;i++)cum[i]=cum[i-1]+G[i].distanceTo(G[i-1]);
  const frame=(s,p,n)=>{let i=1;while(i<G.length-1&&cum[i]<s)i++;const a=G[i-1],b=G[i],len=cum[i]-cum[i-1]||1,t=(s-cum[i-1])/len;
    p.set(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);n.set(-(b.y-a.y)/len,(b.x-a.x)/len);return Math.atan2(b.y-a.y,b.x-a.x);};
  // glTF local (x, lateral, -up) <-> leaf local in Blender (x, up, lateral).
  const pos=geo.attributes.position,nor=geo.attributes.normal,count=pos.count;
  const S=new Float32Array(count),N=new Float32Array(count),Z=new Float32Array(count),A=new Float32Array(count),NX=new Float32Array(count),NY=new Float32Array(count),NZ=new Float32Array(count);
  const p=new THREE.Vector2(),n=new THREE.Vector2(),v=new THREE.Vector2();
  for(let k=0;k<count;k++){
    v.set(pos.getX(k),-pos.getZ(k));let best=Infinity;
    for(let i=1;i<G.length;i++){const a=G[i-1],b=G[i],len=cum[i]-cum[i-1]||1,t=THREE.MathUtils.clamp(((v.x-a.x)*(b.x-a.x)+(v.y-a.y)*(b.y-a.y))/(len*len),0,1);
      const cx=a.x+(b.x-a.x)*t,cy=a.y+(b.y-a.y)*t,dd=(v.x-cx)**2+(v.y-cy)**2;if(dd<best){best=dd;S[k]=cum[i-1]+t*len;}}
    A[k]=frame(S[k],p,n);N[k]=(v.x-p.x)*n.x+(v.y-p.y)*n.y;S[k]-=T0;Z[k]=pos.getY(k);
    if(nor){NX[k]=nor.getX(k);NY[k]=-nor.getZ(k);NZ[k]=nor.getY(k);}
  }
  const P=new THREE.Float32BufferAttribute(new Float32Array(count*3),3),Q=nor?new THREE.Float32BufferAttribute(new Float32Array(count*3),3):null;
  geo.setAttribute('position',P);if(Q)geo.setAttribute('normal',Q);
  const pose=travel=>{
    for(let k=0;k<count;k++){
      const ang=frame(S[k]+travel,p,n),x=p.x+n.x*N[k],y=p.y+n.y*N[k];P.setXYZ(k,x,Z[k],-y);
      if(Q){const r=ang-A[k],c=Math.cos(r),s=Math.sin(r),nx=NX[k]*c-NY[k]*s,ny=NX[k]*s+NY[k]*c;Q.setXYZ(k,nx,NZ[k],-ny);}
    }
    P.needsUpdate=true;if(Q)Q.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();
  };
  d.sectional={pose,travel:0,open,near:spec.near??3.6,speed:spec.speed??1,settled:false};
  pose(0);geo.boundsTree?.refit();
  d.bounds.setFromObject(d.mesh);d.bounds.getCenter(d.center);d.material.opacity=d.opacity;
}
function updateSectionalDoor(d,dt){
  const s=d.sectional,near=player.distanceTo(d.center)<s.near,target=near?s.open:0;
  if(s.travel!==target){
    s.travel=target>s.travel?Math.min(target,s.travel+s.speed*dt):Math.max(target,s.travel-s.speed*dt);
    s.pose(s.travel);s.settled=false;
  }else if(!s.settled){d.mesh.geometry.boundsTree?.refit();s.settled=true;}
  d.mesh.userData.doorOpen=s.travel>s.open-.35;   // passable once the leaf clears head height
}
// Sliding leaf (corredera_corten_patio): runs along its guide when Sergio comes near and slides back once he
// has gone. Spec in meta.slidingDoors: axis in the parent's space, travel in metres, near, speed.
function makeSlidingDoor(d,spec){
  let axis=V(...(spec.axis??[1,0,0])).normalize();
  // worldAxisBlender: the run in Blender world coordinates, carried into the leaf's parent (any rotation or scale).
  if(spec.worldAxisBlender&&d.mesh.parent){d.mesh.parent.updateMatrixWorld(true);const inv=d.mesh.parent.matrixWorld.clone().invert(),o=d.mesh.getWorldPosition(V());
    axis=o.clone().add(b2t(spec.worldAxisBlender)).applyMatrix4(inv).sub(o.clone().applyMatrix4(inv));}
  d.sliding={axis,open:spec.travel??2,near:spec.near??2.4,speed:spec.speed??1,travel:0,home:d.mesh.position.clone()};
  d.material.opacity=d.opacity;d.material.transparent=d.opacity<1;d.material.depthWrite=d.opacity>=1||d.material.depthWrite;   // glass keeps its own depth write
}
function updateSlidingDoor(d,dt){
  const s=d.sliding,target=Math.hypot(player.x-d.center.x,player.z-d.center.z)<s.near+(driving?4:0)?s.open:0;   // plan distance: the leaf's centre is at head height; the car calls it from further
  if(s.travel!==target){
    s.travel=target>s.travel?Math.min(target,s.travel+s.speed*dt):Math.max(target,s.travel-s.speed*dt);
    d.mesh.position.copy(s.home).addScaledVector(s.axis,s.travel);d.mesh.updateMatrix();d.mesh.updateMatrixWorld(true);
  }
  // Passable while it runs, once a body-wide gap is open; fully open, the leaf is solid again where it is parked
  // (the car drove through the gate's parked leaf, 10/12). The car only fits once it is fully open, so it never
  // needs the leaf ignored.
  d.mesh.userData.doorOpen=!driving&&s.travel>Math.min(1,s.open*.5)&&s.travel<s.open-.02;
}
// Hinged leaf (puerta_entrada, acceso_puerta_peatonal): closed in the .blend, it swings open about its hinge when
// Sergio comes near and closes behind him (Sergio, 05/12). Spec in meta.swingDoors: hinge in Blender coordinates,
// angle in degrees (sign = direction, as Blender's rotation about Z), near, speed in turns of the full angle per second.
function makeSwingDoor(d,spec){
  d.mesh.updateMatrixWorld(true);
  d.swing={hinge:b2t([spec.hinge[0],spec.hinge[1],0]),angle:THREE.MathUtils.degToRad(spec.angle??90),near:spec.near??2.2,speed:spec.speed??1.4,t:0,home:d.mesh.matrixWorld.clone()};
  d.material.opacity=d.opacity;d.material.transparent=d.opacity<1;d.material.depthWrite=true;
}
function updateSwingDoor(d,dt){
  const s=d.swing,target=Math.hypot(player.x-s.hinge.x,player.z-s.hinge.z)<s.near?1:0;
  if(s.t===target){d.mesh.userData.doorOpen=s.t>.6;return;}
  s.t=target>s.t?Math.min(1,s.t+s.speed*dt):Math.max(0,s.t-s.speed*dt);
  const e=s.t*s.t*(3-2*s.t),h=s.hinge;
  const world=new THREE.Matrix4().makeTranslation(h.x,0,h.z).multiply(new THREE.Matrix4().makeRotationY(s.angle*e)).multiply(new THREE.Matrix4().makeTranslation(-h.x,0,-h.z)).multiply(s.home);
  const local=d.mesh.parent?new THREE.Matrix4().copy(d.mesh.parent.matrixWorld).invert().multiply(world):world;
  local.decompose(d.mesh.position,d.mesh.quaternion,d.mesh.scale);d.mesh.updateMatrixWorld(true);
  d.mesh.userData.doorOpen=s.t>.6;
}
const doorBody=new THREE.Vector3();
function updateDoors(dt){for(const d of doors){
  if(d.sectional){updateSectionalDoor(d,dt);continue;}
  if(d.swing){updateSwingDoor(d,dt);continue;}
  if(d.sliding){updateSlidingDoor(d,dt);continue;}
  // Also by the nearest point of the leaf: the corten door at the foot of the basement stair is 4,4 m tall and its
  // centre, 3,8 m above the basement floor, never came within reach (Sergio, 10/12: «no puedo entrar al sótano»).
  const near=player.distanceTo(d.center)<2.1||d.bounds.distanceToPoint(doorBody.set(player.x,player.y+1,player.z))<.9;
  const occupied=(d.rooms??[]).some(room=>doorRoomContains(player,room,d.occupied?.2:.12));
  d.occupied=occupied;const passable=near||occupied,clearView=passable||doorBlocksView(d);d.mesh.userData.doorOpen=passable;
  // Occupied rooms stay transparent. Other panels clear only when they hide Sergio.
  const opacity=clearView?.1:d.opacity;
  d.material.opacity=THREE.MathUtils.damp(d.material.opacity,opacity,9,dt);
  d.material.transparent=true;d.material.depthWrite=!clearView;
}}
function climbRaycast(origin,direction,far,kind){return hitsAt(origin,direction,far,kind==='walls'?climbWalls:kind==='tops'?climbTops:colliders);}
// Authored climbs: the entrance wall and every ladder listed in the metadata.
function findAuthoredClimb(){
  for(const entrance of [meta.entranceClimb,...(meta.ladderClimbs??[])].filter(Boolean)){
    const target=findEntranceClimbTarget({position:player,raycast:climbRaycast,canStand,entrance});
    if(target)return target;
  }
  return null;
}
function tryClimb(explicit=false){
  if((!explicit&&(grounded||jumpArmed<=0))||climbCooldown>0||climbMotion)return false;
  const target=findAuthoredClimb();
  if(!target)return false;
  climbMotion=createClimbMotion(target);climbView=advanceClimbMotion(climbMotion,0);
  resetLocomotion(motion,Math.atan2(target.normal.x,target.normal.z));
  // On a ladder the camera turns to watch Sergio from behind, facing the wall.
  if(target.interaction==='ladder'){yaw=Math.atan2(target.normal.x,target.normal.z);pitch=0;}
  vy=0;grounded=false;jumpArmed=0;keys.Space=false;keys.jumpRequested=false;
  toast(target.interaction==='ladder'?'Subiendo por la escalera · X para soltarte':'Subiendo al techo · X para soltarte');return true;
}
function updateClimb(dt){
  climbView=advanceClimbMotion(climbMotion,dt);player.copy(climbView.position);vy=0;grounded=false;
  if(climbView.done){
    climbMotion=null;grounded=true;climbCooldown=.6;resetLocomotion(motion);gaitPhase=0;lastGaitDistance=0;
    toast('Arriba · puedes seguir caminando');
  }
}
function releaseClimb(){
  if(!climbMotion)return;
  const normal=climbMotion.target?.normal;
  if(normal)player.addScaledVector(normal,.12);
  climbMotion=null;jumpArmed=0;climbCooldown=.7;vy=-.5;grounded=false;toast('Te has soltado');
}
function seatBoxes(){return seatBoxCache??=seatMeshes.map(mesh=>({mesh,box:new THREE.Box3().setFromObject(mesh)}));}
const seatProbe={x:1e9,z:1e9,y:1e9,ok:false};
function seatHere(){
  if(Math.hypot(player.x-seatProbe.x,player.z-seatProbe.z)>.1||Math.abs(player.y-seatProbe.y)>.1)Object.assign(seatProbe,{x:player.x,z:player.z,y:player.y,ok:!!(findHangingSeat()??findLounger()??findSeat())});
  return seatProbe.ok;
}
function nearbySeats(reach){
  return seatBoxes().filter(({box})=>Math.hypot(Math.max(box.min.x-player.x,0,player.x-box.max.x),Math.max(box.min.z-player.z,0,player.z-box.max.z))<reach&&box.min.y<player.y+.9&&box.max.y>player.y+.25);
}
// Height map of the seats around Sergio, then the spot with a seat under the pelvis, a backrest behind
// (benches may have none), a drop in front for the legs, and free floor to stand on.
function findSeat(){
  const near=nearbySeats(1.3);if(!near.length)return null;
  const step=.06,n=25,size=2*n+1,grid=new Float32Array(size*size),floor=player.y,top=player.y+1.7,meshes=near.map(s=>s.mesh),origin=V();
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
    const x=player.x+(i-n)*step,z=player.z+(j-n)*step;
    if(!near.some(({box})=>x>=box.min.x-.02&&x<=box.max.x+.02&&z>=box.min.z-.02&&z<=box.max.z+.02))continue;
    seatRay.set(origin.set(x,top,z),V(0,-1,0));seatRay.far=top-floor+.1;
    const hit=seatRay.intersectObjects(meshes,false)[0];grid[i*size+j]=hit?hit.point.y-floor:0;
  }
  const at=(x,z)=>{const i=Math.round((x-player.x)/step)+n,j=Math.round((z-player.z)/step)+n;return i<0||j<0||i>=size||j>=size?0:grid[i*size+j];};
  const back=seatInfo.backM+.03,S=seatInfo.startForwardM,KNEE=.36;let best=null;
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
    const h=grid[i*size+j];if(h<.22||h>.72)continue;
    const cx=player.x+(i-n)*step,cz=player.z+(j-n)*step,dist=Math.hypot(cx-player.x,cz-player.z);if(dist>1.2)continue;
    const tx=dist>.05?(player.x-cx)/dist:0,tz=dist>.05?(player.z-cz)/dist:0;
    for(let k=0;k<8;k++){
      const fx=Math.cos(k*Math.PI/4),fz=Math.sin(k*Math.PI/4);
      let db=null,df=null;
      for(let d=step;d<=1.05;d+=step){const hb=at(cx-fx*d,cz-fz*d);if(hb>h+.15){db=d;break;}if(hb<h-.15)break;}
      for(let d=step;d<=1.05;d+=step){const hf=at(cx+fx*d,cz+fz*d);if(hf<h-.15){df=d;break;}if(hf>h+.15)break;}
      if(df===null)continue;
      // Pelvis against the backrest, or forward on a deep seat so the knees clear the front edge.
      const fromFront=db===null?KNEE:Math.min(db+df-back,KNEE),rx=cx+fx*(df-fromFront),rz=cz+fz*(df-fromFront);
      if(db!==null&&db+df<back+.12)continue;
      // Free floor from the front edge to where he stands up (a crack between sofa modules is not a front).
      let free=true;for(let d=df;d<=df-fromFront+S+.12;d+=step)if(at(cx+fx*d,cz+fz*d)>.15){free=false;break;}
      if(!free)continue;
      const score=Math.hypot(rx-player.x,rz-player.z)+(db===null?.4:0)+(1-(fx*tx+fz*tz))*.35;
      if(!best||score<best.score){const hr=at(rx,rz);best={score,x:rx,z:rz,fx,fz,h:hr>=.22&&hr<=.72?hr:h};}
    }
  }
  if(!best)return null;
  const lift=THREE.MathUtils.clamp(best.h-seatInfo.seatHeightM,-.1,.22);
  const root=V(best.x,floor+lift,best.z),f=V(best.fx,0,best.fz);
  return {root,facing:Math.atan2(-best.fx,-best.fz),glide:player.clone().sub(root.clone().addScaledVector(f,S)),fromFacing:motion.facing};
}
// Hanging egg chair (Sergio, 06/12: «debe sentarse bien en el sillón colgante del patio y al sentarse debe
// balancearse un poco»). The height map cannot read a closed shell, so the seat is placed from the chair itself:
// pelvis a little behind the centre, facing the opening (local +X), on the inner bottom. Seated, the chair, its
// chain and Sergio rock gently about the hook.
const HANGING_SEATS=[{name:'silla_huevo_mimbre_patio',hook:'argolla_silla_huevo_mimbre_patio',open:[1,0,0],back:0,swing:4,period:3.6},
  {name:'silla_huevo_mimbre_patio_02',hook:'argolla_silla_huevo_mimbre_patio_02',open:[1,0,0],back:0,swing:4,period:3.6}];   // second chair, 1,6 m east (Sergio, 11/12): a linked copy, same local axes   // back 0 (10/12): pelvis on the flat of the cushion, his back in the shell
const hangingSeats=[];
function setupHangingSeats(root){
  for(const spec of HANGING_SEATS){
    let body=null,hook=null;const parts=[],others=HANGING_SEATS.filter(o=>o!==spec&&o.name.includes(spec.name)).map(o=>o.name);   // …_patio is also inside …_patio_02: each chair rocks alone
    root.traverse(m=>{if(!m.isMesh)return;
      if(m.name===spec.name||m.userData.sourceName===spec.name)body=m;else if(!body&&matchesSourceName(m,spec.name)&&!m.name.includes('_'+spec.name))body=m;   // the hook and chain hang from the chair: their parent's name is not theirs
      if(m.name===spec.hook||m.userData.sourceName===spec.hook)hook=m;
      const ns=[m.name,m.parent?.name,m.userData.sourceName];if(ns.some(n=>n?.includes(spec.name))&&!ns.some(n=>others.some(o=>n?.includes(o))))parts.push(m);});
    if(!body){if(meta.inicioSentado)console.warn('Sillón colgante no encontrado:',spec.name);continue;}
    hangingSeats.push({spec,body,hook,meshes:parts,parts:null,phase:0,amp:0,angle:0});
  }
}
// Measured when Sergio first sits, from the final world matrices (at load the house is still being placed).
function measureHangingSeat(hs){
  const {spec,body,hook}=hs;body.updateWorldMatrix(true,false);
  const pos=body.geometry.attributes.position,box=new THREE.Box3();
  for(let i=0;i<pos.count;i++)box.expandByPoint(V().fromBufferAttribute(pos,i).applyMatrix4(body.matrixWorld));   // the shell alone, without chain
  const c=box.getCenter(V()),open=V(...spec.open).transformDirection(body.matrixWorld);open.y=0;open.normalize();
  let pivot;if(hook){hook.updateWorldMatrix(true,false);const hb=new THREE.Box3().setFromObject(hook);pivot=V((hb.min.x+hb.max.x)/2,hb.max.y,(hb.min.z+hb.max.z)/2);}else pivot=V(c.x,box.max.y+.6,c.z);
  // The cushion top is read on its flat part, at the pelvis and 10 and 20 cm towards the opening: the lowest of
  // the three (behind the pelvis the shell already rises into the backrest).
  const p=c.clone().addScaledVector(open,-spec.back);let hit=null;
  for(const t of [0,.1,.2]){const q=p.clone().addScaledVector(open,t),ray=new THREE.Raycaster(V(q.x,c.y,q.z),V(0,-1,0),0,2);
    const top=ray.intersectObject(body,false).sort((a,b)=>b.point.y-a.point.y)[0];if(top&&(!hit||top.point.y<hit.point.y))hit=top;}
  Object.assign(hs,{box,open,pivot,pelvis:p,seatY:hit?hit.point.y:box.min.y+.15,axis:V(0,1,0).cross(open).normalize(),
    parts:hs.meshes.map(mesh=>{mesh.updateWorldMatrix(true,false);return {mesh,home:mesh.matrixWorld.clone()};})});
}
function findHangingSeat(only){   // only: that chair, wherever Sergio stands (the seated start of the web)
  let near=null,reach=only?Infinity:1.6;   // the nearest chair within reach: the two hang 1,6 m apart
  for(const hs of hangingSeats){
    if(only&&hs!==only)continue;
    if(!hs.parts)measureHangingSeat(hs);
    const c=hs.box.getCenter(V()),d=Math.hypot(c.x-player.x,c.z-player.z);if(d<=reach){reach=d;near=hs;}
  }
  for(const hs of near?[near]:[]){
    // Its own clip since 10/12 (Sergio: «el culo debe apoyar, crea una pose más natural»): deep cushion, leaning back.
    const egg=!!eggDownAction,info=egg?eggInfo:seatInfo;
    const root=V(hs.pelvis.x,hs.seatY-info.seatHeightM,hs.pelvis.z),f=hs.open,S=info.startForwardM;
    return {root,facing:Math.atan2(-f.x,-f.z),glide:player.clone().sub(root.clone().addScaledVector(f,S)),fromFacing:motion.facing,hanging:hs,
      clips:egg?{down:eggDownAction,sit:eggSitAction,up:REST.chairUp}:undefined};
  }
  return null;
}
// Loungers (Sergio, 07/12: «dale a sergio la capacidad de tumbarse en ellas»). Their mesh has the backrest at
// local −X: the legs go along local +X. The seat and the backrest hinge are read by rays along the centre line;
// Sergio sits on the edge from the side he stands on, turns and lies back (LoungeDownL/R, avatar_rest.py).
const LOUNGER_NAME=/^tumbona/,loungers=[];
function setupLoungers(root){
  root.traverse(o=>{if(o!==root&&LOUNGER_NAME.test(o.name)&&!LOUNGER_NAME.test(o.parent?.name??'')){const meshes=[];o.traverse(m=>{if(m.isMesh)meshes.push(m);});if(meshes.length)loungers.push({node:o,meshes,measured:null});}});
}
function measureLounger(l){
  l.node.updateWorldMatrix(true,true);
  const box=new THREE.Box3();for(const m of l.meshes)box.expandByObject(m);
  const a=V(1,0,0).transformDirection(l.node.matrixWorld);a.y=0;a.normalize();
  const c=box.getCenter(V()),ray=new THREE.Raycaster();ray.firstHitOnly=true;
  const height=t=>{ray.set(V(c.x+a.x*t,box.max.y+.5,c.z+a.z*t),V(0,-1,0));ray.far=box.max.y-box.min.y+1;const hit=ray.intersectObjects(l.meshes,false)[0];return hit?hit.point.y:null;};
  const seatY=height(.25)??box.min.y+loungeInfo.seatHeightM,slope=Math.tan(THREE.MathUtils.degToRad(loungeInfo.backDeg));
  let hinge=-.15;for(let t=.2;t>-1;t-=.01){const h=height(t);if(h!==null&&h>seatY+.03){hinge=t+(h-seatY)/slope;break;}}
  l.measured={a,c,seatY,hinge,box};
}
function findLounger(){
  let best=null;
  for(const l of loungers){
    if(!l.measured)measureLounger(l);
    const {a,c,seatY,hinge,box}=l.measured;
    const gap=Math.hypot(Math.max(box.min.x-player.x,0,player.x-box.max.x),Math.max(box.min.z-player.z,0,player.z-box.max.z));
    if(gap>1||Math.abs(seatY-loungeInfo.seatHeightM-player.y)>.4)continue;
    const along=hinge+loungeInfo.hingeBehindM,root=V(c.x+a.x*along,seatY-loungeInfo.seatHeightM,c.z+a.z*along);
    const r=V(a.z,0,-a.x),s=player.clone().sub(root).dot(r)>=0?1:-1,down=loungeDownActions[s>0?'left':'right'];
    if(!down)continue;
    const d=Math.hypot(root.x-player.x,root.z-player.z);if(best&&d>=best.d)continue;
    best={d,seat:{root,facing:Math.atan2(-a.x,-a.z),yaw0:s*Math.PI/2,glide:player.clone().sub(root.clone().addScaledVector(r,s*loungeInfo.sideM)),fromFacing:motion.facing,
      lounge:true,clips:{down,sit:loungeLieAction,up:2.4}}};
  }
  return best?.seat??null;
}
function loungerNear(){return loungers.some(l=>{const b=l.measured?.box??new THREE.Box3().setFromObject(l.node);return Math.hypot(Math.max(b.min.x-player.x,0,player.x-b.max.x),Math.max(b.min.z-player.z,0,player.z-b.max.z))<.8;});}
const swingQ=new THREE.Quaternion(),swingM=new THREE.Matrix4(),swingT=new THREE.Matrix4(),swingI=new THREE.Matrix4();
function updateHangingSeats(dt){
  for(const hs of hangingSeats){
    if(!hs.parts)continue;
    const mine=seat?.hanging===hs,target=mine&&rest.state==='chair'?1:0;
    hs.amp=THREE.MathUtils.damp(hs.amp,target,target?.8:2.5,dt);if(hs.amp<1e-3&&!target)hs.amp=0;
    hs.phase=hs.amp?hs.phase+dt:0;
    const angle=THREE.MathUtils.degToRad(hs.spec.swing)*hs.amp*Math.sin(2*Math.PI*hs.phase/hs.spec.period);
    swingQ.setFromAxisAngle(hs.axis,angle);
    if(angle!==hs.angle){
      hs.angle=angle;
      swingM.makeTranslation(hs.pivot.x,hs.pivot.y,hs.pivot.z).multiply(swingT.makeRotationFromQuaternion(swingQ)).multiply(swingI.makeTranslation(-hs.pivot.x,-hs.pivot.y,-hs.pivot.z));
      for(const {mesh,home} of hs.parts){
        const world=swingT.copy(swingM).multiply(home),local=mesh.parent?swingI.copy(mesh.parent.matrixWorld).invert().multiply(world):world;
        local.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.updateMatrixWorld(true);
      }
    }
    if(mine&&angle){avatar.position.sub(hs.pivot).applyQuaternion(swingQ).add(hs.pivot);avatar.rotation.x=0;avatar.rotation.z=0;avatar.quaternion.premultiply(swingQ);}
  }
  if(!seat&&(avatar.rotation.x||avatar.rotation.z)){avatar.rotation.x=0;avatar.rotation.z=0;}
}
function toggleSeat(){
  if(seat&&(rest.state==='chairDown'||rest.state==='chair')){standFromSeat();return;}
  if(seat||climbMotion||!grounded||!chairDownAction||!['stand','look'].includes(rest.state))return;
  const found=findHangingSeat()??findLounger()??findSeat();if(!found){toast('Aquí no hay dónde sentarse');return;}
  found.clips??={down:chairDownAction,sit:chairSitAction,up:REST.chairUp};
  seat=found;seatClips=found.clips;rest.state='chairDown';rest.t=0;rest.timer=0;seatNear=false;
  toast(matchMedia('(pointer:coarse)').matches?'Toca Levantarse o muévete para seguir':'Muévete o pulsa E para levantarte');
}
// Web de Sergio Forés (Sergio, 12/12/2026: «la web debe empezar con el jugador (siempre en primera persona) sentado
// en el sillón colgante»): al entrar, y al volver al inicio, Sergio está ya sentado en el sillón de meta.inicioSentado,
// mirando hacia donde abre, sin la animación de sentarse. De pie queda delante del sillón, que es donde se levanta.
function startSeated(){
  const hs=hangingSeats.find(h=>h.spec.name===meta.inicioSentado);if(!hs||!chairDownAction||!avatar)return false;
  if(!hs.parts)measureHangingSeat(hs);
  const front=hs.pelvis.clone().addScaledVector(hs.open,.8);
  spawn({name:'',three:[front.x,.02,front.z]},true);
  const found=findHangingSeat(hs);if(!found)return false;
  found.clips??={down:chairDownAction,sit:chairSitAction,up:REST.chairUp};
  seat=found;seatClips=found.clips;rest.state='chair';rest.t=0;rest.timer=0;seatNear=false;chairBlend=1;
  yaw=found.facing;pitch=0;avatar.position.copy(seat.root);avatar.rotation.y=seat.facing;
  updateCamera(.1,true);return true;
}
function goToStart(silent){if(!(meta.inicioSentado&&startSeated()))spawn(meta.inicio||POIS[0],silent);}   // meta.inicio: de pie, donde colgaba el sillón
function standFromSeat(){
  const dur=seat.clips.down.getClip().duration,done=rest.state==='chair'?1:Math.min(1,rest.t/dur);
  rest.state='chairUp';rest.t=seat.clips.up*(1-done);
}
function updateSeat(dt,input){
  const dur=seat.clips.down.getClip().duration;
  if(input&&(rest.state==='chairDown'||rest.state==='chair'))standFromSeat();
  if(rest.state==='chairDown'){rest.t+=dt;if(rest.t>=dur){rest.state='chair';rest.t=0;}}
  else if(rest.state==='chair')rest.t+=dt;
  else if(rest.state==='chairUp'){rest.t+=dt;if(rest.t>=seat.clips.up){rest.state='stand';rest.timer=0;rest.looks=0;if(seat.lounge)chairBlend=0;seat=null;}}   // off a lounger the clip starts beside it, turned: no blend tail
  return true;
}
function updateRest(dt,input){
  if(seat&&chairDownAction)return updateSeat(dt,input);
  if(!sitDownAction||!lookAction)return false;
  const sitTime=sitDownAction.getClip().duration;
  if(input&&(rest.state==='sitDown'||rest.state==='sit')){
    // Stand up from wherever the sitting motion is.
    const done=rest.state==='sit'?1:Math.min(1,rest.t/sitTime);
    rest.state='standUp';rest.t=REST.standUp*(1-done);
  }
  if(rest.state==='standUp'){rest.t+=dt;if(rest.t>=REST.standUp){rest.state='stand';rest.timer=0;rest.looks=0;}return true;}
  if(rest.state==='sitDown'){rest.t+=dt;if(rest.t>=sitTime){rest.state='sit';rest.t=0;}return false;}
  if(rest.state==='sit'){rest.t+=dt;return false;}
  const still=grounded&&!input&&!climbMotion&&!firstPerson&&motion.movingBlend<.03&&motion.airBlend<.03;
  if(!still){rest.timer=0;rest.looks=0;if(rest.state==='look')rest.state='stand';return false;}
  rest.timer+=dt;
  if(rest.state==='look'){rest.t+=dt;if(rest.t>=lookAction.getClip().duration)rest.state='stand';}
  else if(rest.timer>=REST.sitAfter){rest.state='sitDown';rest.t=0;}
  else if(rest.timer>=REST.lookAfter+rest.looks*REST.lookAgain){rest.state='look';rest.t=0;rest.looks++;}
  return false;
}
// The garage Tesla: E (or Conducir) gets in beside it, E again gets out once it has stopped.
function setupCar(root){
  const meshes=[];root.traverse(m=>{if(m.isMesh&&/coche_tesla/.test(meshName(m))&&!/pivote|cargador|conector|cable/.test(meshName(m)))meshes.push(m);});
  if(!meshes.length)return;   // la web no lleva coche
  car=createCar({THREE,scene,meshes,lists:[colliders,cameraColliders,groundColliders,climbTops,viewFaders],groundColliders,hitsAt});
}
function carCanEnter(){return !driving&&!!car&&!seat&&!climbMotion&&grounded&&car.distanceTo(player)<CAR.enterReach&&Math.abs(player.y-car.state.base)<1.3;}
function carAction(){
  if(driving){exitCar();return true;}
  if(!carCanEnter())return false;
  driving=true;carReverseView=false;rest.state='stand';rest.timer=0;resetLocomotion(motion,yaw);touchMove.x=touchMove.y=0;
  yaw=car.state.heading;pitch=-.12;carShadowAt=player.clone();
  toast(matchMedia('(pointer:coarse)').matches?'Al volante · el mando acelera, frena y gira':'Al volante · W/S acelera y frena, A/D gira, Espacio freno de mano, E para bajar');
  return true;
}
function exitCar(){
  if(Math.abs(car.state.v)>1){toast('Para el coche antes de bajar');return;}
  for(const p of car.exits()){
    const g=floorAt(V(p.x,p.y+.6,p.z),3);if(g===null)continue;
    const spot=V(p.x,g+.015,p.z);if(!canStand(spot))continue;
    driving=false;car.state.v=0;player.copy(spot);vy=0;grounded=true;unsupportedTime=0;lastSafeGround=spot.clone();
    yaw=car.state.heading;pitch=0;resetLocomotion(motion,yaw);gaitPhase=0;lastGaitDistance=0;accumulator=0;
    if(avatar){avatar.position.copy(player);avatar.rotation.y=yaw;}
    sunFar.shadow.needsUpdate=true;updateCamera(.1,true);return;
  }
  toast('Aquí no hay sitio para bajar');
}
function driveCar(dt){
  keys.jumpRequested=false;
  const throttle=THREE.MathUtils.clamp((keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+touchMove.y,-1,1);
  const steer=THREE.MathUtils.clamp((keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0)-touchMove.x,-1,1);
  car.update(dt,{throttle,steer,handbrake:!!keys.Space});
  player.set(car.state.pos.x,car.state.base,car.state.pos.z);
  // The far shadow layer is painted once: repaint it as the car leaves its last painted spot.
  if(carShadowAt&&carShadowAt.distanceTo(player)>12){sunFar.shadow.needsUpdate=true;carShadowAt.copy(player);}
}
function updatePlayer(dt){
  if(!playing||!ready||!$('help').classList.contains('hidden'))return;
  if(driving){updateDoors(dt);updateWindowLeaves(dt);driveCar(dt);return;}
  if(climbMotion){keys.Space=false;keys.jumpRequested=false;updateClimb(dt);return;}
  jumpArmed=Math.max(0,jumpArmed-dt);climbCooldown=Math.max(0,climbCooldown-dt);
  updateDoors(dt);updateWindowLeaves(dt);
  let wantsJump=keys.jumpRequested||keys.Space;keys.jumpRequested=false;
  const lateralConFlechas=!meta.flechasGiran;   // en la web las flechas izquierda y derecha giran la vista (turnWithArrows)
  const moveInput=keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD||keys.ArrowUp||keys.ArrowDown||lateralConFlechas&&(keys.ArrowLeft||keys.ArrowRight)||touchMove.x!==0||touchMove.y!==0;
  const restBlock=updateRest(dt,moveInput||wantsJump);
  if(restBlock){wantsJump=false;keys.Space=false;}
  // The entrance is an authored action: Space starts it from the ground,
  // before a held movement key or the ordinary jump changes the position.
  if(wantsJump&&tryClimb(true))return;
  let ix=(keys.KeyD||lateralConFlechas&&keys.ArrowRight?1:0)-(keys.KeyA||lateralConFlechas&&keys.ArrowLeft?1:0)+touchMove.x;
  let iz=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+touchMove.y;
  if(restBlock){ix=0;iz=0;}
  const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}
  const delta=advanceLocomotion(motion,{x:ix,z:iz,yaw,running:!!(meta.velocidadUnica||keys.ShiftLeft||keys.ShiftRight),grounded},dt);
  const movement=V(delta.x,0,delta.z);
  const old=player.clone();if(movement.lengthSq()){pushMovables(movement);slideMove(movement);}depenetrate();
  const gy=floorAt(player);
  const canStep=gy!==null&&vy<=0&&player.y-gy<.24&&gy-player.y<=stepHeight+.025;
  if(canStep){player.y=gy+.008;vy=0;grounded=true;}
  else{vy-=13*dt;
    // Web de Sergio Forés: con el salto alto hace falta tope de cabeza, o dentro de casa atravesaría el techo.
    if(vy>0){headRay.set(V(player.x,player.y+1.2,player.z),upward);headRay.near=0;headRay.far=.62+vy*dt;
      if(headRay.intersectObjects(colliders,false).some(h=>!h.object.userData.doorOpen&&!h.object.userData.movable))vy=0;}
    player.y+=vy*dt;grounded=false;if(gy!==null&&player.y<gy){player.y=gy+.008;vy=0;grounded=true;}}
  if(confine(old))return;
  if(wantsJump&&grounded){vy=meta.jumpSpeed??4.6;player.y+=.04;grounded=false;keys.Space=false;jumpArmed=.8;}
  if(tryClimb())return;
  unsupportedTime=gy===null?unsupportedTime+dt:0;
  if(!Number.isFinite(player.x+player.y+player.z)||Math.abs(player.x)>170||Math.abs(player.z)>170||
    (unsupportedTime>.75&&(!lastSafeGround||player.y<lastSafeGround.y-.65))){recoverSafeGround();return;}
  if(grounded&&gy!==null){lastSafeGround=player.clone();unsupportedTime=0;}
  observeLocomotion(motion,{x:player.x-old.x,z:player.z-old.z},dt,grounded);
}
function updateAvatar(dt){
  if(avatar){
    avatar.position.copy(player);avatar.visible=(!firstPerson||openHouse)&&!driving;
    avatar.rotation.y=motion.facing;
    const distance=Math.max(0,motion.distance-lastGaitDistance);lastGaitDistance=motion.distance;
    const walkStride=WALK_SPEED*(walkAction?.getClip().duration??1),runStride=RUN_SPEED*(runAction?.getClip().duration??.72);
    const blend=runAction?motion.runBlend:0;
    const stride=THREE.MathUtils.lerp(walkStride,runStride,blend);
    gaitPhase=(gaitPhase+distance/stride)%1;
    const air=airAction?motion.airBlend:0;
    climbBlend=THREE.MathUtils.damp(climbBlend,climbMotion?1:0,18,dt);
    const climbing=climbAction?climbBlend:0,baseWeight=1-climbing;
    const moving=motion.movingBlend*(1-air);
    if(walkAction){walkAction.time=gaitPhase*walkAction.getClip().duration;walkAction.setEffectiveWeight(moving*(1-blend)*baseWeight);}
    if(runAction){runAction.time=gaitPhase*runAction.getClip().duration;runAction.setEffectiveWeight(moving*blend*baseWeight);}
    const seated=rest.state==='sitDown'||rest.state==='sit'||rest.state==='standUp';
    lookBlend=THREE.MathUtils.damp(lookBlend,rest.state==='look'?1:0,4,dt);
    sitBlend=THREE.MathUtils.damp(sitBlend,seated?1:0,14,dt);
    chairBlend=THREE.MathUtils.damp(chairBlend,seat?1:0,14,dt);
    const chairW=chairDownAction?chairBlend:0;
    const restWeight=(1-moving-air)*baseWeight,lookW=lookAction?lookBlend*(1-sitBlend)*(1-chairW):0,sitW=sitDownAction?sitBlend*(1-chairW):0;
    if(idleAction){idleAction.time=(idleAction.time+dt)%idleAction.getClip().duration;idleAction.setEffectiveWeight(restWeight*Math.max(0,1-lookW-sitW-chairW));}
    if(lookAction){if(rest.state==='look')lookAction.time=Math.min(rest.t,lookAction.getClip().duration-1e-4);lookAction.setEffectiveWeight(restWeight*lookW);}
    if(sitDownAction){
      const dur=sitDownAction.getClip().duration,down=rest.state==='sitDown'||rest.state==='standUp';
      // Standing up replays the sitting motion backwards, a little faster.
      if(rest.state==='sitDown')sitDownAction.time=Math.min(rest.t,dur-1e-4);
      if(rest.state==='standUp')sitDownAction.time=Math.max(0,dur*(1-rest.t/REST.standUp));
      sitDownAction.setEffectiveWeight(restWeight*sitW*(down?1:0));
      if(sitAction){if(rest.state==='sit')sitAction.time=rest.t%sitAction.getClip().duration;sitAction.setEffectiveWeight(restWeight*sitW*(rest.state==='sit'?1:0));}
    }
    if(chairDownAction){
      const clips=seatClips??{down:chairDownAction,sit:chairSitAction,up:REST.chairUp};
      for(const a of [chairDownAction,chairSitAction,eggDownAction,eggSitAction,loungeDownActions.left,loungeDownActions.right,loungeLieAction])if(a&&a!==clips.down&&a!==clips.sit)a.setEffectiveWeight(0);
      const dur=clips.down.getClip().duration,state=rest.state;
      const t=!seat?0:state==='chairDown'?Math.min(rest.t,dur-1e-4):state==='chairUp'?Math.max(0,dur*(1-rest.t/clips.up)):dur-1e-4;
      clips.down.time=t;clips.down.setEffectiveWeight(restWeight*chairW*(state==='chair'?0:1));
      if(clips.sit){if(state==='chair')clips.sit.time=rest.t%clips.sit.getClip().duration;clips.sit.setEffectiveWeight(restWeight*chairW*(state==='chair'?1:0));}
      if(seat){
        // Glide from where he stood to the front of the seat while still upright, turning to face out.
        // A lounger clip starts turned a quarter (yaw0): the body keeps the facing he had.
        const g=1-THREE.MathUtils.smoothstep(t/dur,0,.3),from=seat.fromFacing-(seat.yaw0??0);
        avatar.position.copy(seat.root).addScaledVector(seat.glide,g);
        avatar.rotation.y=seat.facing+Math.atan2(Math.sin(from-seat.facing),Math.cos(from-seat.facing))*g;
      }
    }
    updateHangingSeats(dt);
    if(airAction){airAction.time=THREE.MathUtils.clamp((3.5-vy)/7,0,.9999)*airAction.getClip().duration;airAction.setEffectiveWeight(air*baseWeight);}
    const atEdge=climbView?.phase==='mantle'||climbView?.phase==='done';
    const edgeBlend=atEdge&&mantleAction?THREE.MathUtils.smoothstep(climbView?.phaseProgress??0,0,.08):0;
    if(climbAction){climbAction.time=((climbView?.climbDistance??0)/.65)%climbAction.getClip().duration;climbAction.setEffectiveWeight(climbing*(1-edgeBlend));}
    if(mantleAction){mantleAction.time=THREE.MathUtils.clamp(climbView?.phaseProgress??0,0,.9999)*mantleAction.getClip().duration;mantleAction.setEffectiveWeight(climbing*edgeBlend);}
    // Both gaits share the same heel-contact phase, driven by distance travelled.
    // No motion into a wall means no pedalling of the feet.
    if(torso&&torsoLeanApplied)torso.quaternion.premultiply(leanInverse.copy(previousTorsoLean).invert()).normalize();
    mixer.update(0);
    if(torso){
      // Express the torso tilt in the character's frame, not the imported bone axes.
      avatar.getWorldQuaternion(avatarWorldRotation);
      torso.parent.getWorldQuaternion(leanBasis);leanBasis.invert().multiply(avatarWorldRotation);
      leanInverse.copy(leanBasis).invert();
      leanRotation.setFromEuler(new THREE.Euler(-motion.forwardLean,0,motion.sideLean));
      leanBasis.multiply(leanRotation).multiply(leanInverse);torso.quaternion.premultiply(leanBasis).normalize();
      previousTorsoLean.copy(leanBasis);torsoLeanApplied=true;
    }
  }
}
// Patio visor louvres (meta.louvres): each slat turns on its own long axis while its key is held and stops
// when it is released (Sergio, 05/12). The slats come from Blender as one mesh: split by connected vertices.
const louvres=[];
function makeLouvres(m,spec){
  const g=m.geometry,P=g.attributes.position,N=g.attributes.normal,n=P.count;
  const parent=[...Array(n).keys()],find=x=>{while(parent[x]!==x)x=parent[x]=parent[parent[x]];return x;},join=(a,b)=>{parent[find(a)]=find(b);};
  const first=new Map();
  for(let i=0;i<n;i++){const k=`${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;if(first.has(k))join(i,first.get(k));else first.set(k,i);}
  if(g.index)for(let t=0;t<g.index.count;t+=3){join(g.index.getX(t),g.index.getX(t+1));join(g.index.getX(t+1),g.index.getX(t+2));}
  const groups=new Map();for(let i=0;i<n;i++){const r=find(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(i);}
  const slats=[...groups.values()].map(verts=>{
    const pts=verts.map(i=>V(P.getX(i),P.getY(i),P.getZ(i))),c=pts.reduce((a,p)=>a.add(p),V()).multiplyScalar(1/pts.length);
    const C=[[0,0,0],[0,0,0],[0,0,0]];for(const p of pts){const d=[p.x-c.x,p.y-c.y,p.z-c.z];for(let r=0;r<3;r++)for(let k=0;k<3;k++)C[r][k]+=d[r]*d[k];}
    let axis=V(1,1,1);for(let it=0;it<40;it++)axis=V(C[0][0]*axis.x+C[0][1]*axis.y+C[0][2]*axis.z,C[1][0]*axis.x+C[1][1]*axis.y+C[1][2]*axis.z,C[2][0]*axis.x+C[2][1]*axis.y+C[2][2]*axis.z).normalize();
    return {verts,center:c,axis,base:pts,normals:N?verts.map(i=>V(N.getX(i),N.getY(i),N.getZ(i))):null};
  });
  return {mesh:m,spec,slats,angle:0};
}
function updateLouvres(dt){
  const q=new THREE.Quaternion(),v=V();
  for(const L of louvres){
    if(!keys[L.spec.key??'KeyV'])continue;
    L.angle+=THREE.MathUtils.degToRad(L.spec.speed??60)*dt;
    const g=L.mesh.geometry,P=g.attributes.position,N=g.attributes.normal;
    for(const s of L.slats){
      q.setFromAxisAngle(s.axis,L.angle);
      s.verts.forEach((i,k)=>{v.copy(s.base[k]).sub(s.center).applyQuaternion(q).add(s.center);P.setXYZ(i,v.x,v.y,v.z);
        if(N){v.copy(s.normals[k]).applyQuaternion(q);N.setXYZ(i,v.x,v.y,v.z);}});
    }
    P.needsUpdate=true;if(N)N.needsUpdate=true;g.computeBoundingSphere();g.computeBoundingBox();g.boundsTree?.refit();
  }
}
// Thin outdoor pieces (the corten fence, the access gates) would pull the camera up against Sergio's back.
// The camera passes through them instead, and whatever hides him fades while it does. So does the shell of the
// hanging egg chair once he sits in it (06/12).
const VIEW_FADE=/(?:^|\s)(?:game_)?(?:valla_|acceso_puerta_|acceso_pano_|acceso_caja_|silla_huevo_)/,fadeRay=new THREE.Raycaster();
function fadeViewBlockers(dt){
  const hidden=new Set();
  if(playing&&!openHouse&&!firstPerson)for(const h of [.9,1.5]){
    const at=seat&&avatar?avatar.position:player,dir=V(at.x,at.y+h*(seat?.6:1),at.z).sub(camera.position),dist=dir.length();if(dist<.2)continue;
    fadeRay.set(camera.position,dir.multiplyScalar(1/dist));fadeRay.near=0;fadeRay.far=dist-.1;
    for(const hit of fadeRay.intersectObjects(viewFaders,false))if(hit.object.visible)hidden.add(hit.object);
  }
  for(const m of viewFaders){
    const u=m.userData,want=hidden.has(m)?(meta.viewFadeOpacity??.15):1;
    if(!u.fadeMaterial){if(want===1)continue;u.baseMaterial=m.material;u.fadeMaterial=[].concat(m.material).map(x=>x.clone());u.fade=1;m.material=Array.isArray(m.material)?u.fadeMaterial:u.fadeMaterial[0];}
    u.fade=THREE.MathUtils.damp(u.fade,want,10,dt);
    if(want===1&&u.fade>.98){m.material=u.baseMaterial;u.fadeMaterial=null;continue;}
    [].concat(u.baseMaterial).forEach((b,k)=>{const f=u.fadeMaterial[k];f.opacity=b.opacity*u.fade;f.transparent=true;f.depthWrite=false;});
  }
}
// Web de Sergio Forés (Sergio, 12/12/2026: «me obliga a usar el trackpad todo el tiempo para encarar lo que quiero que
// se vea mientras avanzo»): las flechas izquierda y derecha giran la vista en vez de dar el paso lateral, que queda en
// A y D. El giro empieza despacio y se acelera si se mantiene la tecla: un toque corto corrige unos 5°; mantenida,
// llega en medio segundo a 125° por segundo. Va por fotograma, no por paso de simulación, para que no dé saltos.
let turnRate=0,turnHeld=0,turnSign=0;const TURN_SLOW=1,TURN_FAST=2.2,TURN_RAMP=.5;
function turnWithArrows(dt){
  const on=meta?.flechasGiran&&playing&&ready&&!driving&&!climbMotion&&$('help').classList.contains('hidden');
  const giro=on?(keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0):0;
  turnHeld=giro&&giro===turnSign?turnHeld+dt:0;turnSign=giro;
  const k=Math.min(1,turnHeld/TURN_RAMP),speed=TURN_SLOW+(TURN_FAST-TURN_SLOW)*k*k*(3-2*k);
  turnRate+=(giro*speed-turnRate)*Math.min(1,dt*14);
  if(Math.abs(turnRate)>1e-4)yaw+=turnRate*dt;
}
function updateCamera(dt,snap=false){
  if(!snap)turnWithArrows(dt);
  const eye=(seat&&avatar?avatar.position:player).clone().add(V(0,EYE_HEIGHT-.62*sitBlend-.38*chairBlend,0));
  const target=eye.clone().add(V(-Math.sin(yaw)*Math.cos(pitch)*4,Math.sin(pitch)*4,-Math.cos(yaw)*Math.cos(pitch)*4));
  let desired;
  if(!playing){const a=.5+elapsed*.025;target.set(3,0,0);desired=V(3+Math.cos(a)*25,22,Math.sin(a)*26);}
  else if(openHouse){target.copy(player).add(V(0,.5,0));desired=player.clone().add(V(10,18,14));}
  else if(driving){
    // Behind the car; dragging looks around and the view swings back behind it on release.
    // Reversing, the chase camera swings round to look where the car is going (Sergio, 10/12: backing out of the
    // garage he could not see the services box behind the car); forward again, it returns behind.
    const s=car.state;if(s.v<-.8)carReverseView=true;else if(s.v>.3)carReverseView=false;
    const aim=s.heading+(carReverseView?Math.PI:0);if(!drag)yaw=aim+angleDelta(aim,yaw)*Math.exp(-2.2*dt);
    const look=V(s.pos.x,s.base+1.15,s.pos.z),dir=V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    if(firstPerson){desired=car.eye();target.copy(desired).addScaledVector(dir,6);}
    else{
      target.copy(look).addScaledVector(V(dir.x,0,dir.z),2.4);
      const back=V(Math.sin(yaw)*6.2,1.35-pitch*3,Math.cos(yaw)*6.2),len=back.length();back.normalize();
      const hit=hitsAt(look,back,len,cameraColliders).find(h=>h.object.visible&&!car.own.has(h.object));
      desired=look.clone().addScaledVector(back,hit?Math.max(1.2,hit.distance-.25):len);
    }
  }
  else if(firstPerson){desired=eye.clone();}
  else{
    desired=eye.clone().add(V(Math.sin(yaw)*3.15,0,Math.cos(yaw)*3.15));
    const dir=desired.clone().sub(eye);const length=dir.length();dir.normalize();
    const hit=hitsAt(eye,dir,length,cameraColliders).find(h=>h.object.visible);
    const allowed=hit?Math.max(.28,hit.distance-.18):length;
    cameraDistance=snap||allowed<cameraDistance?allowed:THREE.MathUtils.damp(cameraDistance,allowed,5,dt);
    desired=eye.clone().addScaledVector(dir,cameraDistance);
  }
  const factor=snap?1:1-Math.exp(-dt*(firstPerson?25:9));
  camera.position.lerp(desired,factor);camTarget.lerp(target,factor);camera.lookAt(camTarget);
  if(playing&&!openHouse&&!driving){
    // Web de Sergio Forés: en primera persona la cámara respira, unos milímetros arriba y abajo, como quien está de pie.
    camera.position.y=eye.y+(firstPerson&&!CALM?Math.sin(elapsed*1.4)*(meta?.breathM??.004):0);
    if(!firstPerson){
      const dir=camera.position.clone().sub(eye),length=dir.length();dir.normalize();
      const hit=hitsAt(eye,dir,length,cameraColliders).find(h=>h.object.visible);
      if(hit)camera.position.copy(eye).addScaledVector(dir,Math.max(.22,hit.distance-.15));
    }
    camera.lookAt(camTarget);
  }
}
function updateMap(){
  const cv=$('minimap'),ctx=cv.getContext('2d'),w=cv.width,h=cv.height;
  ctx.clearRect(0,0,w,h);const bounds=meta.mapBounds??[-10,-10,16,11];
  const scale=Math.min((w-24)/(bounds[2]-bounds[0]),(h-20)/(bounds[3]-bounds[1]));
  const x=v=>12+(v-bounds[0])*scale,z=v=>10+(v-bounds[1])*scale;
  ctx.strokeStyle='#9ab4a680';ctx.lineWidth=1.5;
  ctx.beginPath();for(const line of mapSegments){ctx.moveTo(x(line[0]),z(line[1]));ctx.lineTo(x(line[2]),z(line[3]));}ctx.stroke();
  for(const p of POIS){const t=p.three??[p.pos[0],p.pos[2],-p.pos[1]];if(Math.abs(t[1]-player.y)>1.5)continue;
    ctx.beginPath();ctx.arc(x(t[0]),z(t[2]),visited.has(p.name)?3:2,0,7);ctx.fillStyle=visited.has(p.name)?'#c2d69a':'#708e80';ctx.fill();}
  ctx.save();ctx.translate(x(player.x),z(player.z));ctx.rotate(-yaw);ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(5.5,6);ctx.lineTo(0,3);ctx.lineTo(-5.5,6);ctx.closePath();ctx.fillStyle='#e6f4a8';ctx.shadowColor='#d6ec9e';ctx.shadowBlur=10;ctx.fill();ctx.restore();
}
function updateHUD(){
  let closest=null,distance=Infinity;
  for(const p of POIS){const q=p.three?V(...p.three):b2t(p.pos);let d=Math.hypot(q.x-player.x,q.z-player.z)+Math.abs(q.y-player.y)*4;if(d<distance){distance=d;closest=p;}}
  if(closest){$('place').textContent=distance<5?closest.name:'Jardín';if(distance<2.1&&!visited.has(closest.name)){visited.add(closest.name);document.querySelector(`[data-place="${POIS.indexOf(closest)}"]`)?.classList.add('visited');}}
  $('explored').textContent=`${visited.size} / ${POIS.length} lugares`;
  const hb=meta.houseBoundsBlender,inHouse=!hb||(player.x>hb[0][0]-1&&player.x<hb[1][0]+1&&-player.z>hb[0][1]-1&&-player.z<hb[1][1]+1);
  $('level').textContent=!inHouse?'Calle y alrededores':player.y>2.3?'Cubierta':player.y<-1.5?'Sótano':'Planta principal';
  const nearCar=carCanEnter();
  if(nearCar&&!carNear)toast(matchMedia('(pointer:coarse)').matches?'Toca Conducir para subir al coche':'Pulsa E para subir al coche');
  carNear=nearCar;
  $('touchCar').classList.toggle('hidden',!(nearCar||driving));$('touchCar').textContent=driving?'Bajar':'Conducir';
  const near=!driving&&!nearCar&&!seat&&!climbMotion&&grounded&&['stand','look'].includes(rest.state)&&!!chairDownAction&&nearbySeats(.8).length>0&&seatHere();
  if(near&&!seatNear){const lie=loungerNear();toast(matchMedia('(pointer:coarse)').matches?(lie?'Toca Tumbarse para tumbarte':'Toca Sentarse para sentarte'):(lie?'Pulsa E para tumbarte':'Pulsa E para sentarte'));}
  seatNear=near;
  $('touchSit').classList.toggle('hidden',!(near||(seat&&rest.state!=='chairUp')));$('touchSit').textContent=seat?'Levantarse':near&&loungerNear()?'Tumbarse':'Sentarse';
  const canClimbHere=!climbMotion&&climbCooldown<=0&&!!findAuthoredClimb();
  $('touchJump').textContent=driving?'Freno':climbMotion?'Soltar':canClimbHere?'Subir':'Saltar';
  $('touchJump').setAttribute('aria-label',climbMotion?'Soltarse del muro':canClimbHere?'Subir al techo':'Saltar');
  if(driving)$('modeLabel').textContent=`Conduciendo · ${Math.round(Math.abs(car.state.v)*3.6)} km/h · E para bajar`;
  else if(climbMotion)$('modeLabel').textContent=climbView?.phase==='mantle'?'Superando el borde':'Trepando · X para soltarte';
  else{
    $('modeLabel').textContent=canClimbHere?'Espacio · subir al techo':openHouse?'Casa abierta · puedes seguir caminando':firstPerson?'Desde los ojos de Sergio':'Siguiendo a Sergio';
  }
  updateMap();
}
function cameraMode(){if(meta.soloPrimeraPersona)return;firstPerson=!firstPerson;openHouse=false;setRoof(false);$('cameraBtn').setAttribute('aria-pressed',String(firstPerson));$('cameraBtn').innerHTML=`<span>◉</span> ${firstPerson?'Seguir a Sergio':'Primera persona'} <kbd>C</kbd>`;$('modeLabel').textContent=firstPerson?'Desde los ojos de Sergio':'Siguiendo a Sergio';updateCamera(.1,true);}
function setRoof(value){if(openHouse!==value)sunFar.shadow.needsUpdate=true;openHouse=value;for(const m of roofs)m.visible=!value;$('roofBtn').setAttribute('aria-pressed',String(value));$('modeLabel').textContent=value?'Casa abierta · puedes seguir caminando':firstPerson?'Desde los ojos de Sergio':'Siguiendo a Sergio';}
// Web de Sergio Forés: los lugares viven en el menú único (se despliega al pasar el cursor; M o un toque lo fijan).
function togglePlaces(force){const open=$('menu').classList.toggle('abierto',force);$('menuBtn').setAttribute('aria-expanded',String(open));if(open)$('help').classList.add('hidden');resetKeys();if(!open)canvas.focus();}
$('menuBtn').onclick=()=>togglePlaces();document.addEventListener('pointerdown',e=>{if($('menu').classList.contains('abierto')&&!$('menu').contains(e.target))togglePlaces(false);});
function resetKeys(){for(const k in keys)keys[k]=false;touchMove.x=touchMove.y=0;resetLocomotion(motion);gaitPhase=0;lastGaitDistance=0;accumulator=0;}
// Web de Sergio Forés (Sergio, 12/12/2026: «tras cargarse la pagina debe abrirse automaticamente en lugar de tener que
// clicar en un boton ENTRAR»): entrar() se llama sola al acabar la carga; el botón queda para Recargar o Web clásica si falla.
// Web de Sergio Forés (13/12/2026: «añade animación cuando termina el loading de transición al entorno 3d»): la portada
// se funde (web.css, .intro.saliendo) mientras la cámara se acerca, de un campo más abierto al suyo.
const transicionEntrada=()=>{
  const intro=$('intro'),quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,DURA=1800,ABRE=16,t0=performance.now();
  intro.classList.add('saliendo');setTimeout(()=>{intro.classList.add('hidden');intro.classList.remove('saliendo');},quieto?50:1500);
  if(quieto)return;
  const paso=()=>{const k=Math.min(1,(performance.now()-t0)/DURA),e=1-(1-k)**3;camera.fov=fovFor(camera.aspect)+ABRE*(1-e);camera.updateProjectionMatrix();if(k<1)requestAnimationFrame(paso);};
  paso();
};
const entrar=()=>{if(!ready||playing)return;playing=true;document.body.classList.add('tour-active');transicionEntrada();$('hud').classList.remove('hidden');goToStart(true);canvas.tabIndex=0;canvas.focus();
  const tactil=matchMedia('(pointer:coarse)').matches;
  // La guía animada de controles (guia-teclas.js), según el dispositivo; si no carga, el aviso de texto.
  const aviso=()=>toast(seat?(tactil?'Mueve el círculo para levantarte y caminar · arrastra para mirar':'↑ ↓ para levantarte y caminar · ← → para girar · arrastra para mirar')
    :(tactil?'Mueve el círculo para caminar · arrastra para mirar':'↑ ↓ para caminar · ← → para girar · arrastra para mirar'),7000);
  import('./guia-teclas.js'+VER()).then(m=>m.mostrar({sentado:!!seat}),aviso);};
$('start').onclick=entrar;
$('cameraBtn').onclick=cameraMode;$('roofBtn').onclick=()=>setRoof(!openHouse);
$('placesBtn').onclick=()=>{$('help').classList.add('hidden');togglePlaces();};$('closePlaces').onclick=()=>togglePlaces(false);$('placesTop')?.addEventListener('click',()=>{$('help').classList.add('hidden');togglePlaces();});
$('resetBtn').onclick=()=>goToStart();
$('helpBtn').onclick=()=>{const hidden=$('help').classList.toggle('hidden');if(!hidden){$('places').classList.add('hidden');$('placesBtn').setAttribute('aria-expanded','false');$('menu').classList.remove('abierto');$('closeHelp').focus();}resetKeys();if(hidden)canvas.focus();};$('closeHelp').onclick=()=>$('help').classList.add('hidden');
$('lightBtn').onclick=()=>nextLightPreset();
for(const id of ['cameraBtn','roofBtn','resetBtn','lightBtn','closeHelp','closePlaces'])$(id).addEventListener('click',()=>{$('help').classList.add('hidden');canvas.focus();});
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Pantalla completa no disponible');}finally{canvas.focus();}};
if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='Escape'){$('help').classList.add('hidden');$('menu').classList.remove('abierto');$('places').classList.add('hidden');$('placesBtn').setAttribute('aria-expanded','false');resetKeys();if(playing)canvas.focus();return;}
  if(!playing||e.target.matches('input,select,textarea')||(e.code==='Space'&&e.target.matches('button')))return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.code==='Space'&&e.repeat)return;
  keys[e.code]=true;if(e.repeat)return;
  // Keep a brief press until the next simulation step even if keyup arrives
  // first on a slow frame. resetKeys also clears this one-shot request.
  if(e.code==='Space')keys.jumpRequested=true;
  if(e.code==='KeyC')cameraMode();if(e.code==='KeyT'&&!meta.soloPrimeraPersona)setRoof(!openHouse);if(e.code==='KeyM')togglePlaces();if(e.code==='KeyR')goToStart();
  if(e.code==='KeyX')releaseClimb();if(e.code==='KeyE'&&!carAction())toggleSeat();if(e.code==='KeyL')nextLightPreset();
});window.addEventListener('keyup',e=>keys[e.code]=false);window.addEventListener('blur',resetKeys);
document.addEventListener('visibilitychange',()=>{resetKeys();lastFrame=performance.now();});
canvas.addEventListener('pointerdown',e=>{if(!playing||drag)return;canvas.focus();drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;yaw-=(e.clientX-drag.x)*.006;pitch=THREE.MathUtils.clamp(pitch-(e.clientY-drag.y)*.004,-.55,.9);drag.x=e.clientX;drag.y=e.clientY;});
// Trackpad (dos dedos) y rueda: mirar alrededor, como arrastrando la escena (Sergio, 13/12/2026: «un pc con ratón no
// navega igual que un ipad o un macbook con trackpad»). El pellizco (ctrl) se deja al navegador.
canvas.addEventListener('wheel',e=>{if(!playing||e.ctrlKey)return;e.preventDefault();const k=e.deltaMode?16:1;yaw+=e.deltaX*k*.003;pitch=THREE.MathUtils.clamp(pitch+e.deltaY*k*.002,-.55,.9);},{passive:false});
// Con dos dedos en la escena manda el primero; el segundo ni lo sustituye ni lo suelta.
for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,e=>{if(drag?.id===e.pointerId)drag=null;});
const stick=$('joystick');let stickId=null;
stick.addEventListener('pointerdown',e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);});
stick.addEventListener('pointermove',e=>{if(stickId!==e.pointerId)return;const r=stick.getBoundingClientRect();const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;const len=Math.max(35,Math.hypot(dx,dy));touchMove={x:dx/len,y:-dy/len};stick.firstElementChild.style.transform=`translate(${touchMove.x*28}px,${-touchMove.y*28}px)`;});
function releaseStick(){stickId=null;touchMove={x:0,y:0};stick.firstElementChild.style.transform='';}stick.addEventListener('pointerup',releaseStick);stick.addEventListener('pointercancel',releaseStick);
// Los botones táctiles responden al tocar y no al «click»: con un dedo en el mando, el toque de otro dedo no
// genera click, y no se podría saltar andando. El click queda para el teclado y los lectores de pantalla.
function alTocar(id,fn){
  const b=$(id);let ultimo=-1e4;
  b.addEventListener('pointerdown',e=>{if(e.button>0)return;ultimo=performance.now();fn();});
  for(const t of ['pointerup','pointercancel'])b.addEventListener(t,()=>ultimo=performance.now());
  b.addEventListener('click',()=>{if(performance.now()-ultimo>500)fn();});
}
alTocar('touchJump',()=>{if(climbMotion)releaseClimb();else keys.jumpRequested=true;});
alTocar('touchSit',()=>{toggleSeat();canvas.focus();});
$('touchCar').onclick=()=>{carAction();canvas.focus();};
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.fov=fovFor(camera.aspect);camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);post?.setSize();});

// Espejos que reflejan (Sergio, 05/12: «los espejos de los baños deben reflejar»). Solo juego: un plano sobre la cara
// del espejo que pinta la escena vista desde la cámara reflejada (como el Reflector de three). Se renderiza solo el
// espejo más cercano a Sergio, a menos de meta.mirrors.near metros y con la cámara delante.
const MIRROR=/^espejo/i;
const MIRROR_VS=`uniform mat4 textureMatrix;varying vec4 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){vUv=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#include <logdepthbuf_vertex>
}`;
const MIRROR_FS=`uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;
#include <logdepthbuf_pars_fragment>
void main(){
#include <logdepthbuf_fragment>
vec4 base=texture2DProj(tDiffuse,vUv);gl_FragColor=vec4(base.rgb*color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function setupMirrors(root){
  const cfg=meta.mirrors??{},found=[];
  root.traverse(m=>{if(m.isMesh&&MIRROR.test(m.name))found.push(m);});
  for(const m of found){
    m.updateMatrixWorld(true);
    // The mirror may be turned in plan (espejo_bano, ~16°): its normal is the area-weighted normal of its largest faces.
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry,pos=g.attributes.position,tris=[];
    const A=V(),B=V(),C=V(),e1=V(),e2=V();
    for(let i=0;i<pos.count;i+=3){
      A.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);B.fromBufferAttribute(pos,i+1).applyMatrix4(m.matrixWorld);C.fromBufferAttribute(pos,i+2).applyMatrix4(m.matrixWorld);
      const n=e1.subVectors(B,A).cross(e2.subVectors(C,A)).clone(),area=n.length()/2;if(area<1e-7)continue;
      tris.push({n:n.normalize(),area,p:[A.clone(),B.clone(),C.clone()]});
    }
    if(!tris.length)continue;
    const big=tris.reduce((x,y)=>y.area>x.area?y:x).n,normal=V();
    for(const t of tris){const d=t.n.dot(big);if(Math.abs(d)>.95)normal.addScaledVector(t.n,t.area*Math.sign(d));}
    normal.y=0;if(normal.lengthSq()<1e-6)continue;normal.normalize();
    const centre=new THREE.Box3().setFromObject(m).getCenter(V());
    // The room is the side with more free space (rays at three heights, ignoring the mirror, its LED and its cabinet).
    const ray=new THREE.Raycaster();ray.far=4;const others=colliders.filter(c=>!/espejo|mueble_lavabo/i.test(meshName(c)));
    const free=dir=>{let sum=0;for(const dy of [-.25,0,.25]){ray.set(centre.clone().add(V(0,dy,0)).addScaledVector(dir,.02),dir);const h=ray.intersectObjects(others,false)[0];sum+=h?h.distance:4;}return sum;};
    if(free(normal)<free(normal.clone().negate()))normal.negate();
    const u=V(0,1,0).cross(normal).normalize(),up=V(0,1,0);
    let frontArea=0,front=-Infinity,umin=Infinity,umax=-Infinity,vmin=Infinity,vmax=-Infinity;
    for(const t of tris){if(t.n.dot(normal)<.95)continue;frontArea+=t.area;for(const q of t.p){front=Math.max(front,q.dot(normal));const a=q.dot(u),c=q.y;umin=Math.min(umin,a);umax=Math.max(umax,a);vmin=Math.min(vmin,c);vmax=Math.max(vmax,c);}}
    if(g!==m.geometry)g.dispose();
    const width=(umax-umin)*(cfg.inset??.97),height=(vmax-vmin)*(cfg.inset??.97);
    if(!(width>.1&&height>.1))continue;
    // Round or oval glass covers ~π/4 of its box; a rectangle, all of it.
    const round=frontArea/((umax-umin)*(vmax-vmin))<.86;
    const geometry=round?new THREE.CircleGeometry(.5,64).scale(width,height,1):new THREE.PlaneGeometry(width,height);
    const res=cfg.resolution??768,aspect=width/height;
    const rt=new THREE.WebGLRenderTarget(aspect>=1?res:Math.round(res*aspect),aspect>=1?Math.round(res/aspect):res,{type:THREE.HalfFloatType,samples:4});
    const material=new THREE.ShaderMaterial({name:'espejo_reflejo',uniforms:{color:{value:new THREE.Color(cfg.tint??0xe8ecec)},tDiffuse:{value:rt.texture},textureMatrix:{value:new THREE.Matrix4()}},vertexShader:MIRROR_VS,fragmentShader:MIRROR_FS});
    const mesh=new THREE.Mesh(geometry,material);mesh.name=m.name+'_reflejo';
    // Plane point: front face, centred on its extent (u along the wall, y up); 3 mm in front of the glass.
    const along=centre.dot(u),off=(umin+umax)/2-along;
    mesh.position.copy(centre).addScaledVector(u,off).addScaledVector(normal,front+.003-centre.dot(normal));mesh.position.y=(vmin+vmax)/2;
    mesh.quaternion.setFromUnitVectors(V(0,0,1),normal);mesh.updateMatrixWorld(true);
    mesh.visible=false;scene.add(mesh);mirrors.push({mesh,rt,normal,round,source:m.name,camera:new THREE.PerspectiveCamera()});
    // Far away the mirror is polished metal: the room capture (captureReflections) gives it a believable sheen.
    m.material=new THREE.MeshStandardMaterial({name:'espejo_lejos',color:0xd8dcdc,metalness:1,roughness:.04});
  }
}
const mirrorDrawables=[],mirrorAway=[],mirrorSphere=new THREE.Sphere();
function renderMirror(){
  if(!mirrors.length)return;
  const near=meta.mirrors?.near??5,p=playing?player:camera.position;
  let best=null,bd=near;
  for(const M of mirrors){
    const c=M.mesh.position,d=Math.hypot(c.x-p.x,c.z-p.z);
    const toCam=V().subVectors(camera.position,c);
    if(d<bd&&toCam.dot(M.normal)>0&&Math.abs(p.y+1-c.y)<2.5){best=M;bd=d;}
  }
  for(const M of mirrors)M.mesh.visible=M===best;
  if(!best)return;
  const M=best,c=M.mesh.position,n=M.normal,cam=M.camera;
  camera.updateMatrixWorld();
  const camPos=V().setFromMatrixPosition(camera.matrixWorld),rot=new THREE.Matrix4().extractRotation(camera.matrixWorld);
  const view=V().subVectors(c,camPos).reflect(n).negate().add(c);
  const look=V(0,0,-1).applyMatrix4(rot).add(camPos),target=V().subVectors(c,look).reflect(n).negate().add(c);
  cam.position.copy(view);cam.up.set(0,1,0).applyMatrix4(rot).reflect(n);cam.lookAt(target);
  cam.near=camera.near;cam.far=camera.far;cam.updateMatrixWorld();cam.projectionMatrix.copy(camera.projectionMatrix);
  const tm=M.mesh.material.uniforms.textureMatrix.value;
  tm.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(M.mesh.matrixWorld);
  // Oblique near plane on the mirror: nothing behind the wall gets into the reflection.
  const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(n,c).applyMatrix4(cam.matrixWorldInverse);
  const clip=new THREE.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),e=cam.projectionMatrix.elements;
  const q=new THREE.Vector4((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
  clip.multiplyScalar(2/clip.dot(q));e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
  const prevTarget=renderer.getRenderTarget(),prevShadow=renderer.shadowMap.autoUpdate;
  M.mesh.visible=false;renderer.shadowMap.autoUpdate=false;
  // The reflection only shows the room (11/12): it redrew the whole house, ~630 calls a frame near a mirror. The
  // oblique near plane bends the far plane, so the camera's far cannot cut it; what lies beyond reach is hidden
  // for this pass only.
  const reach=meta.mirrors?.reach??10,away=mirrorAway;away.length=0;
  if(frame%30===0||!mirrorDrawables.length){mirrorDrawables.length=0;scene.traverse(o=>{if(o.isMesh&&o!==M.mesh)mirrorDrawables.push(o);});}
  for(const o of mirrorDrawables){if(!o.visible||!o.geometry)continue;const g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
    mirrorSphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);if(mirrorSphere.center.distanceTo(c)-mirrorSphere.radius>reach){o.visible=false;away.push(o);}}
  renderer.setRenderTarget(M.rt);renderer.clear();renderer.render(scene,cam);
  for(const o of away)o.visible=true;
  renderer.setRenderTarget(prevTarget);renderer.shadowMap.autoUpdate=prevShadow;M.mesh.visible=true;M.rendered=true;
}
const poolTinted=new WeakSet();
function poolDepthTint(material){
  if(poolTinted.has(material))return;poolTinted.add(material);
  const P=meta.poolFinish??{},previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
  const u={uPoolSurface:{value:P.surfaceY??.016},uPoolAbsorb:{value:new THREE.Vector3(...(P.absorb??[.55,.16,.07]))},
    uPoolDeep:{value:new THREE.Color().setRGB(...(P.deepColor??[.015,.2,.34]))},uPoolScatter:{value:P.scatter??.2}};
  material.onBeforeCompile=(sh,r)=>{previous?.call(material,sh,r);Object.assign(sh.uniforms,u);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vPoolY;').replace('#include <project_vertex>','#include <project_vertex>\nvPoolY=(modelMatrix*vec4(transformed,1.)).y;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vPoolY;uniform float uPoolSurface,uPoolScatter;uniform vec3 uPoolAbsorb,uPoolDeep;')
      .replace('#include <map_fragment>','#include <map_fragment>\n{float pd=max(uPoolSurface-vPoolY,0.);diffuseColor.rgb=mix(uPoolDeep,diffuseColor.rgb*exp(-pd*uPoolAbsorb),exp(-pd*uPoolScatter));}');};
  material.customProgramCacheKey=()=>key+'|pool-depth';material.needsUpdate=true;
}
// Pool water ripples: a sum of travelling waves bends the surface normal, so reflections and the refracted floor wobble
// like water instead of reading as a glass sheet (Sergio, 05/12: «el agua debe estar un poco en movimiento»).
const rippleTime={value:0},rippleAmp={value:0},rippleCenter={value:new THREE.Vector2()};let rippleActivity=0,poolBox=null;const poolRay=new THREE.Raycaster(),poolRayOrigin=new THREE.Vector3(),poolRayDown=new THREE.Vector3(0,-1,0);
function waterRipples(material){
  if(material.userData.ripples)return;material.userData.ripples=true;
  const R=meta.poolFinish?.ripples??{},previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
  const u={uRippleTime:rippleTime,uRippleAmp:rippleAmp,uRippleCenter:rippleCenter,uRippleCalm:{value:R.calm??.25},uRippleRing:{value:R.ring??.05},uRippleSlope:{value:R.slope??1},uRippleSpeed:{value:R.speed??.55}};
  material.onBeforeCompile=(sh,r)=>{previous?.call(material,sh,r);Object.assign(sh.uniforms,u);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vRipplePos;').replace('#include <project_vertex>','#include <project_vertex>\nvRipplePos=(modelMatrix*vec4(transformed,1.)).xz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vRipplePos;uniform float uRippleTime,uRippleSlope,uRippleSpeed,uRippleAmp,uRippleCalm,uRippleRing;uniform vec2 uRippleCenter;
void rippleWave(inout vec2 g,vec2 p,float t,vec2 d,float len,float slope){d=normalize(d);float k=6.2831853/len;g+=slope*cos(dot(d,p)*k-t*sqrt(9.81*k))*d;}
vec2 rippleGrad(vec2 p,float t){vec2 g=vec2(0.);
  rippleWave(g,p,t,vec2(1.,.35),1.7,.030);rippleWave(g,p,t,vec2(-.4,1.),1.1,.026);rippleWave(g,p,t,vec2(.8,-.6),.62,.020);
  rippleWave(g,p,t,vec2(-.9,-.3),.37,.015);rippleWave(g,p,t,vec2(.2,.95),.23,.011);return g;}`)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{float t=uRippleTime*uRippleSpeed;vec2 g=rippleGrad(vRipplePos,t)*uRippleSlope*mix(uRippleCalm,1.,uRippleAmp);vec2 dc=vRipplePos-uRippleCenter;float rr=length(dc)+1e-4;g+=uRippleAmp*uRippleSlope*uRippleRing*cos(rr*9.-t*7.)*exp(-rr*.7)*(dc/rr);normal=normalize(normal+(viewMatrix*vec4(-g.x,0.,-g.y,0.)).xyz);}');};
  material.customProgramCacheKey=()=>key+'|ripples';material.needsUpdate=true;
}
function meshName(m){return [m.name,m.parent?.name,m.userData.sourceName].filter(Boolean).join(' ');}
function matchesSourceName(m,name){const sanitized=THREE.PropertyBinding.sanitizeNodeName(name);return [m.name,m.parent?.name,m.userData.sourceName,m.userData.name,m.parent?.userData.name].some(n=>n===name||n===sanitized);}
function architectureDoorRooms(){
  // Measured room footprints in Blender XY; feet-height bounds exclude basement and roof.
  return [{"name":"Dormitorio principal","doors":["puerta_dormitorio_principal"],"polygonBlenderXY":[[8.475,-4.3],[8.375,-3.475],[8.375,-0.75],[8.475,-0.025],[12.275,0.0],[12.275,-4.3]],"feetZRange":[-0.35,1.6]},{"name":"Dormitorio Teo","doors":["puerta_dormitorio_norte","hoja_corredera_dormitorio_patio"],"polygonBlenderXY":[[-6.675,0.925],[-6.675,4.125],[-3.825,4.125],[-3.7,1.4],[-3.825,0.925]],"feetZRange":[-0.35,1.6]},{"name":"Baño principal","doors":["puerta_bano_principal"],"polygonBlenderXY":[[11.0,1.775],[10.15,2.0],[9.075,2.325],[8.75,2.425],[9.525,5.125],[11.6,4.525],[11.6,3.675]],"feetZRange":[-0.35,1.6]},{"name":"Lavandería","doors":["puerta_lavanderia"],"polygonBlenderXY":[[-4.946,6.303],[-4.145,9.09],[-5.691,9.535],[-5.805,9.531],[-6.538,6.981],[-6.384,6.728]],"feetZRange":[-0.35,1.6]},{"name":"Baño del pasillo","doors":["puerta_bano_oeste"],"polygonBlenderXY":[[-3.209,5.804],[-2.406,8.589],[-4.108,9.079],[-4.158,8.907],[-4.907,6.292]],"feetZRange":[-0.35,1.6]},{"name":"Dormitorio Otto","doors":["puerta_dormitorio_sur"],"polygonBlenderXY":[[-6.675,-2.15],[-3.825,-2.15],[-3.825,0.825],[-6.675,0.825]],"feetZRange":[-0.35,1.6]},{"name":"Garaje","doors":["puerta_garaje_parking"],"polygonBlenderXY":[[11.746,-4.651],[11.746,-8.151],[6.112,-8.151],[6.112,-4.651]],"feetZRange":[-0.35,1.6]},{"name":"Sótano","doors":["puerta_instalaciones"],"polygonBlenderXY":[[8.146,-0.112],[8.145,1.083],[9.417,5.505],[13.793,4.246],[13.796,-0.112]],"feetZRange":[-3.3,-1.7]}];
}
// Baked light (Cycles, pipeline/luz_*.py): sky and bounced light on the fixed architecture, in three.js light
// units, on a second UV set. The sun stays real-time so Sergio keeps his shadow; on these surfaces the map
// replaces the open-sky ambient (it already knows where walls and roofs hide the sky).
const bakedLightChunk=THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );','');
let bakedLight=0,bakedMaterials=[];
function applyBakedLight(root,map,intensity){
  const lit=new Map();let meshes=0;
  root.traverse(m=>{
    if(!m.isMesh||!m.geometry.attributes.uv1)return;
    const convert=material=>{
      if(lit.has(material))return lit.get(material);
      const baked=material.clone(),previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
      baked.lightMap=map;baked.lightMapIntensity=intensity;
      if(baked.emissive&&/estuco_blanco/i.test(material.name))baked.emissive.set(0);// the map now carries the real bounce
      baked.onBeforeCompile=(shader,r)=>{previous?.call(material,shader,r);shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',bakedLightChunk);};
      baked.customProgramCacheKey=()=>'baked-light|'+key;
      lit.set(material,baked);return baked;
    };
    m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
  });
  bakedMaterials=[...lit.values()];
  return meshes;
}
// Light probes from the baked floor (pipeline/luz_aplicar.py): per 0.5 m cell and storey, the sky+bounce light
// relative to the open roof. What has no light map (furniture, Sergio) gets its sky ambient scaled by it, and the
// exposure opens up indoors the way eyes and cameras do.
let probeAt=null,avatarAmbient=[],ambientNow=1,baseExposure=1;let zoneAdapt=.5,zoneMax=3.2;
function makeProbeLookup(p){
  const levels=p.niveles.map(l=>({z:l.zSuelo,v:l.valores}));
  return (bx,by,bz)=>{// Blender coordinates
    const ix=Math.floor((bx-p.origen[0])/p.paso),iy=Math.floor((by-p.origen[1])/p.paso);
    if(ix<0||iy<0||ix>=p.nx||iy>=p.ny)return 1;
    let level=null;for(const l of levels)if(l.z<=bz+.3&&(!level||l.z>level.z))level=l;
    const f=level?level.v[iy*p.nx+ix]:-1;return f<0?1:f;
  };
}
// meta.lightmap.ambiente: the baked light of a room was raised by `factor` (herramientas/luz_ambiente.py; Sergio,
// 12/12/2026: «sube la luz ambiental dentro del estudio, se ve muy oscuro ahí»). What takes its light from the probes
// (paintings, furniture, Sergio) is raised here with the same count. The exposure keeps reading the probes as they
// were baked: if it saw the raised light the eye would close and the room would look the same.
function ambientBoost(bx,by,bz){// Blender coordinates
  const a=meta?.lightmap?.ambiente;if(!a)return 1;
  const [x0,y0,x1,y1]=a.caja,[rO,rS,rE,rN]=a.rampa,T=.02,RZ=.05;
  const ux=Math.max((x0-T-bx)/rO,(bx-x1-T)/rE,0),uy=Math.max((y0-T-by)/rS,(by-y1-T)/rN,0),uz=Math.max((-T-bz)/RZ,(bz-a.alto-T)/RZ,0);
  const t=Math.min(1,Math.hypot(ux,uy,uz));return 1+(a.factor-1)*(1-t*t*(3-2*t));
}
// Scales the sky light (IBL irradiance and reflection) a material receives; works for the Lambert furniture too.
function probeAmbient(material,value,source=material){
  const previous=source.onBeforeCompile,key=source.customProgramCacheKey?.()??'',u={value};
  material.userData.probeAmbient=u;
  material.onBeforeCompile=(sh,r)=>{previous?.call(source,sh,r);sh.uniforms.probeAmbient=u;
    // Indoors the bounce off floor and walls lights furniture from every side, not only from the sky above: every
    // face gets at least the light of an upward face (meta.lightmap.furnitureFill), or sofa fronts read black.
    const fill=(meta.lightmap?.furnitureFill??1).toFixed(3);
    sh.fragmentShader='uniform float probeAmbient;\n'+sh.fragmentShader.replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( STANDARD )\n\t{vec3 upIrradiance=getIBLIrradiance(normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));iblIrradiance=mix(iblIrradiance,max(iblIrradiance,upIrradiance),'+fill+');}\n#endif\n\tiblIrradiance*=probeAmbient;\n#if defined( RE_IndirectSpecular )\n\tradiance*=probeAmbient;\n#endif');};
  material.customProgramCacheKey=()=>'probe-fill|'+key;material.needsUpdate=true;return u;
}
function applyProbeAmbient(root){
  const scaled=new Map(),box=new THREE.Box3(),centre=new THREE.Vector3();let meshes=0;
  // One piece of furniture made of modules (a sectional sofa) shares one light: each module sampling its own probe
  // made half the sofa read darker than the rest (Sergio, 05/12). Group members take the group's brightest probe.
  const groups=(meta.furnitureLightGroups??[]).map(g=>({re:new RegExp(g.match,'i'),max:0})),todo=[];
  root.traverse(m=>{
    if(!m.isMesh||m.geometry.attributes.uv1)return;
    box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
    const f=probeAt(centre.x,-centre.z,box.min.y),g=groups.find(g=>g.re.test(meshName(m)));if(g)g.max=Math.max(g.max,f);
    todo.push({m,f,g,boost:ambientBoost(centre.x,-centre.z,centre.y)});
  });
  for(const {m,f:own,g,boost} of todo){
    const probe=g?g.max:own,f=(probe>.97?1:probe)*boost;if(Math.abs(f-1)<.03)continue;
    const bucket=Math.max(.05,Math.round(f*20)/20);
    const convert=material=>{
      if(!(material.isMeshStandardMaterial||material.isMeshLambertMaterial||material.isMeshPhongMaterial)||/cristal|glass|vidrio|agua/i.test(material.name))return material;
      const key=material.uuid+bucket;if(!scaled.has(key)){const c=material.clone();probeAmbient(c,bucket,material);scaled.set(key,c);}
      return scaled.get(key);
    };
    m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
  }
  return meshes;
}
// Real reflections: two HDR cube maps captured in the game itself at load (lit by the baked light), one in the
// living room and one in the patio. Glass, pool, polished concrete and other glossy PBR materials reflect the one
// of their zone instead of the open sky; what is outside both zones keeps the sky.
let reflections=null;
function captureReflections(){
  const R=meta.reflections??{},size=R.size??256,pmrem=new THREE.PMREMGenerator(renderer);
  const zones=(R.zones??[{name:'interior',place:'Salón'},{name:'patio',place:'Patio y piscina'}]).map(z=>{
    const poi=POIS.find(p=>p.name===z.place);if(!poi)return null;
    const at=(poi.three?V(...poi.three):b2t(poi.pos)).add(V(0,z.height??1.5,0));return {...z,at};
  }).filter(Boolean);
  if(!zones.length)return null;
  // What would not belong in a reflection: Sergio, and thin glass (blended in linear HDR it would whiten the view).
  const t0=performance.now();
  shootReflections(zones,size,pmrem);
  pmrem.dispose();
  // Assign: interior where the baked probe says the sky is mostly hidden; patio within its radius; glass and
  // water near the patio take the patio (they are seen from it).
  const byZone=Object.fromEntries(zones.map(z=>[z.name,z])),box=new THREE.Box3(),centre=V(),clones=new Map();let meshes=0;
  const radius=R.patioRadius??11,indoor=R.indoorBelow??.45;
  // Only what shines: glass, water, polished or metallic finishes and anything smoother than satin.
  const glossy=t=>t.isMeshStandardMaterial&&!t.envMap&&(t.roughness<.6||t.metalness>.3||/cristal|vidrio|agua|piscina|pulido|inox|acero|cromo|aluminio|metal/i.test(t.name));
  const mine=new Set();avatar?.traverse(o=>mine.add(o));   // Sergio walks everywhere: he keeps the sky and his probe
  scene.traverse(m=>{
    if(!m.isMesh||!m.visible||mine.has(m))return;
    const mats=Array.isArray(m.material)?m.material:[m.material];
    if(!mats.some(glossy))return;
    box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
    const sheer=mats.some(t=>/cristal|vidrio|agua|piscina/i.test(t.name));
    const nearPatio=byZone.patio&&Math.hypot(centre.x-byZone.patio.at.x,centre.z-byZone.patio.at.z)<radius;
    const f=probeAt?probeAt(centre.x,-centre.z,box.min.y):1;
    const zone=sheer&&nearPatio?byZone.patio:f<indoor?byZone.interior:nearPatio?byZone.patio:null;
    if(!zone||box.max.y<-.3)return;   // basement (wholly underground): no capture down there
    const convert=t=>{
      if(!glossy(t))return t;
      const key=t.uuid+zone.name;
      if(!clones.has(key)){
        const c=t.clone();c.onBeforeCompile=t.onBeforeCompile;c.customProgramCacheKey=t.customProgramCacheKey;
        c.envMap=zone.env;c.envMapIntensity=(R.intensity??1)*(t.userData.poolWater?meta.poolFinish?.waterEnv??1:1);
        // The capture already holds the room's light: the probe must not darken it a second time.
        if(t.userData.probeAmbient){const prev=t.onBeforeCompile;c.onBeforeCompile=(sh,r)=>{prev.call(t,sh,r);sh.uniforms.probeAmbient={value:1};};}
        clones.set(key,c);
      }
      return clones.get(key);
    };
    m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
  });
  reflectionState={zones,clones,size};
  return {zones:zones.map(z=>({name:z.name,at:z.at.toArray().map(v=>+v.toFixed(2))})),meshes,materials:clones.size,ms:Math.round(performance.now()-t0)};
}
let reflectionState=null;
function shootReflections(zones,size,pmrem){
  // What would not belong in a reflection: Sergio, and thin glass (blended in linear HDR it would whiten the view).
  const hidden=[];
  if(avatar){hidden.push([avatar,avatar.visible]);avatar.visible=false;}
  scene.traverse(m=>{if(m.isMesh&&m.visible&&(Array.isArray(m.material)?m.material:[m.material]).every(t=>t.transparent&&!(t.transmission>0))){hidden.push([m,true]);m.visible=false;}});
  for(const z of zones){
    const rt=new THREE.WebGLCubeRenderTarget(size,{type:THREE.HalfFloatType});
    const cam=new THREE.CubeCamera(.05,250,rt);cam.position.copy(z.at);scene.add(cam);cam.update(renderer,scene);scene.remove(cam);
    z.env=pmrem.fromCubemap(rt.texture).texture;rt.dispose();
  }
  for(const [o,v] of hidden)o.visible=v;
  renderer.setRenderTarget(null);
}
// Each hour of the sun lights the patio and the rooms differently: the captures are taken again.
function refreshReflections(){
  if(!reflectionState)return;
  const {zones,clones,size}=reflectionState,old=new Map(zones.map(z=>[z.name,z.env])),pmrem=new THREE.PMREMGenerator(renderer);
  shootReflections(zones,size,pmrem);pmrem.dispose();
  for(const c of clones.values())for(const z of zones)if(c.envMap===old.get(z.name))c.envMap=z.env;
  for(const t of old.values())t.dispose();
}
// Hours of the sun (L), the same as the Sol tab of the .blend: direction, strength and colour of the sun, the sky
// turned so its sun falls there, and the baked light of that hour (pipeline/luz_horas.sh). The probes stay the day's.
let lightPresets=[],lightIndex=0,daySun=null;const presetMaps=new Map();
async function presetLightmap(P){
  if(presetMaps.has(P.id))return presetMaps.get(P.id);
  const key='lightmap_'+P.id,bytes=window.__ASSETS__?.[key]?await decodeInlineAsset(window.__ASSETS__,key)
    :await fetch(ASSETS+P.lightmap).then(r=>{if(!r.ok)throw Error('Luz de '+P.name+' no disponible');return r.arrayBuffer();});
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
  let map;try{map=await new THREE.TextureLoader().loadAsync(url);}finally{URL.revokeObjectURL(url);}
  Object.assign(map,{flipY:false,colorSpace:THREE.SRGBColorSpace,channel:1,anisotropy:Math.min(4,renderer.capabilities.getMaxAnisotropy()),needsUpdate:true});
  presetMaps.set(P.id,map);return map;
}
async function setLightPreset(i,silent){
  const P=lightPresets[i];if(!P||!daySun)return;
  lightIndex=i;$('lightLabel').textContent=P.name;
  sunDirection.copy(V(...P.sunDirection).normalize());
  sun.intensity=daySun.intensity*P.sun/lightPresets[0].sun;
  if(i===0)sun.color.copy(daySun.color);else sun.color.setRGB(...P.sunColorLinear,THREE.LinearSRGBColorSpace);
  photographicEnvironment?.setLight?.(P.skyRotationDeg,P.clipHdrSun);
  if(bakedMaterials.length&&P.lightmapIntensity){
    try{const map=await presetLightmap(P);if(lightIndex!==i)return;
      // The reflection copies of baked materials carry the map too: every material with a light map changes.
      const all=new Set(bakedMaterials);scene.traverse(o=>{if(o.isMesh)for(const t of Array.isArray(o.material)?o.material:[o.material])if(t.lightMap)all.add(t);});
      for(const m of all){m.lightMap=map;m.lightMapIntensity=P.lightmapIntensity*(meta.lightmap.gain??1);}}
    catch(error){console.warn(error);}
  }
  sunFar.position.copy(SHADOW_FAR_CENTRE).addScaledVector(sunDirection,180);sunFar.updateMatrixWorld();sunFar.shadow.needsUpdate=true;
  updateSunShadow();refreshReflections();
  if(!silent)toast('Sol · '+P.name+(P.detail?' · '+P.detail:''));
}
function nextLightPreset(){if(lightPresets.length>1)setLightPreset((lightIndex+1)%lightPresets.length);}
function updateBakedAmbient(dt){
  if(!probeAt)return;
  const p=playing?player:camera.position,f=openHouse?1:probeAt(p.x,-p.z,p.y);// open house is seen from outside
  ambientNow+=(f-ambientNow)*Math.min(1,dt*2.5);
  for(const u of avatarAmbient)u.value=ambientNow*ambientBoost(p.x,-p.z,p.y+1);
  // Deep rooms lit only from the shaded side of the patio (the studios) let the eye adapt further (Sergio, 06/12:
  // «los estudios se ven muy oscuros en el juego»). meta.lightmap.zonas: Blender rectangles with their own limits.
  const zone=(meta.lightmap.zonas??[]).find(z=>p.x>=z.rect[0]&&p.x<=z.rect[2]&&-p.z>=z.rect[1]&&-p.z<=z.rect[3]);
  zoneAdapt+=((zone?.adaptation??meta.lightmap.adaptation??.4)-zoneAdapt)*Math.min(1,dt*2.5);
  zoneMax+=((zone?.maxAdaptation??meta.lightmap.maxAdaptation??2.6)-zoneMax)*Math.min(1,dt*2.5);
  renderer.toneMappingExposure=baseExposure*THREE.MathUtils.clamp(ambientNow**-zoneAdapt,1,zoneMax);
}
function prepareHouse(root){
  root.updateMatrixWorld(true);
  const vegetationCache=new WeakMap(),simpleMaterialCache=new Map(),roomZones=architectureDoorRooms();
  const architectureNames=new Set(meta.architectureMaterialNames??[]);
  const textureAnisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  function isArchitectureMaterial(material){
    return meta.architectureMaterials===true&&(material.userData.architecture===true||architectureNames.has(material.name));
  }
  const vegetationPattern=/grass|hierba|arbol|árbol|pino|arbusto|hojas|searsia|crystalline|vegetacion|vegetación|canas|cañas|flores|flower|(?:^|\s)(?:game_)?(?:mata_|matorral_|pampa_|olivo_|planta_|enredadera_|minipatio_canas|ramas_secas_)|alocasia|colocasia|cordyline|filodendro|palmito|palmera|strelitzia|lentisco|monstera|helecho|agave|aloe|cactus|suculenta|yuca|yucca|bambu|bambú|kentia|dracena|ficus/;   // plants are walked through (Sergio, 06/12: «las plantas no son obstáculos»)
  function isVegetation(object){
    if(!object)return false;if(vegetationCache.has(object))return vegetationCache.get(object);
    const value=object.userData.vegetation===true||object.userData.gameVegetation===true||object.userData.gameCategory==='vegetation'||vegetationPattern.test(meshName(object).toLowerCase())||isVegetation(object.parent);
    vegetationCache.set(object,value);return value;
  }
  function simpleMaterial(material){
    // The exported architectural finish keeps its PBR textures and parameters.
    if(isArchitectureMaterial(material))return material;
    if(simpleMaterialCache.has(material))return simpleMaterialCache.get(material);
    const plain=new THREE.MeshLambertMaterial({name:material.name,color:material.color??0xffffff,emissive:material.emissive??0x000000,opacity:material.opacity,transparent:material.transparent,vertexColors:false,side:THREE.DoubleSide});
    plain.depthWrite=!plain.transparent;simpleMaterialCache.set(material,plain);return plain;
  }
  root.traverse(m=>{
    if(!m.isMesh)return;const name=meshName(m),lower=name.toLowerCase();
    // Objects hidden in the game (e.g. the 3D hillside in front of the photographic horizon): no view, no collision.
    if((meta.hiddenObjects??[]).some(n=>matchesSourceName(m,n))){m.visible=false;m.castShadow=false;m.receiveShadow=false;return;}
    m.castShadow=true;m.receiveShadow=true;
    const fenceCollider=m.userData.fenceCollider||m.parent?.userData.fenceCollider;
    if(fenceCollider){m.visible=false;m.castShadow=false;m.receiveShadow=false;}
    if(meta.simpleMaterials)m.material=Array.isArray(m.material)?m.material.map(simpleMaterial):simpleMaterial(m.material);
    const materials=Array.isArray(m.material)?m.material:[m.material];
    for(const material of materials){
      const architecture=isArchitectureMaterial(material);
      if(architecture){
        // GLTFLoader assigns sRGB to color maps and linear space to data maps.
        // Keep those spaces, the baked relief, and the authored surface roughness.
        for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','clearcoatNormalMap','clearcoatRoughnessMap']){
          if(material[key])material[key].anisotropy=textureAnisotropy;
        }
      }else if(!meta.simpleMaterials){material.roughness=Math.max(material.roughness??.7,.35);if(material.map)material.map.anisotropy=4;}
      // Gravel from afar: the pebbles go sub-pixel and the tile reads as flat grey. A second, larger, rotated
      // sampling of the same texture adds patches of darker and lighter stone and hides the repeat.
      if(/grava/.test(material.name.toLowerCase())&&material.map&&!material.userData.gravelMacro){
        material.userData.gravelMacro=true;
        material.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          vec3 gMacro=texture2D(map,mat2(.8,-.6,.6,.8)*vMapUv*.17,3.).rgb,gMean=texture2D(map,vMapUv,14.).rgb;
          diffuseColor.rgb*=clamp(mix(1.,dot(gMacro,vec3(1))/max(dot(gMean,vec3(1)),1e-3),.8),.75,1.25);`);};
        material.customProgramCacheKey=()=>'gravel-macro';
      }
      // Texturas de la web (herramientas/texturas_web.py): cada una dice cada cuánto se repite, como fracción del
      // lado con el que el modelo trae las coordenadas. En los muros, además, una segunda lectura del color, más
      // grande y girada, aclara y oscurece por zonas para que no se vea la repetición cada 4 m.
      {const tile=material.userData.tile;if(tile){
        for(const key in tile)if(material[key])material[key].repeat.setScalar(tile[key]);
        if(/hormigon_impreso/.test(material.name.toLowerCase())&&material.map&&!material.userData.wallMacro){
          material.userData.wallMacro=true;
          // Las capas impresas miden 8 mm: a más de un par de metros caen por debajo de 3 píxeles y, al escalar la
          // imagen a la pantalla, baten (muaré). El relieve se lee un nivel de detalle más abajo, así las capas se
          // funden en liso antes de llegar ahí.
          const bias=(meta.wallLayerBias??1).toFixed(2);
          material.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
            vec3 wMacro=texture2D(map,mat2(.8,-.6,.6,.8)*vMapUv*.23,4.).rgb,wMean=texture2D(map,vMapUv,14.).rgb;
            diffuseColor.rgb*=clamp(mix(1.,dot(wMacro,vec3(1))/max(dot(wMean,vec3(1)),1e-3),.6),.9,1.1);`)
            .replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )',`texture2D( normalMap, vNormalMapUv, ${bias} )`));};
          material.customProgramCacheKey=()=>'wall-macro|'+bias;
        }
      }}
      // Interior white stucco: real-time light has no bounce, so a faint warm self-light stands in for it.
      // Procedural materials exported as a flat fallback grey: their Blender albedo, from the meta (procedural base colour has no glTF value).
      {const F=meta.flatMaterialColors?.[material.name];if(F&&material.color){material.color.setRGB(...F.color);if(F.roughness!=null)material.roughness=F.roughness;}}
      if(/estuco_blanco/.test(material.name.toLowerCase())&&material.emissive)material.emissive.set('#fff4e6').multiplyScalar(meta.interiorBounce??.22);
      if(/cristal|glass|vidrio/.test(material.name.toLowerCase())){// Thin glass by blending, not transmission: the transmission pass only sees opaque geometry and the HDR,
        // so the photographic backdrop (a transparent layer) vanished behind every window.
        material.transmission=0;material.transparent=true;material.opacity=.16;material.depthWrite=false;if(!meta.simpleMaterials&&!architecture){material.metalness=.08;material.roughness=.12;}}
      if(material.userData.poolWater===true){m.castShadow=false;
        // A thick refractive volume samples the screen around the pool (the deck) instead of its floor.
        // A thin surface lets the view pass straight through to the tiles.
        material.thickness=meta.poolFinish?.waterThickness??.02;if(meta.poolFinish?.waterColor)material.color.setRGB(...meta.poolFinish.waterColor);if(meta.poolFinish?.waterTransmission!=null)material.transmission=meta.poolFinish.waterTransmission;if(meta.poolFinish?.waterRoughness!=null)material.roughness=meta.poolFinish.waterRoughness;if(material.normalMap)material.normalMap.wrapS=material.normalMap.wrapT=THREE.RepeatWrapping;waterRipples(material);}
      if(material.transparent)material.depthWrite=false;
      if(material.userData.poolWater!==true)material.side=THREE.DoubleSide;
    }
    {const louvre=(meta.louvres??[]).find(spec=>matchesSourceName(m,spec.name));if(louvre)louvres.push(makeLouvres(m,louvre));}
    // Pool walls a deeper blue than the floor tile, so the basin reads as a pool from the deck (Sergio, 05/12).
    if(/(?:^|\s)(?:game_)?vaso_piscina/.test(lower)&&meta.poolFinish?.wallTint){
      const tinted=materials.map(x=>{if(!x.userData.poolBasin)return x;const c=x.clone();c.color.setRGB(...meta.poolFinish.wallTint);return c;});
      m.material=Array.isArray(m.material)?tinted:tinted[0];
    }
    // Agua azul de verdad (Sergio, 05/12: «el mosaico se ve lechoso, blanquecino… falta azul de agua»). The thin water
    // surface cannot absorb, so the basin tiles carry the water column: red and green die with depth (path down and
    // back folded into the coefficients) and the deep end fades towards the colour of the water itself.
    for(const t of [].concat(m.material))if(t.userData.poolBasin)poolDepthTint(t);
    const roof=meta.roofs?meta.roofs.some(n=>matchesSourceName(m,n)):/techo|cubierta|forjado_superior/.test(lower)&&!/sotano|sótano|mueble|armario/.test(lower);
    const vegetation=isVegetation(m);
    const liquid=/agua|water|mar_mediterraneo/.test(lower);
    const glass=materials.every(mat=>mat.opacity<.25);
    // Glass is blended, not transmissive, but the shadow map would still treat it as opaque: the sun has to come
    // through the windows into the rooms (Sergio, 05/12: the south-west sun did not reach the north wing).
    if(glass&&!fenceCollider)m.castShadow=false;
    if(roof)roofs.push(m);
    if(SEAT_NAME.test(lower))seatMeshes.push(m);
    if(vegetation&&!CALM&&!fenceCollider)addWind(m,materials);
    if(liquid)water.push(m);
    const isDoor=(meta.doors??[]).some(n=>matchesSourceName(m,n))||!meta.doorsOnlyListed&&/puerta.*hoja|hoja.*puerta|hoja_paso|puerta_principal_madera|puerta_hab_doble|puerta_bano_servicios_corredera|puerta_corredera_almacen_estudio_noelia|puerta_garaje_parking|corredera_corten_patio/.test(lower);
    // The door's material is read from the mesh each time: probe light and reflections swap in copies after this,
    // and fading a stale copy left the wooden doors shut (Sergio, 05/12).
    if(isDoor&&materials.length===1){m.material=m.material.clone();doors.push({mesh:m,get material(){return this.mesh.material;},opacity:m.material.opacity,center:new THREE.Box3().setFromObject(m).getCenter(V()),bounds:new THREE.Box3().setFromObject(m),rooms:roomZones.filter(room=>room.doors.some(n=>matchesSourceName(m,n))),occupied:false});}
    // Mosquiteras are cloth: Sergio walks through them (Sergio, 06/12). A glass pivot door blocks until it swings open.
    const glassSwing=glass&&(meta.swingDoors??[]).some(d=>matchesSourceName(m,d.name));
    if(!vegetation&&!liquid&&(!glass||fenceCollider||glassSwing)&&!/rotulo|texto|luz|lampara|mujer|sophia|mosquitera/.test(lower)){
      // Instances share geometry: build once, retaining original index buffers.
      if(!m.geometry.boundsTree)m.geometry.computeBoundsTree({indirect:true});colliders.push(m);const viewFade=!fenceCollider&&VIEW_FADE.test(lower);if(viewFade)viewFaders.push(m);else if(!isDoor&&!fenceCollider)cameraColliders.push(m);
      const wall=/(?:^|\s)(?:game_)?(?:muro[_:]|muroesquinero_|muretes_|tabique_|tabiuqe_|pared_|fachada_|pano_dintel_|antepecho_|remate_esquina_|sotano_muros_)/.test(lower);
      const ground=(meta.floors??[]).some(n=>matchesSourceName(m,n))||/(?:^|\s)(?:game_)?(?:solera_|suelo_|plataforma_aplanamiento|terreno_|paisaje_mdt_ign|relleno_bajo_|calzada_|sotano_losa_|sotano_forjado_|escalera_sotano|escalera_publica|acera|calle_(?:acera|asfalto|continuacion|tramo)|arena_patio|losa_patio|fondo_piscina|vaso_piscina|escalones_piscina|playa_piscina|piscina)/.test(lower);   // escalones_piscina (05/12) and playa_piscina_norte (10/12): Sergio fell through them
      if(ground)m.userData.walkableTerrain=/(?:^|\s)(?:game_)?(?:terreno_|paisaje_mdt_ign|relleno_bajo_|calzada_|calle_)/.test(lower);
      if(ground||roof)groundColliders.push(m);
      if(wall&&matchesSourceName(m,meta.entranceClimb?.wallName??'GAME_muro_nicho.001'))climbWalls.push(m);
      if(wall||ground||roof)climbTops.push(m);
    }
    if(/muro|tabique|pared/.test(lower)&&!roof){
      const g=m.geometry,position=g.attributes.position;const idx=g.index;const cut=.85;
      const va=V(),vb=V(),vc=V();
      for(let i=0;i<(idx?idx.count:position.count);i+=3){
        va.fromBufferAttribute(position,idx?idx.getX(i):i).applyMatrix4(m.matrixWorld);vb.fromBufferAttribute(position,idx?idx.getX(i+1):i+1).applyMatrix4(m.matrixWorld);vc.fromBufferAttribute(position,idx?idx.getX(i+2):i+2).applyMatrix4(m.matrixWorld);
        const pts=[];for(const [a,b] of [[va,vb],[vb,vc],[vc,va]])if((a.y<cut)!==(b.y<cut)){const t=(cut-a.y)/(b.y-a.y);pts.push([a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t]);}
        if(pts.length===2)mapSegments.push([...pts[0],...pts[1]]);
      }
    }
  });
}
async function decodeInlineAsset(assets,key){
  const encoded=assets[key],chunks=Array.isArray(encoded)?encoded:[encoded],parts=[];
  for(let i=0;i<chunks.length;i++){
    const binary=atob(chunks[i]),bytes=new Uint8Array(binary.length);
    for(let j=0;j<binary.length;j++)bytes[j]=binary.charCodeAt(j);
    parts.push(bytes);chunks[i]=null;
  }
  delete assets[key];
  const blob=new Blob(parts);parts.length=0;
  const stream=assets[`${key}Compression`]==='gzip'?blob.stream().pipeThrough(new DecompressionStream('gzip')):blob.stream();
  return new Response(stream).arrayBuffer();
}
// Daylight: a strong sun against a weak sky fill, as outdoors. AgX matches Blender's view transform.
// One 4096 shadow map follows Sergio (texel-snapped, no shimmer) for crisp contact and soft penumbra.
const sunDirection=new THREE.Vector3(-15,28,-20).normalize();
// Near layer 32 m wide at 3072 px: the same ~1 cm per texel as 44 m at 4096, with half the casters and pixels to
// redraw each frame (11/12); beyond it the far layer takes over as before.
const SHADOW_HALF=16,SHADOW_MAP=3072,SHADOW_MAP_FAR=4096,SHADOW_FAR=75,SHADOW_FAR_CENTRE=new THREE.Vector3(3,0,0);
function configureDaylight(){
  const L=meta.lighting??{};
  renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=L.exposure??1.05;
  sun.color.set(L.sunColor??'#fff1dc');sun.intensity=L.sun??4.4;
  ambientSky.color.set('#cfe0f2');ambientSky.groundColor.set('#8a8270');ambientSky.intensity=L.hemisphere??.06;
  scene.environmentIntensity=L.environment??.3;
  sun.shadow.mapSize.set(SHADOW_MAP,SHADOW_MAP);sun.shadow.map?.dispose();sun.shadow.map=null;
  Object.assign(sun.shadow.camera,{left:-SHADOW_HALF,right:SHADOW_HALF,top:SHADOW_HALF,bottom:-SHADOW_HALF,near:20,far:100});   // ±40 m along the ray around Sergio
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius=L.shadowSoftness??2.2;sun.shadow.blurSamples=12;
  sun.shadow.bias=-.00008;sun.shadow.normalBias=.022;
  // Capa lejana: 150 m de lado centrados en la casa, 3,7 cm por texel; fija mientras no cambie el sol.
  sunFar.shadow.mapSize.set(SHADOW_MAP_FAR,SHADOW_MAP_FAR);sunFar.shadow.map?.dispose();sunFar.shadow.map=null;
  Object.assign(sunFar.shadow.camera,{left:-SHADOW_FAR,right:SHADOW_FAR,top:SHADOW_FAR,bottom:-SHADOW_FAR,near:1,far:400});
  sunFar.shadow.camera.updateProjectionMatrix();
  sunFar.shadow.radius=L.shadowSoftness??2.2;sunFar.shadow.blurSamples=12;
  sunFar.shadow.bias=-.0002;sunFar.shadow.normalBias=.07;
  sunFar.target.position.copy(SHADOW_FAR_CENTRE);sunFar.position.copy(SHADOW_FAR_CENTRE).addScaledVector(sunDirection,180);
  sunFar.target.updateMatrixWorld();sunFar.updateMatrixWorld();sunFar.shadow.needsUpdate=true;
}
// Web de Sergio Forés (Sergio, 12/12/2026: «Debe haber sol del norte para iluminar correctamente la cara norte del
// estudio en el patio»; se suma al del sur, que sigue entrando por la celosía). Segundo sol, fijo (meta.solNorte, de
// herramientas/sol.json): alumbra y da sombra con un mapa propio que se pinta una vez, porque la casa no se mueve,
// ajustado a la caja de la casa sobre rasante. Es la luz 2 del sombreador; la 0 y la 1 son las dos capas del sol del
// sur. Sus rebotes van en la luz horneada (herramientas/hornear_luz.sh hornea con los dos soles).
function configureNorthSun(){
  const N=meta.solNorte;if(!N||sunNorte)return;
  const d=V(...N.sunDirection).normalize(),size=N.shadowMap??2048;
  sunNorte=new THREE.DirectionalLight('#ffffff',sun.intensity*N.sun/(meta.lightPresets?.[0]?.sun??N.sun));
  sunNorte.color.setRGB(...N.sunColorLinear,THREE.LinearSRGBColorSpace);
  sunNorte.castShadow=true;sunNorte.shadow.autoUpdate=false;sunNorte.shadow.mapSize.set(size,size);
  const [lo,hi]=meta.houseBoundsBlender,centre=b2t([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,1.5]);
  sunNorte.target.position.copy(centre);sunNorte.position.copy(centre).addScaledVector(d,80);
  scene.add(sunNorte,sunNorte.target);sunNorte.target.updateMatrixWorld();sunNorte.updateMatrixWorld();
  const cam=sunNorte.shadow.camera,box=new THREE.Box3();
  cam.position.copy(sunNorte.position);cam.lookAt(centre);cam.updateMatrixWorld();
  for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [-.3,Math.max(hi[2],3.4)+.6])box.expandByPoint(b2t([x,y,z]).applyMatrix4(cam.matrixWorldInverse));
  Object.assign(cam,{left:box.min.x-.5,right:box.max.x+.5,bottom:box.min.y-.5,top:box.max.y+.5,near:Math.max(1,-box.max.z-2),far:-box.min.z+2});
  cam.updateProjectionMatrix();
  sunNorte.shadow.radius=sun.shadow.radius;sunNorte.shadow.bias=-.0002;sunNorte.shadow.normalBias=.04;sunNorte.shadow.needsUpdate=true;
}
const shadowTexel=2*SHADOW_HALF/SHADOW_MAP,shadowFocus=new THREE.Vector3();
function updateSunShadow(){
  // Follow Sergio (or the open-house view centre) in steps of one shadow texel.
  shadowFocus.copy(playing?player:V(3,0,0));
  shadowFocus.x=Math.round(shadowFocus.x/shadowTexel)*shadowTexel;shadowFocus.z=Math.round(shadowFocus.z/shadowTexel)*shadowTexel;shadowFocus.y=Math.round(shadowFocus.y);
  sun.target.position.copy(shadowFocus);sun.position.copy(shadowFocus).addScaledVector(sunDirection,60);
  sun.target.updateMatrixWorld();
}
function configureArchitectureLighting(){
  if(!meta.architectureMaterials)return;
  // Softer fill preserves contrast and texture on pale concrete and plaster.
  renderer.toneMappingExposure=.95;
  scene.environmentIntensity=.5;
  ambientSky.color.set('#e5edf6');ambientSky.groundColor.set('#9c9788');ambientSky.intensity=.9;
  sun.color.set('#fff8ec');sun.intensity=2.6;
  sun.shadow.normalBias=.015;sun.shadow.bias=-.00015;
}
function setProgress(p){p=Math.max(0,Math.min(100,p));$('progress').style.width=p.toFixed(1)+'%';const n=$('loadPct');if(n)n.textContent=Math.round(p)+' %';$('progress').closest('[role=progressbar]')?.setAttribute('aria-valuenow',Math.round(p));$('intro').style.setProperty('--carga',(p/100).toFixed(3));}
async function load(){
  window.__estudioArranca=true;if(window.__estudioFallo)return;
  try{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    meta=window.__ASSETS__?.meta??await fetch(ASSETS+'house-meta.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Metadatos no disponibles');return r.json();});
    configureArchitectureLighting();
    if(post)Object.assign(post.config,meta.postprocess??{});
    floor.visible=!meta.environmentBuiltIn;
    if(meta.sceneLabel)$('sceneLabel').textContent=meta.sceneLabel;
    POIS=meta.pois??[{name:'Entrada',pos:[13.3,1.3,0]},{name:'Patio',pos:[3,0,0]},{name:'Salón',pos:[6,4.5,0]},{name:'Cocina',pos:[1,5.5,0]},{name:'Dormitorio principal',pos:[10,-1,0]},{name:'Estudio Sergio',pos:[3,-6,0]},{name:'Estudio Noelia',pos:[-4,-6,0]},{name:'Sótano',pos:[10,-3,-2.95]}];
    let houseBytes;
    if(window.__ASSETS__){
      houseBytes=await decodeInlineAsset(window.__ASSETS__,'house');
    }else{
      const response=await fetch(ASSETS+'house.glb.gz'+VER());
      if(!response.ok)throw Error('Modelo de casa no disponible');
      // Barra de carga con el avance real de la descarga del modelo, que es casi todo el peso (Sergio, 11/12/2026).
      const total=+response.headers.get('content-length')||meta.houseBytesGz||20e6;let got=0;
      const counted=response.body.pipeThrough(new TransformStream({transform(chunk,c){got+=chunk.byteLength;setProgress(3+72*Math.min(1,got/total));c.enqueue(chunk);}}));
      houseBytes=await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }
    setProgress(78);$('loadStatus').textContent='Preparando las estancias…';
    const house=await loader.parseAsync(houseBytes,'');
    // The tour keeps its own camera and lighting when replacing the scene.
    house.scene.traverse(object=>{if(object.isLight)object.visible=false;});
    scene.add(house.scene);cutPlanHoles(house.scene);prepareHouse(house.scene);setupSlidingWindows(house.scene);perforateScreens(house.scene);setupHangingSeats(house.scene);setupLoungers(house.scene);setupMovables(house.scene);setupMirrors(house.scene);setupCar(house.scene);
    if(meta.fence?.asset){
      $('loadStatus').textContent='Preparando la valla y los accesos…';
      let fenceBytes;
      if(window.__ASSETS__?.fence){
        fenceBytes=await decodeInlineAsset(window.__ASSETS__,'fence');
      }
      else{
        const response=await fetch(`${ASSETS}${meta.fence.asset}`);
        if(!response.ok)throw Error('Modelo de valla no disponible');
        fenceBytes=await response.arrayBuffer();
      }
      const fence=await loader.parseAsync(fenceBytes,'');
      meta.doors=[...new Set([...(meta.doors??[]),...(meta.fence.doors??[])])];
      scene.add(fence.scene);prepareHouse(fence.scene);
    }
    if(meta.photographicEnvironment){
      $('loadStatus').textContent='Preparando el paisaje real…';
      photographicEnvironment=await createRealEnvironment({THREE,scene,renderer,meta,loadBytes:async(key,file)=>{
        if(window.__ASSETS__?.[key])return decodeInlineAsset(window.__ASSETS__,key);
        const response=await fetch(ASSETS+file+VER());if(!response.ok)throw Error('Paisaje no disponible');return response.arrayBuffer();
      }});
      ambientSky.intensity=.35;sun.intensity=2.1;
      if(meta.photographicEnvironment.sunDirection){const d=V(...meta.photographicEnvironment.sunDirection).normalize();sun.position.copy(sun.target.position).addScaledVector(d,45);sunDirection.copy(d);}
      configureDaylight();configureNorthSun();
    }
    if(meta.lightmap?.asset){
      $('loadStatus').textContent='Preparando la luz horneada…';
      const bytes=window.__ASSETS__?.lightmap?await decodeInlineAsset(window.__ASSETS__,'lightmap')
        :await fetch(ASSETS+meta.lightmap.asset+VER()).then(r=>{if(!r.ok)throw Error('Luz horneada no disponible');return r.arrayBuffer();});
      const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
      let map;try{map=await new THREE.TextureLoader().loadAsync(url);}finally{URL.revokeObjectURL(url);}
      Object.assign(map,{flipY:false,colorSpace:THREE.SRGBColorSpace,channel:1,anisotropy:Math.min(4,renderer.capabilities.getMaxAnisotropy()),needsUpdate:true});
      bakedLight=applyBakedLight(house.scene,map,meta.lightmap.intensity*(meta.lightmap.gain??1));
      if(meta.lightPresets?.[0])presetMaps.set(meta.lightPresets[0].id,map);
      if(meta.lightmap.probes){probeAt=makeProbeLookup(meta.lightmap.probes);applyProbeAmbient(house.scene);}
    }
    // Living-room TV on a news channel by default (Sergio, 06/12). The screen comes without UVs: they are laid
    // flat on its face (local -Z is the front, +Y up), and the picture is unlit so it glows like a lit screen.
    if(meta.tvScreen?.image){
      const tex=await new THREE.TextureLoader().loadAsync(meta.tvScreen.image);tex.colorSpace=THREE.SRGBColorSpace;
      const screen=new THREE.MeshBasicMaterial({name:'tv_pantalla_encendida',map:tex,color:new THREE.Color(.92,.92,.92)});
      const want=meta.tvScreen.material.toLowerCase();
      house.scene.traverse(m=>{
        if(!m.isMesh||Array.isArray(m.material)||!m.material?.name?.toLowerCase().includes(want))return;
        const g=m.geometry=m.geometry.clone(),pos=g.attributes.position;g.computeBoundingBox();const b=g.boundingBox,uv=new Float32Array(pos.count*2);
        for(let i=0;i<pos.count;i++){uv[2*i]=(b.max.x-pos.getX(i))/(b.max.x-b.min.x);uv[2*i+1]=(pos.getY(i)-b.min.y)/(b.max.y-b.min.y);}
        g.setAttribute('uv',new THREE.BufferAttribute(uv,2));m.material=screen;
      });
    }
    for(const spec of meta.sectionalDoors??[]){const d=doors.find(x=>matchesSourceName(x.mesh,spec.name));if(d)makeSectionalDoor(d,spec);else console.warn('Puerta seccional no encontrada:',spec.name);}
    for(const spec of meta.swingDoors??[]){const d=doors.find(x=>matchesSourceName(x.mesh,spec.name));if(d)makeSwingDoor(d,spec);else console.warn('Puerta batiente no encontrada:',spec.name);}
    for(const spec of meta.slidingDoors??[]){const ds=doors.filter(x=>matchesSourceName(x.mesh,spec.name));for(const d of ds)makeSlidingDoor(d,spec);if(!ds.length)console.warn('Corredera no encontrada:',spec.name);}   // every primitive of the leaf (frame and glass) slides together
    const landscape=meta.environmentBuiltIn?{stats:{source:'model'}}:createEnvironment({THREE,scene,meta,groundMeshes:groundColliders});
    // Web de Sergio Forés: mejoras propias del estudio, cada una en su módulo y en este orden (luz, materiales,
    // cuadros). Un módulo que falta o falla no impide entrar: se avisa en consola y se sigue.
    for(const nombre of meta.modulosEstudio??[]){
      const tM=performance.now();   // cuánto tarda cada módulo: scene.userData.tiempos (ms)
      try{const mod=await import(new URL('./'+nombre,import.meta.url).href+VER());const tI=performance.now();await mod.default({THREE,scene,renderer,camera,meta,house:house.scene,ASSETS,loader,matchesSourceName,meshName,colliders,groundColliders,cameraColliders,viewFaders,doors,makeSwingDoor,b2t,bakedLightChunk,probeAmbient,applyBakedLight,seatMeshes,movables,luzAmbiente:(x,y,z)=>(probeAt?probeAt(x,y,z):1)*ambientBoost(x,y,z),brisa:m=>{if(!CALM)addWind(m,[].concat(m.material));}});(scene.userData.tiempos??={})[nombre]=[Math.round(tI-tM),Math.round(performance.now()-tI)];}
      catch(error){console.warn('Módulo del estudio no aplicado:',nombre,error);}
    }
    $('loadStatus').textContent='Preparando el paseo…';setProgress(90);
    let person;
    if(window.__ASSETS__)person=await loader.parseAsync(await decodeInlineAsset(window.__ASSETS__,'sergio'),'');
    else if(meta.avatarAsset?.endsWith('.gz')){
      const response=await fetch(`${ASSETS}${meta.avatarAsset}`);
      if(!response.ok)throw Error('Movimientos no disponibles');
      const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      person=await loader.parseAsync(bytes,'');
    }else person=await loader.loadAsync(`${ASSETS}${meta.avatarAsset??'sergio.glb'}`);
    avatar=person.scene;avatar.name='Sergio';
    torso=avatar.getObjectByName('tripoSpine_0')??avatar.getObjectByName('tripo::Spine_0');
    avatar.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;for(const mt of Array.isArray(m.material)?m.material:[m.material])if(mt.isMeshStandardMaterial||mt.isMeshLambertMaterial)avatarAmbient.push(probeAmbient(mt,1));}});scene.add(avatar);baseExposure=renderer.toneMappingExposure;
    mixer=new THREE.AnimationMixer(avatar);const idle=person.animations.find(c=>c.name==='Idle'),walk=person.animations.find(c=>c.name==='Walk'),run=person.animations.find(c=>c.name==='Run'),air=person.animations.find(c=>c.name==='Jump'),climb=person.animations.find(c=>c.name==='Climb'),mantle=person.animations.find(c=>c.name==='Mantle');
    if(idle)idleAction=mixer.clipAction(idle).play();if(walk){walkAction=mixer.clipAction(walk).play();walkAction.setEffectiveWeight(0);}
    if(run){runAction=mixer.clipAction(run).play();runAction.setEffectiveWeight(0);}
    if(air){airAction=mixer.clipAction(air).play();airAction.setEffectiveWeight(0);}
    if(climb){climbAction=mixer.clipAction(climb).play();climbAction.setEffectiveWeight(0);}
    if(mantle){mantleAction=mixer.clipAction(mantle).play();mantleAction.setEffectiveWeight(0);}
    for(const [clip,set] of [['LookAround',a=>lookAction=a],['SitDown',a=>sitDownAction=a],['Sit',a=>sitAction=a],['ChairDown',a=>chairDownAction=a],['ChairSit',a=>chairSitAction=a],['EggDown',a=>eggDownAction=a],['EggSit',a=>eggSitAction=a],['LoungeDownL',a=>loungeDownActions.left=a],['LoungeDownR',a=>loungeDownActions.right=a],['LoungeLie',a=>loungeLieAction=a]]){const c=person.animations.find(x=>x.name===clip);if(c){const a=mixer.clipAction(c).play();a.setEffectiveWeight(0);set(a);}}
    avatar.traverse(o=>{if(o.userData.rest?.chair)seatInfo={...seatInfo,...o.userData.rest.chair};if(o.userData.rest?.lounge)loungeInfo={...loungeInfo,...o.userData.rest.lounge};if(o.userData.rest?.egg)eggInfo={...eggInfo,...o.userData.rest.egg};});
    for(const [i,p]of POIS.entries()){const button=document.createElement('button');button.textContent=p.name;button.dataset.place=i;button.onclick=()=>{spawn(p);togglePlaces(false);button.blur();canvas.focus();};$('placeList').append(button);}
    setupBroadphase();mergeScatteredPlants();setupSmallPieces();sunFar.shadow.needsUpdate=true;if(sunNorte)sunNorte.shadow.needsUpdate=true;
    spawn(POIS[0],true);ready=true;setProgress(100);$('loadStatus').textContent='Captando los reflejos…';
    sunFar.shadow.needsUpdate=true;if(sunNorte)sunNorte.shadow.needsUpdate=true;reflections=captureReflections();if(!/sinfundir/.test(location.search))staticDraw=mergeStaticForDraw(house.scene);   // ?sinfundir: compare
    lightPresets=meta.lightPresets??[];daySun={intensity:sun.intensity,color:sun.color.clone()};
    if(lightPresets[0]&&meta.lightmap)lightPresets[0].lightmapIntensity=meta.lightmap.intensity;
    if(!lightPresets.length)$('lightBtn').classList.add('hidden');
    // Web de Sergio Forés: un solo sol; se aplica entero (cielo girado y su sol recortado) y no hay botón de horas.
    if(lightPresets.length===1){$('lightBtn').classList.add('hidden');await setLightPreset(0,true);}
    // Web de Sergio Forés (11/12/2026): «Sólo quiero la opción en primera persona». Sin cámara detrás de Sergio ni tecla C.
    if(meta.soloPrimeraPersona){firstPerson=true;$('cameraBtn').hidden=true;$('modeLabel').textContent='';}
    $('loadStatus').textContent='Todo listo. El estudio te espera.';window.__estudioListo=true;coverFrames=8;setTimeout(entrar,600);   // respaldo: si no se pintan fotogramas (pestaña en segundo plano), se entra igual
    sunFar.shadow.needsUpdate=true;if(sunNorte)sunNorte.shadow.needsUpdate=true;   // con todo cargado: la capa lejana se pinta una vez
    window.__almadrava={_renderer:()=>renderer,_wind:windTime,_car:()=>car&&{...car.state,pos:car.state.pos.toArray(),wheels:car.wheels,driving,near:carNear},_carAction:()=>carAction(),_carState:()=>car?.state,_frame:(dt=1/30,n=1)=>{for(let i=0;i<n;i++){accumulator=stepSimulation(accumulator,dt,updatePlayer);updateAvatar(dt);updateCamera(dt);fadeViewBlockers(dt);}if(post)post.render();else renderer.render(scene,camera);return rest.state;},_avatar:()=>avatar,_loungers:()=>loungers.map(l=>{if(!l.measured)measureLounger(l);const m=l.measured;return {name:l.node.name,meshes:l.meshes.length,seatY:+m.seatY.toFixed(3),hinge:+m.hinge.toFixed(3),axis:m.a.toArray().map(v=>+v.toFixed(3)),centre:m.c.toArray().map(v=>+v.toFixed(2))};}),_toggleSeat:()=>toggleSeat(),_seat:()=>seat&&{root:seat.root.toArray().map(v=>+v.toFixed(2)),lounge:!!seat.lounge,yaw0:seat.yaw0,state:rest.state,t:+rest.t.toFixed(2)},_push:(x,z)=>{const m=V(x,0,z);pushMovables(m);return m.toArray();},_tick:(dt=1/60,n=1)=>{for(let i=0;i<n;i++)updatePlayer(dt);return player.toArray();},_keys:keys,_movables:()=>movables.map(u=>({names:u.meshes.map(m=>m.name),center:u.center.toArray().map(v=>+v.toFixed(2)),r:+u.r.toFixed(2)})),_scene:()=>scene,_camera:()=>camera,_THREE:THREE,_colliders:()=>({colliders,groundColliders}),_player:()=>player,_mirrors:()=>mirrors.map(M=>({name:M.source,round:M.round,pos:M.mesh.position.toArray().map(v=>+v.toFixed(3)),normal:M.normal.toArray(),size:[M.rt.width,M.rt.height],visible:M.mesh.visible})),_renderMirror:renderMirror,post:post?.config,_post:post,_spawn:spawn,_louvres:()=>louvres.map(L=>({name:L.mesh.name,slats:L.slats.length,angle:+L.angle.toFixed(2),array:L.mesh.geometry.attributes.position.array.constructor.name,normalized:L.mesh.geometry.attributes.position.normalized,axes:L.slats.map(s=>s.axis.toArray().map(v=>+v.toFixed(3)))})),_faders:()=>viewFaders.length,_doors:()=>doors.filter(d=>d.sectional||d.sliding||/escalera_sur/.test(d.mesh.name)).map(d=>({name:d.mesh.name,travel:d.sectional?.travel??d.sliding?.travel,open:d.mesh.userData.doorOpen,opacity:+d.material.opacity.toFixed(2),center:d.center.toArray().map(v=>+v.toFixed(2)),world:d.mesh.getWorldPosition(V()).toArray().map(v=>+v.toFixed(2)),visible:d.mesh.visible,parent:d.mesh.parent?.name,type:d.mesh.type})),lighting:()=>({toneMapping:renderer.toneMapping,exposure:renderer.toneMappingExposure,sun:sun.intensity,sunPos:sun.position.toArray(),target:sun.target.position.toArray(),hemi:ambientSky.intensity,env:scene.environmentIntensity,shadowMap:sun.shadow.map?.width,shadowType:renderer.shadowMap.type,castShadow:sun.castShadow}),getState:()=>({bakedLight,ambient:+ambientNow.toFixed(3),exposure:+renderer.toneMappingExposure.toFixed(3),ready,playing,position:player.toArray(),firstPerson,openHouse,visited:[...visited],colliders:colliders.length,roofs:roofs.length,doors:doors.length,climbing:climbView?.phase??null,rest:rest.state,seats:seatMeshes.length,landscape:photographicEnvironment?.stats??landscape.stats,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,staticDraw}),getPOIs:()=>POIS,reflections:()=>reflections};
  }catch(error){console.error(error);window.__sinEstudio('No se ha podido cargar el estudio');}
}
// Still water at rest; it moves only while Sergio is in it and settles a few seconds after he leaves (Sergio, 05/12).
function updatePoolWater(dt){
  const pool=water.filter(mesh=>[].concat(mesh.material).some(m=>m.userData.poolWater===true));
  if(!poolBox&&pool.length){poolBox=new THREE.Box3();for(const mesh of pool)poolBox.expandByObject(mesh);}   // the loop starts before the house loads
  // The pool is an L since 05/12: its box also covers gravel, so a downward ray confirms the water is under Sergio.
  let inWater=!!poolBox&&player.x>poolBox.min.x&&player.x<poolBox.max.x&&player.z>poolBox.min.z&&player.z<poolBox.max.z&&player.y<poolBox.max.y+.1;
  if(inWater){poolRay.set(poolRayOrigin.set(player.x,poolBox.max.y+1,player.z),poolRayDown);inWater=poolRay.intersectObjects(pool,false).length>0;}
  rippleActivity=THREE.MathUtils.damp(rippleActivity,inWater?1:0,inWater?2:.6,dt);if(rippleActivity<.002)rippleActivity=0;
  rippleAmp.value=rippleActivity;rippleTime.value+=dt*rippleActivity;if(inWater)rippleCenter.value.set(player.x,player.z);
  const time=rippleTime.value;
  for(const mesh of water)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(material.userData.poolWater===true&&material.normalMap)material.normalMap.offset.set((time*.006)%1,(time*.003)%1);
  }
}
let coverFrames=0;
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-lastFrame)/1000,MAX_FRAME_TIME);lastFrame=now;elapsed+=dt;windTime.value=elapsed;
  if(document.hidden)return;
  if(!playing){if(!ready||coverFrames<=0)return;coverFrames--;if(!coverFrames&&window.__estudioListo)entrar();}   // pintados los fotogramas de calentamiento tras la portada, se entra solo
  accumulator=stepSimulation(accumulator,dt,updatePlayer);updateAvatar(dt);updateCamera(dt);fadeViewBlockers(dt);cullSmallPieces(dt);updateLouvres(dt);updatePoolWater(dt);photographicEnvironment?.update(camera);updateSunShadow();updateBakedAmbient(dt);renderMirror();if(post)post.render();else renderer.render(scene,camera);
  if(playing&&now-lastHUD>200){updateHUD();lastHUD=now;}frame++;
}load();requestAnimationFrame(animate);
