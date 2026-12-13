// Carga: lee el modelo de la casa (que game.js ya ha pedido), la prepara, monta paisaje, luz y módulos del estudio,
// capta los reflejos y deja el paseo listo para entrar. La barra de la portada avanza con ella.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshoptimizer/meshopt_decoder.module.js';

export function crear(E){
  const {V,b2t,$,meta,ASSETS,VER,CALM,POIS,meshName,matchesSourceName,createRealEnvironment,renderer,scene,camera,sun,sunFar,ambientSky,sunDirection,
    colliders,groundColliders,cameraColliders,viewFaders,doors,seatMeshes,movables,
    cutPlanHoles,prepareHouse,perforateScreens,setupSlidingWindows,makeSwingDoor,setupMovables,setupBroadphase,setupMirrors,captureReflections,
    addWind,mergeScatteredPlants,setupSmallPieces,mergeStaticForDraw,
    configureArchitectureLighting,configureDaylight,configureNorthSun,cargarLuzHorneada,iniciarSol,bakedLightChunk,probeAmbient,applyBakedLight,ambientBoost,
    setSeatMoves,spawn,entrar,crearLugares,instalarDepuracion}=E;
  function setProgress(p){p=Math.max(0,Math.min(100,p));$('progress').style.width=p.toFixed(1)+'%';const n=$('loadPct');if(n)n.textContent=Math.round(p)+' %';$('progress').closest('[role=progressbar]')?.setAttribute('aria-valuenow',Math.round(p));$('intro').style.setProperty('--carga',(p/100).toFixed(3));}
  async function load({casaPedida,modulosPedidos}){
    try{
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      configureArchitectureLighting();
      if(meta.sceneLabel)$('sceneLabel').textContent=meta.sceneLabel;
      const response=await casaPedida;
      if(!response.ok)throw Error('Modelo de casa no disponible');
      // Barra de carga con el avance real de la descarga del modelo, que es casi todo el peso (Sergio, 11/12/2026).
      const total=+response.headers.get('content-length')||meta.houseBytesGz||20e6;let got=0;
      const counted=response.body.pipeThrough(new TransformStream({transform(chunk,c){got+=chunk.byteLength;setProgress(3+72*Math.min(1,got/total));c.enqueue(chunk);}}));
      const houseBytes=await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      setProgress(78);$('loadStatus').textContent='Preparando las estancias…';
      const house=await loader.parseAsync(houseBytes,'');
      // The tour keeps its own camera and lighting when replacing the scene.
      house.scene.traverse(object=>{if(object.isLight)object.visible=false;});
      scene.add(house.scene);cutPlanHoles(house.scene);prepareHouse(house.scene);setupSlidingWindows(house.scene);perforateScreens(house.scene);setupMovables(house.scene);setupMirrors(house.scene);
      if(meta.fence?.asset){
        $('loadStatus').textContent='Preparando la valla y los accesos…';
        const response=await fetch(`${ASSETS}${meta.fence.asset}`);
        if(!response.ok)throw Error('Modelo de valla no disponible');
        const fence=await loader.parseAsync(await response.arrayBuffer(),'');
        meta.doors=[...new Set([...(meta.doors??[]),...(meta.fence.doors??[])])];
        scene.add(fence.scene);prepareHouse(fence.scene);
      }
      if(meta.photographicEnvironment){
        $('loadStatus').textContent='Preparando el paisaje real…';
        E.photographicEnvironment=await createRealEnvironment({THREE,scene,renderer,meta,loadBytes:async(key,file)=>{
          const response=await fetch(ASSETS+file+VER);if(!response.ok)throw Error('Paisaje no disponible');return response.arrayBuffer();
        }});
        ambientSky.intensity=.35;sun.intensity=2.1;
        if(meta.photographicEnvironment.sunDirection){const d=V(...meta.photographicEnvironment.sunDirection).normalize();sun.position.copy(sun.target.position).addScaledVector(d,45);sunDirection.copy(d);}
        configureDaylight();configureNorthSun();
      }
      if(meta.lightmap?.asset){
        $('loadStatus').textContent='Preparando la luz horneada…';
        await cargarLuzHorneada(house.scene);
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
      for(const spec of meta.swingDoors??[]){const d=doors.find(x=>matchesSourceName(x.mesh,spec.name));if(d)makeSwingDoor(d,spec);else console.warn('Puerta batiente no encontrada:',spec.name);}
      // Web de Sergio Forés: mejoras propias del estudio, cada una en su módulo y en este orden (luz, materiales,
      // cuadros). Un módulo que falta o falla no impide entrar: se avisa en consola y se sigue.
      for(const [iModulo,nombre] of (meta.modulosEstudio??[]).entries()){
        const tM=performance.now();   // cuánto tarda cada módulo: scene.userData.tiempos (ms)
        try{const mod=await modulosPedidos[iModulo];if(mod.error)throw mod.error;const tI=performance.now();await mod.default({THREE,scene,renderer,camera,meta,ligero:E.ligero,house:house.scene,ASSETS,loader,matchesSourceName,meshName,colliders,groundColliders,cameraColliders,viewFaders,doors,makeSwingDoor,b2t,bakedLightChunk,probeAmbient,applyBakedLight,seatMeshes,movables,luzAmbiente:(x,y,z)=>(E.probeAt?E.probeAt(x,y,z):1)*ambientBoost(x,y,z),brisa:m=>{if(!CALM)addWind(m,[].concat(m.material));}});(scene.userData.tiempos??={})[nombre]=[Math.round(tI-tM),Math.round(performance.now()-tI)];}
        catch(error){console.warn('Módulo del estudio no aplicado:',nombre,error);}
      }
      $('loadStatus').textContent='Preparando el paseo…';setProgress(90);
      // Del visitante no viaja el cuerpo (solo primera persona): de sus movimientos se lee lo que hace falta para sentarse.
      if(meta.avatarAsset){
        const response=await fetch(ASSETS+meta.avatarAsset+VER);
        if(!response.ok)throw Error('Movimientos no disponibles');
        const body=meta.avatarAsset.endsWith('.gz')?response.body.pipeThrough(new DecompressionStream('gzip')):response.body;
        setSeatMoves(await loader.parseAsync(await new Response(body).arrayBuffer(),''));
      }
      E.baseExposure=renderer.toneMappingExposure;
      crearLugares();
      setupBroadphase();mergeScatteredPlants();setupSmallPieces();sunFar.shadow.needsUpdate=true;if(E.sunNorte)E.sunNorte.shadow.needsUpdate=true;
      spawn(POIS[0],true);E.ready=true;setProgress(100);$('loadStatus').textContent='Captando los reflejos…';
      sunFar.shadow.needsUpdate=true;if(E.sunNorte)E.sunNorte.shadow.needsUpdate=true;E.reflections=captureReflections();if(!/sinfundir/.test(location.search))E.staticDraw=mergeStaticForDraw(house.scene);   // ?sinfundir: compare
      await iniciarSol();
      $('loadStatus').textContent='Todo listo. El estudio te espera.';window.__estudioListo=true;E.coverFrames=8;setTimeout(entrar,600);   // respaldo: si no se pintan fotogramas (pestaña en segundo plano), se entra igual
      sunFar.shadow.needsUpdate=true;if(E.sunNorte)E.sunNorte.shadow.needsUpdate=true;   // con todo cargado: la capa lejana se pinta una vez
      instalarDepuracion();
    }catch(error){console.error(error);window.__sinEstudio('No se ha podido cargar el estudio');}
  }
  return {load,setProgress};
}
