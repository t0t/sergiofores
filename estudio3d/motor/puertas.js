// Puertas y hojas: las correderas de vidrio que se apartan al acercarse, las batientes que giran sobre su eje (la
// entrada de la galería la monta entrada-galeria.js con makeSwingDoor) y las que se aclaran para dejar pasar.
import * as THREE from 'three';

export function crear(E){
  const {V,b2t,meta,matchesSourceName,scene,camera,player,colliders,windowLeaves,doors}=E;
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
    if(d.swing){updateSwingDoor(d,dt);continue;}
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
  function architectureDoorRooms(){
    // Measured room footprints in Blender XY; feet-height bounds exclude basement and roof.
    return [{"name":"Dormitorio principal","doors":["puerta_dormitorio_principal"],"polygonBlenderXY":[[8.475,-4.3],[8.375,-3.475],[8.375,-0.75],[8.475,-0.025],[12.275,0.0],[12.275,-4.3]],"feetZRange":[-0.35,1.6]},{"name":"Dormitorio Teo","doors":["puerta_dormitorio_norte","hoja_corredera_dormitorio_patio"],"polygonBlenderXY":[[-6.675,0.925],[-6.675,4.125],[-3.825,4.125],[-3.7,1.4],[-3.825,0.925]],"feetZRange":[-0.35,1.6]},{"name":"Baño principal","doors":["puerta_bano_principal"],"polygonBlenderXY":[[11.0,1.775],[10.15,2.0],[9.075,2.325],[8.75,2.425],[9.525,5.125],[11.6,4.525],[11.6,3.675]],"feetZRange":[-0.35,1.6]},{"name":"Lavandería","doors":["puerta_lavanderia"],"polygonBlenderXY":[[-4.946,6.303],[-4.145,9.09],[-5.691,9.535],[-5.805,9.531],[-6.538,6.981],[-6.384,6.728]],"feetZRange":[-0.35,1.6]},{"name":"Baño del pasillo","doors":["puerta_bano_oeste"],"polygonBlenderXY":[[-3.209,5.804],[-2.406,8.589],[-4.108,9.079],[-4.158,8.907],[-4.907,6.292]],"feetZRange":[-0.35,1.6]},{"name":"Dormitorio Otto","doors":["puerta_dormitorio_sur"],"polygonBlenderXY":[[-6.675,-2.15],[-3.825,-2.15],[-3.825,0.825],[-6.675,0.825]],"feetZRange":[-0.35,1.6]},{"name":"Garaje","doors":["puerta_garaje_parking"],"polygonBlenderXY":[[11.746,-4.651],[11.746,-8.151],[6.112,-8.151],[6.112,-4.651]],"feetZRange":[-0.35,1.6]},{"name":"Sótano","doors":["puerta_instalaciones"],"polygonBlenderXY":[[8.146,-0.112],[8.145,1.083],[9.417,5.505],[13.793,4.246],[13.796,-0.112]],"feetZRange":[-3.3,-1.7]}];
  }
  return {setupSlidingWindows,updateWindowLeaves,makeSwingDoor,updateDoors,architectureDoorRooms};
}
