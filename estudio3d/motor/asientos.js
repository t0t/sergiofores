// Asientos: E (o el botón táctil) sienta al visitante en el más cercano; moverse o E otra vez lo levanta donde estaba.
// La web es solo en primera persona y el cuerpo no se pinta: de sentarse queda lo que se nota, que la vista baja y
// se desliza hasta el asiento. Cuánto tarda y las medidas del asiento vienen de movimientos.glb.gz (setSeatMoves).
import * as THREE from 'three';

export function crear(E){
  const {V,toast,player,cuerpo,motion,rest,seatMeshes}=E;
  const UP=1.4;   // segundos en levantarse
  let down=0;     // segundos en sentarse: lo que dura ChairDown; 0 = sin movimientos, no se puede sentar
  let seatInfo={seatHeightM:.45,startForwardM:.45,backM:.2},seatNear=false;
  const seatRay=new THREE.Raycaster();seatRay.firstHitOnly=true;
  function setSeatMoves(moves){
    down=moves.animations.find(c=>c.name==='ChairDown')?.duration??0;
    moves.scene.traverse(o=>{if(o.userData.rest?.chair)seatInfo={...seatInfo,...o.userData.rest.chair};});
  }
  function seatBoxes(){return E.seatBoxCache??=seatMeshes.map(mesh=>({mesh,box:new THREE.Box3().setFromObject(mesh)}));}
  const seatProbe={x:1e9,z:1e9,y:1e9,ok:false};
  function seatHere(){
    if(Math.hypot(player.x-seatProbe.x,player.z-seatProbe.z)>.1||Math.abs(player.y-seatProbe.y)>.1)Object.assign(seatProbe,{x:player.x,z:player.z,y:player.y,ok:!!findSeat()});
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
  function toggleSeat(){
    if(E.seat&&(rest.state==='chairDown'||rest.state==='chair')){standFromSeat();return;}
    if(E.seat||!E.grounded||!down||!['stand','look'].includes(rest.state))return;
    const found=findSeat();if(!found){toast('Aquí no hay dónde sentarse');return;}
    E.seat=found;rest.state='chairDown';rest.t=0;rest.timer=0;seatNear=false;
    toast(matchMedia('(pointer:coarse)').matches?'Toca Levantarse o muévete para seguir':'Muévete o pulsa E para levantarte');
  }
  function standFromSeat(){
    const done=rest.state==='chair'?1:Math.min(1,rest.t/down);
    rest.state='chairUp';rest.t=UP*(1-done);
  }
  // En cada paso de simulación: true mientras está sentado (o sentándose, o levantándose), que es cuando no anda.
  function updateRest(dt,input){
    if(!E.seat)return false;
    if(input&&(rest.state==='chairDown'||rest.state==='chair'))standFromSeat();
    if(rest.state==='chairDown'){rest.t+=dt;if(rest.t>=down){rest.state='chair';rest.t=0;}}
    else if(rest.state==='chair')rest.t+=dt;
    else if(rest.state==='chairUp'){rest.t+=dt;if(rest.t>=UP){rest.state='stand';rest.timer=0;rest.looks=0;E.seat=null;}}
    return true;
  }
  // En cada fotograma: dónde está el cuerpo. De pie, en los pies; al sentarse se desliza de donde estaba al asiento
  // mientras aún está erguido (el primer 30 % del movimiento), y al levantarse, lo mismo al revés.
  function updateSeatBody(dt){
    cuerpo.copy(player);
    E.chairBlend=THREE.MathUtils.damp(E.chairBlend,E.seat?1:0,14,dt);
    if(!E.seat)return;
    const state=rest.state,t=state==='chairDown'?Math.min(rest.t,down-1e-4):state==='chairUp'?Math.max(0,down*(1-rest.t/UP)):down-1e-4;
    cuerpo.copy(E.seat.root).addScaledVector(E.seat.glide,1-THREE.MathUtils.smoothstep(t/down,0,.3));
  }
  // Para el HUD: si hay un asiento a mano; al llegar a uno lo avisa una vez.
  function seatPrompt(){
    const near=!E.seat&&E.grounded&&['stand','look'].includes(rest.state)&&!!down&&nearbySeats(.8).length>0&&seatHere();
    if(near&&!seatNear)toast(matchMedia('(pointer:coarse)').matches?'Toca Sentarse para sentarte':'Pulsa E para sentarte');
    seatNear=near;return near;
  }
  return {setSeatMoves,toggleSeat,updateRest,updateSeatBody,seatPrompt};
}
