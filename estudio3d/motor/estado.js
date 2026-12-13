// Estado compartido del motor del estudio. game.js crea aquí un solo objeto, E, y se lo entrega a cada módulo de
// motor/ al componerlo. E lleva tres cosas:
//   · lo fijo: lo que se pinta (renderer, escena, cámara, luces base), los metadatos y unas pocas utilidades;
//   · las listas que la casa rellena al cargarse (colisiones, suelos, puertas, asientos…);
//   · lo que cambia y tocan varios módulos: dónde está el visitante y hacia dónde mira, si está sentado, la luz.
// Cada módulo saca de E lo fijo al crearse (const {scene,player}=E) y lee o escribe lo que cambia como E.algo.
// Lo que solo usa un módulo vive dentro de él. Al componerse, cada módulo añade a E sus funciones.
// Los módulos de motor/ no se importan entre sí: game.js los pide con la versión (?v=) y un import directo pediría
// otra copia, sin versión y con su propio estado.
import * as THREE from 'three';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export function crear({meta,ASSETS,VER,loco,createPostprocess,createRealEnvironment}){
  const $ = id => document.getElementById(id);
  let toastTimeout;
  function toast(text,ms=2800){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('visible'),ms);}
  const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const b2t=p=>V(p[0],p[2],-p[1]);
  function meshName(m){return [m.name,m.parent?.name,m.userData.sourceName].filter(Boolean).join(' ');}
  function matchesSourceName(m,name){const sanitized=THREE.PropertyBinding.sanitizeNodeName(name);return [m.name,m.parent?.name,m.userData.sourceName,m.userData.name,m.parent?.userData.name].some(n=>n===name||n===sanitized);}
  const canvas = $('game');
  // Con postproceso, el suavizado lo hace el búfer HDR (MSAA); ?nopost vuelve al render directo.
  const wantPost=!/[?&]nopost\b/.test(location.search);const CALM=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Perfil ligero (Sergio, 13/12/2026: «revisa y optimiza el riesgo real en móvil: la memoria gráfica»): en teléfonos y
  // tabletas pequeñas (puntero táctil y lado corto de la pantalla hasta 820 px) la memoria gráfica es lo que cierra la
  // pestaña. Con él, los mapas de sombra son más pequeños (motor/luz.js) y solo unos pocos cuadros están a la vez en
  // su versión fina (cuadros.js). ?ligero y ?completo lo fuerzan, para comparar.
  const ligero=/[?&]ligero\b/.test(location.search)||!/[?&]completo\b/.test(location.search)&&matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<=820;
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
  const ambientSky=new THREE.HemisphereLight('#d7edf7','#8e8f74',2);
  scene.add(ambientSky);
  const sun=new THREE.DirectionalLight('#fff1d2',3.3);
  sun.position.set(-15,28,-20);sun.target.position.set(3,0,0);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-27,right:27,top:25,bottom:-25,near:1,far:90});
  sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;
  scene.add(sun,sun.target);
  const sunFar=new THREE.DirectionalLight('#ffffff',0);sunFar.castShadow=true;sunFar.shadow.autoUpdate=false;scene.add(sunFar,sunFar.target);sunFar.shadow.needsUpdate=true;
  const floor=new THREE.Mesh(new THREE.CircleGeometry(180,96),new THREE.MeshStandardMaterial({color:'#a6ab8e',roughness:1}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-4.5;floor.receiveShadow=true;scene.add(floor);
  floor.visible=!meta.environmentBuiltIn;
  if(post)Object.assign(post.config,meta.postprocess??{});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.fov=fovFor(camera.aspect);camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);post?.setSize();});
  return {
    // Fijo.
    meta,ASSETS,VER,loco,createRealEnvironment,$,V,b2t,toast,meshName,matchesSourceName,CALM,ligero,
    canvas,renderer,scene,camera,post,fovFor,ambientSky,sun,sunFar,floor,
    POIS:meta.pois??[{name:'Entrada',pos:[13.3,1.3,0]},{name:'Patio',pos:[3,0,0]}],
    player:new THREE.Vector3(11,0,1.3),   // los pies del visitante
    cuerpo:new THREE.Vector3(),           // dónde está su cuerpo: los pies o, sentado, el asiento (asientos.js)
    camTarget:new THREE.Vector3(),
    motion:loco.createLocomotion(),rest:{state:'stand',timer:0,t:0,looks:0},   // rest.state: stand, chairDown, chair, chairUp
    keys:{},touchMove:{x:0,y:0},visited:new Set(),
    // Listas que rellena la casa al cargarse (casa.js y los módulos del estudio).
    colliders:[],groundColliders:[],cameraColliders:[],viewFaders:[],roofs:[],doors:[],water:[],mapMeshes:[],mapSegments:[],
    windowLeaves:[],movables:[],mirrors:[],seatMeshes:[],
    // Lo que cambia.
    ready:false,playing:false,coverFrames:0,elapsed:0,accumulator:0,frame:0,lastFrame:performance.now(),
    yaw:Math.PI*.5,pitch:0,grounded:false,
    seat:null,seatBoxCache:null,chairBlend:0,
    photographicEnvironment:null,sunNorte:null,probeAt:null,bakedLight:0,baseExposure:1,reflections:null,staticDraw:null,
  };
}
