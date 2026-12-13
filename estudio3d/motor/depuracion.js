// window.__almadrava: lo que se toca desde la consola y desde los guiones de capturas (herramientas/capturas.py)
// para mirar dentro del motor y moverlo sin teclado. _frame(dt,n) avanza n fotogramas aunque la pestaña esté oculta;
// _spawn lleva al visitante a un punto (metros de Blender); _estado() es el estado compartido entero (motor/estado.js).
import * as THREE from 'three';

export function crear(E){
  const {V,renderer,scene,camera,post,player,rest,keys,sun,ambientSky,POIS,visited,colliders,groundColliders,roofs,doors,seatMeshes,movables,mirrors,viewFaders}=E;
  function instalarDepuracion(){
    window.__almadrava={
      _estado:()=>E,_THREE:THREE,_renderer:()=>renderer,_scene:()=>scene,_camera:()=>camera,_player:()=>player,_keys:keys,_wind:E.windTime,
      _frame:(dt=1/30,n=1)=>{for(let i=0;i<n;i++){E.accumulator=E.loco.stepSimulation(E.accumulator,dt,E.updatePlayer);E.updateSeatBody(dt);E.updateCamera(dt);E.updateSunShadow();}if(post)post.render();else renderer.render(scene,camera);return rest.state;},
      _tick:(dt=1/60,n=1)=>{for(let i=0;i<n;i++)E.updatePlayer(dt);return player.toArray();},
      _spawn:E.spawn,_toggleSeat:()=>E.toggleSeat(),
      _seat:()=>E.seat&&{root:E.seat.root.toArray().map(v=>+v.toFixed(2)),state:rest.state,t:+rest.t.toFixed(2)},
      _push:(x,z)=>{const m=V(x,0,z);E.pushMovables(m);return m.toArray();},
      _movables:()=>movables.map(u=>({names:u.meshes.map(m=>m.name),center:u.center.toArray().map(v=>+v.toFixed(2)),r:+u.r.toFixed(2)})),
      _colliders:()=>({colliders,groundColliders}),_faders:()=>viewFaders.length,
      _mirrors:()=>mirrors.map(M=>({name:M.source,round:M.round,pos:M.mesh.position.toArray().map(v=>+v.toFixed(3)),normal:M.normal.toArray(),size:[M.rt.width,M.rt.height],visible:M.mesh.visible})),
      _renderMirror:E.renderMirror,post:post?.config,_post:post,
      lighting:()=>({toneMapping:renderer.toneMapping,exposure:renderer.toneMappingExposure,sun:sun.intensity,sunPos:sun.position.toArray(),target:sun.target.position.toArray(),hemi:ambientSky.intensity,env:scene.environmentIntensity,shadowMap:sun.shadow.map?.width,shadowType:renderer.shadowMap.type,castShadow:sun.castShadow}),
      getState:()=>({bakedLight:E.bakedLight,ambient:+E.ambiente().toFixed(3),exposure:+renderer.toneMappingExposure.toFixed(3),ready:E.ready,playing:E.playing,position:player.toArray(),firstPerson:true,visited:[...visited],colliders:colliders.length,roofs:roofs.length,doors:doors.length,rest:rest.state,seats:seatMeshes.length,landscape:E.photographicEnvironment?.stats??{source:'model'},drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,staticDraw:E.staticDraw}),
      getPOIs:()=>POIS,reflections:()=>E.reflections,
    };
  }
  return {instalarDepuracion};
}
