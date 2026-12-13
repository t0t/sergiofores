// El visitante: dónde aparece, cómo anda, salta y cae en cada paso de simulación, y la vuelta a suelo firme.
import * as THREE from 'three';

export function crear(E){
  const {V,b2t,$,toast,meta,POIS,player,motion,rest,keys,touchMove,colliders,stepHeight,
    hitsAt,floorAt,canStand,slideMove,depenetrate,pushMovables,allowedAt,updateDoors,updateWindowLeaves,updateRest,updateCamera}=E;
  const {resetLocomotion,advanceLocomotion,observeLocomotion}=E.loco;
  let vy=0,lastSafeGround=null,unsupportedTime=0;
  const headRay=new THREE.Raycaster(),upward=new THREE.Vector3(0,1,0);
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
  function recoverSafeGround(){
    if(!lastSafeGround){spawn(POIS[0],true);return;}
    player.copy(lastSafeGround);vy=0;E.grounded=true;unsupportedTime=0;
    resetLocomotion(motion,E.yaw);E.accumulator=0;
    updateCamera(.1,true);toast('De vuelta a suelo firme');
  }
  function spawn(poi,silent=false){
    const target=poi.three?V(...poi.three):b2t(poi.pos);
    let chosen=null;
    for(const distance of [0,.3,.6,.9,1.2,1.6,2]){for(let j=0;j<(distance?16:1);j++){
      const p=target.clone().add(V(Math.cos(j*Math.PI/8)*distance,0,Math.sin(j*Math.PI/8)*distance));
      const ground=floorAt(p,1.4);if(ground===null||Math.abs(ground-target.y)>.8)continue;p.y=ground+.015;
      if(canStand(p)){chosen=p;break;}
    }if(chosen)break;}
    player.copy(chosen??target);vy=0;E.grounded=true;unsupportedTime=0;rest.state="stand";rest.timer=0;rest.looks=0;E.seat=null;
    if(chosen)lastSafeGround=chosen.clone();
    E.yaw=poi.yaw??Math.PI*.5;E.pitch=0;
    if(poi.look){const d=b2t(poi.look).sub(player);E.yaw=Math.atan2(-d.x,-d.z);}
    resetLocomotion(motion,E.yaw);E.accumulator=0;
    updateCamera(.1,true);if(!silent)toast(poi.name);
  }
  function goToStart(silent){spawn(meta.inicio||POIS[0],silent);}
  function updatePlayer(dt){
    if(!E.playing||!E.ready||!$('help').classList.contains('hidden'))return;
    updateDoors(dt);updateWindowLeaves(dt);
    let wantsJump=keys.jumpRequested||keys.Space;keys.jumpRequested=false;
    const lateralConFlechas=!meta.flechasGiran;   // en la web las flechas izquierda y derecha giran la vista (turnWithArrows)
    const moveInput=keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD||keys.ArrowUp||keys.ArrowDown||lateralConFlechas&&(keys.ArrowLeft||keys.ArrowRight)||touchMove.x!==0||touchMove.y!==0;
    const restBlock=updateRest(dt,moveInput||wantsJump);
    if(restBlock){wantsJump=false;keys.Space=false;}
    let ix=(keys.KeyD||lateralConFlechas&&keys.ArrowRight?1:0)-(keys.KeyA||lateralConFlechas&&keys.ArrowLeft?1:0)+touchMove.x;
    let iz=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+touchMove.y;
    if(restBlock){ix=0;iz=0;}
    const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}
    const delta=advanceLocomotion(motion,{x:ix,z:iz,yaw:E.yaw,running:!!(meta.velocidadUnica||keys.ShiftLeft||keys.ShiftRight),grounded:E.grounded},dt);
    const movement=V(delta.x,0,delta.z);
    const old=player.clone();if(movement.lengthSq()){pushMovables(movement);slideMove(movement);}depenetrate();
    const gy=floorAt(player);
    const canStep=gy!==null&&vy<=0&&player.y-gy<.24&&gy-player.y<=stepHeight+.025;
    if(canStep){player.y=gy+.008;vy=0;E.grounded=true;}
    else{vy-=13*dt;
      // Web de Sergio Forés: con el salto alto hace falta tope de cabeza, o dentro de casa atravesaría el techo.
      if(vy>0){headRay.set(V(player.x,player.y+1.2,player.z),upward);headRay.near=0;headRay.far=.62+vy*dt;
        if(headRay.intersectObjects(colliders,false).some(h=>!h.object.userData.doorOpen&&!h.object.userData.movable))vy=0;}
      player.y+=vy*dt;E.grounded=false;if(gy!==null&&player.y<gy){player.y=gy+.008;vy=0;E.grounded=true;}}
    if(confine(old))return;
    if(wantsJump&&E.grounded){vy=meta.jumpSpeed??4.6;player.y+=.04;E.grounded=false;keys.Space=false;}
    unsupportedTime=gy===null?unsupportedTime+dt:0;
    if(!Number.isFinite(player.x+player.y+player.z)||Math.abs(player.x)>170||Math.abs(player.z)>170||
      (unsupportedTime>.75&&(!lastSafeGround||player.y<lastSafeGround.y-.65))){recoverSafeGround();return;}
    if(E.grounded&&gy!==null){lastSafeGround=player.clone();unsupportedTime=0;}
    observeLocomotion(motion,{x:player.x-old.x,z:player.z-old.z},dt,E.grounded);
  }
  return {spawn,goToStart,recoverSafeGround,updatePlayer};
}
