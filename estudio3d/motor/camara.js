// Cámara: siempre desde los ojos del visitante. El giro con las flechas, la altura de la vista (de pie o sentado),
// la respiración y el acercamiento de la entrada.
import * as THREE from 'three';

export function crear(E){
  const {V,$,meta,CALM,camera,fovFor,player,cuerpo,camTarget,keys}=E;
  const EYE_HEIGHT=1.64;
  // Web de Sergio Forés (Sergio, 12/12/2026: «me obliga a usar el trackpad todo el tiempo para encarar lo que quiero que
  // se vea mientras avanzo»): las flechas izquierda y derecha giran la vista en vez de dar el paso lateral, que queda en
  // A y D. El giro empieza despacio y se acelera si se mantiene la tecla: un toque corto corrige unos 5°; mantenida,
  // llega en medio segundo a 125° por segundo. Va por fotograma, no por paso de simulación, para que no dé saltos.
  let turnRate=0,turnHeld=0,turnSign=0;const TURN_SLOW=1,TURN_FAST=2.2,TURN_RAMP=.5;
  function turnWithArrows(dt){
    const on=meta?.flechasGiran&&E.playing&&E.ready&&$('help').classList.contains('hidden');
    const giro=on?(keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0):0;
    turnHeld=giro&&giro===turnSign?turnHeld+dt:0;turnSign=giro;
    const k=Math.min(1,turnHeld/TURN_RAMP),speed=TURN_SLOW+(TURN_FAST-TURN_SLOW)*k*k*(3-2*k);
    turnRate+=(giro*speed-turnRate)*Math.min(1,dt*14);
    if(Math.abs(turnRate)>1e-4)E.yaw+=turnRate*dt;
  }
  function updateCamera(dt,snap=false){
    if(!snap)turnWithArrows(dt);
    const eye=(E.seat?cuerpo:player).clone().add(V(0,EYE_HEIGHT-.38*E.chairBlend,0));
    const target=eye.clone().add(V(-Math.sin(E.yaw)*Math.cos(E.pitch)*4,Math.sin(E.pitch)*4,-Math.cos(E.yaw)*Math.cos(E.pitch)*4));
    let desired;
    // Antes de entrar (los fotogramas de calentamiento, bajo la portada): la casa vista desde arriba, girando.
    if(!E.playing){const a=.5+E.elapsed*.025;target.set(3,0,0);desired=V(3+Math.cos(a)*25,22,Math.sin(a)*26);}
    else desired=eye.clone();
    const factor=snap?1:1-Math.exp(-dt*25);
    camera.position.lerp(desired,factor);camTarget.lerp(target,factor);camera.lookAt(camTarget);
    if(E.playing){
      // Web de Sergio Forés: en primera persona la cámara respira, unos milímetros arriba y abajo, como quien está de pie.
      camera.position.y=eye.y+(!CALM?Math.sin(E.elapsed*1.4)*(meta?.breathM??.004):0);
      camera.lookAt(camTarget);
    }
  }
  // Web de Sergio Forés (13/12/2026: «añade animación cuando termina el loading de transición al entorno 3d»): la portada
  // se funde (web.css, .intro.saliendo) mientras la cámara se acerca, de un campo más abierto al suyo.
  const transicionEntrada=()=>{
    const intro=$('intro'),quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,DURA=1800,ABRE=16,t0=performance.now();
    intro.classList.add('saliendo');setTimeout(()=>{intro.classList.add('hidden');intro.classList.remove('saliendo');},quieto?50:1500);
    if(quieto)return;
    const paso=()=>{const k=Math.min(1,(performance.now()-t0)/DURA),e=1-(1-k)**3;camera.fov=fovFor(camera.aspect)+ABRE*(1-e);camera.updateProjectionMatrix();if(k<1)requestAnimationFrame(paso);};
    paso();
  };
  return {updateCamera,transicionEntrada};
}
