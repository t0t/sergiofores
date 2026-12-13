// Colisiones del visitante: qué muros y muebles tiene cerca, dónde hay suelo, cómo resbala contra una pared, hasta
// dónde puede andar (confinamiento) y las sillas que empuja.
import * as THREE from 'three';

export function crear(E){
  const {V,meta,meshName,player,colliders,cameraColliders,groundColliders,doors,windowLeaves,movables}=E;
  const ray=new THREE.Raycaster(),groundRay=new THREE.Raycaster();ray.firstHitOnly=true;groundRay.firstHitOnly=false;
  const downward=new THREE.Vector3(0,-1,0),radius=.28,stepHeight=.29,SHIN_RADIUS=.16;   // radius: half the shoulder width (Sergio, 05/12: he sank into the walls at .23)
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
    broad.dynamic=new Set([...doors.map(d=>d.mesh),...windowLeaves.map(l=>l.mesh),...movables.flatMap(u=>u.meshes)]);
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
  function canStand(p){for(let i=0;i<8;i++){const a=i*Math.PI/4;const d=V(Math.cos(a),0,Math.sin(a));for(const h of [.65,1.35])if(hitsAt(V(p.x,p.y+h,p.z),d,radius+.025).length)return false;}return true;}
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
      if(!E.seat&&bodyIntrusion(player)&&!bodyIntrusion(before)){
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
    if(!E.seat)for(let pass=0;pass<4;pass++){const out=bodyIntrusion(player);if(!out||out.lengthSq()<1e-6)break;out.normalize();player.addScaledVector(out,.04);}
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
    u.center.add(V(delta.x,0,delta.z));E.seatBoxCache=null;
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
  return {broad,hitsAt,setupBroadphase,allowedAt,floorAt,canStand,slideMove,depenetrate,setupMovables,pushMovables,stepHeight};
}
