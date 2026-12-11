// Coche conducible (Sergio, 10/12/2026: «quiero que el personaje pueda entrar en el coche y maniobrar como un
// vehículo real por toda la calle»). El Tesla del garaje es una sola malla en el .blend: aquí se monta sobre un
// chasis propio y sus ruedas se separan por material para que giren y se orienten.
// Modelo de bicicleta con dirección en el eje delantero (radio de giro del Model Y), aceleración, freno, marcha
// atrás, freno de mano, pendiente, retención en parado, suspensión que sigue el suelo con las cuatro ruedas y
// choques con todo lo sólido. Metros, segundos y radianes.
export const CAR={
  wheelBase:2.89,track:1.62,wheelRadius:.375,halfLength:2.39,halfWidth:.96,endTaper:(2.39-.35)/2.39,
  maxSteer:.5,steerRate:1.6,steerReturn:3.2,
  maxSpeed:13.9,reverseSpeed:3.6,accel:3.4,reverseAccel:1.8,brake:7.5,handbrake:9,regen:1.4,
  rolling:.18,drag:.0026,gravity:9.81,maxStep:.3,enterReach:1.1
};

export function createCar({THREE,scene,meshes,lists,groundColliders,hitsAt}){
  const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const own=new Set(meshes);
  // Footprint and direction: the long horizontal axis of the body; the front is the end with the lower bonnet.
  const box=new THREE.Box3();for(const m of meshes)box.expandByObject(m);
  const size=box.getSize(V()),centre=box.getCenter(V());
  const alongX=size.x>size.z,endHeight=sign=>{let top=-Infinity;const p=V();
    for(const m of meshes){const pos=m.geometry.attributes.position;for(let i=0;i<pos.count;i+=3){p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      const a=alongX?p.x-centre.x:p.z-centre.z;if(a*sign>(alongX?size.x:size.z)*.38)top=Math.max(top,p.y);}}return top;};
  const frontSign=endHeight(1)<endHeight(-1)?1:-1;
  const forward0=alongX?V(frontSign,0,0):V(0,0,frontSign);
  const rig=new THREE.Group();rig.name='coche_conducible';
  rig.position.set(centre.x,box.min.y,centre.z);rig.rotation.set(0,Math.atan2(-forward0.x,-forward0.z),0,'YXZ');
  scene.add(rig);rig.updateMatrixWorld(true);
  for(const m of meshes)rig.attach(m);

  // Wheels: the game renames the materials, so they are found by shape. The tyres' contact patches (the lowest
  // points, one per corner) give each wheel's centre; every triangle inside that wheel's cylinder (tyre, rim,
  // disc) moves to it, whatever primitive it came from.
  const wheels=[];
  {
    const inv=rig.matrixWorld.clone().invert(),toRig=new THREE.Matrix4(),p=V(),a=V(),b=V(),c=V(),R=CAR.wheelRadius;
    const quad=(x,z)=>(z<0?0:2)+(x<0?0:1);   // 0 front-left, 1 front-right, 2 rear-left, 3 rear-right (local -z is forward)
    const sums=[0,1,2,3].map(()=>({x:0,z:0,n:0}));
    for(const m of meshes){toRig.multiplyMatrices(inv,m.matrixWorld);const pos=m.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){p.fromBufferAttribute(pos,i).applyMatrix4(toRig);if(p.y<.03){const q=sums[quad(p.x,p.z)];q.x+=p.x;q.z+=p.z;q.n++;}}}
    const centres=sums.map(q=>q.n?V(q.x/q.n,R,q.z/q.n):null);
    const inWheel=(v,k)=>{const w=centres[k];return w&&Math.hypot(v.z-w.z,v.y-w.y)<R+.03&&Math.abs(v.x-w.x)<.2;};
    const groups=[[],[],[],[]];
    for(const m of [...meshes]){
      if(Array.isArray(m.material))continue;
      toRig.multiplyMatrices(inv,m.matrixWorld);
      const g=m.geometry,pos=g.attributes.position,idx=g.index,count=idx?idx.count:pos.count,parts=[[],[],[],[]],rest=[];
      for(let i=0;i<count;i+=3){
        const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2;
        a.fromBufferAttribute(pos,ia).applyMatrix4(toRig);b.fromBufferAttribute(pos,ib).applyMatrix4(toRig);c.fromBufferAttribute(pos,ic).applyMatrix4(toRig);
        const k=quad((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3);
        (inWheel(a,k)&&inWheel(b,k)&&inWheel(c,k)?parts[k]:rest).push(ia,ib,ic);
      }
      if(rest.length===count)continue;
      parts.forEach((list,k)=>{if(!list.length)return;const geo=g.clone();geo.setIndex(list);geo.computeBoundingSphere();
        const piece=new THREE.Mesh(geo,m.material);piece.name=m.name+'_rueda'+k;piece.castShadow=m.castShadow;piece.receiveShadow=m.receiveShadow;
        toRig.decompose(piece.position,piece.quaternion,piece.scale);groups[k].push(piece);});
      if(rest.length){const geo=g.clone();geo.setIndex(rest);geo.computeBoundingSphere();geo.computeBoundingBox();if(g.boundsTree)geo.computeBoundsTree?.({indirect:true});m.geometry=geo;}
      else{m.removeFromParent();own.delete(m);for(const list of lists)for(let i=list.indexOf(m);i>=0;i=list.indexOf(m))list.splice(i,1);}
    }
    groups.forEach((pieces,k)=>{
      if(!pieces.length)return;
      const steerPivot=new THREE.Group(),spin=new THREE.Group();steerPivot.position.copy(centres[k]);
      rig.add(steerPivot);steerPivot.add(spin);
      for(const piece of pieces){piece.position.sub(centres[k]);spin.add(piece);own.add(piece);}
      wheels.push({front:k<2,steerPivot,spin});
    });
  }
  const wheelRadius=CAR.wheelRadius;

  const state={heading:rig.rotation.y,v:0,steer:0,pitch:0,roll:0,base:rig.position.y,vy:0,driving:false,spin:0,
    pos:rig.position.clone(),safe:null,safeTimer:0,bump:0};
  const forwardOf=h=>V(-Math.sin(h),0,-Math.cos(h)),leftOf=f=>V(f.z,0,-f.x);
  const ray=new THREE.Raycaster(),down=V(0,-1,0),nm=new THREE.Matrix3();ray.firstHitOnly=false;
  function groundAt(x,z,yRef){
    ray.set(V(x,yRef+1.3,z),down);ray.near=0;ray.far=3.4;
    for(const h of ray.intersectObjects(groundColliders,false)){
      if(h.object.userData.doorOpen||own.has(h.object)||!h.face)continue;
      const n=h.face.normal.clone().applyMatrix3(nm.getNormalMatrix(h.object.matrixWorld)).normalize();
      if(Math.abs(n.y)>.45)return h.point.y;
    }
    return null;
  }
  const solid=hits=>hits.find(h=>!own.has(h.object)&&h.face&&Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).y)<.8);
  const wheelOffsets=[[1,1],[1,-1],[-1,1],[-1,-1]];   // [front/rear, left/right] in half wheelbase and half track
  function wheelGrounds(pos,heading,yRef){
    const f=forwardOf(heading),l=leftOf(f);
    return wheelOffsets.map(([s,t])=>groundAt(pos.x+f.x*s*CAR.wheelBase/2+l.x*t*CAR.track/2,pos.z+f.z*s*CAR.wheelBase/2+l.z*t*CAR.track/2,yRef));
  }
  // Body outline in plan, an octagon: the Model Y's bumpers round off, 1,20 m wide at the ends and full width
  // 35 cm in (measured on the model, 10/12/2026). As a rectangle its square corners caught the services box on
  // the way out of the garage (Sergio, 10/12: «el coche choca con algo al subir la rampa»). Each point sits at
  // the ground of its nearest wheel, so the outline tilts with the slope.
  const OUTLINE=[[1,.625,0],[1,-.625,1],[CAR.endTaper,-1,1],[-CAR.endTaper,-1,3],[-1,-.625,3],[-1,.625,2],[-CAR.endTaper,1,2],[CAR.endTaper,1,0]];
  function corners(pos,heading,base,grounds){
    const f=forwardOf(heading),l=leftOf(f);
    return OUTLINE.map(([s,t,w])=>V(pos.x+f.x*s*CAR.halfLength+l.x*t*CAR.halfWidth,grounds?.[w]??base,pos.z+f.z*s*CAR.halfLength+l.z*t*CAR.halfWidth));
  }
  // Anything solid crossing the body outline or swept by its corners between two poses.
  function blocked(oldPos,oldHeading,newPos,newHeading,base,oldGrounds,newGrounds){
    const before=corners(oldPos,oldHeading,base,oldGrounds),after=corners(newPos,newHeading,base,newGrounds);
    // What already crosses the outline does not block it (a steep bank under one side wedged the car for good);
    // only new contacts do, and the corners' sweep still stops them passing into anything.
    const edgeHits=(pts,h,i)=>{const a=pts[i].clone(),b=pts[(i+1)%pts.length].clone();a.y+=h;b.y+=h;const d=b.clone().sub(a),len=d.length();return hitsAt(a,d.divideScalar(len),len);};
    const already=new Set();
    for(const h of [.42,.95])for(let i=0;i<before.length;i++)for(const x of edgeHits(before,h,i))if(solid([x]))already.add(x.object);
    for(const h of [.42,.95]){
      for(let i=0;i<after.length;i++){
        {const e=solid(edgeHits(after,h,i).filter(x=>!already.has(x.object)));if(e){state.lastBlock=['borde',i,h,e.object.name,e.point.toArray().map(v=>+v.toFixed(2))];return true;}}
        const s=before[i].clone();s.y+=h;const m=after[i].clone();m.y+=h;const sw=m.sub(s),sl=sw.length();
        if(sl>1e-4){const e=solid(hitsAt(s,sw.divideScalar(sl),sl+.04));if(e){state.lastBlock=['barrido',i,h,e.object.name,e.point.toArray().map(v=>+v.toFixed(2))];return true;}}
      }
    }
    return false;
  }
  function settle(dt,grounds){
    const ok=grounds.filter(g=>g!==null);
    if(!ok.length){state.vy-=CAR.gravity*dt;state.base+=state.vy*dt;return false;}
    const fill=(g,i)=>g??grounds[i^2]??grounds[i^1]??ok[0];   // a wheel over a gap takes its axle or side partner
    const [fl,fr,rl,rr]=grounds.map(fill);
    const target=(fl+fr+rl+rr)/4,pitch=Math.atan2((fl+fr)/2-(rl+rr)/2,CAR.wheelBase),roll=Math.atan2((fr+rr)/2-(fl+rl)/2,CAR.track);
    if(state.base>target+.05){state.vy-=CAR.gravity*dt;state.base=Math.max(target,state.base+state.vy*dt);}
    else{state.vy=0;state.base=target+(state.base-target)*Math.exp(-16*dt);}
    if(state.base<target)state.base=target;
    const k=1-Math.exp(-10*dt);state.pitch+=(pitch-state.pitch)*k;state.roll+=(roll-state.roll)*k;
    return ok.length===4;
  }
  function place(){
    rig.position.set(state.pos.x,state.base,state.pos.z);rig.rotation.set(state.pitch,state.heading,state.roll,'YXZ');
    for(const w of wheels){w.steerPivot.rotation.y=w.front?state.steer:0;w.spin.rotation.x=state.spin;}
    rig.updateMatrixWorld(true);
  }

  function update(dt,input){
    const f=forwardOf(state.heading),throttle=input.throttle,v=state.v;
    // Longitudinal: motor, brakes, slope, rolling resistance and air.
    let a=0,braking=false;
    // Electric motor: full pull up to 60 % of top speed, then tapering.
    if(throttle>.05){if(v<-.3){a+=CAR.brake*throttle;braking=true;}else a+=CAR.accel*throttle*Math.min(1,Math.max(0,1-v/CAR.maxSpeed)/.4);}
    else if(throttle<-.05){if(v>.3){a+=CAR.brake*throttle;braking=true;}else a+=CAR.reverseAccel*throttle*Math.min(1,Math.max(0,1+v/CAR.reverseSpeed)/.4);}
    const hold=Math.abs(throttle)<=.05&&Math.abs(v)<.6;   // automatic hold, as the real car: it does not roll away when stopped
    if(!hold)a-=CAR.gravity*Math.sin(state.pitch);
    // Off the pedal the motor regenerates and slows the car, as in the real one (one-pedal driving).
    const resist=CAR.rolling+CAR.drag*v*v+(input.handbrake?CAR.handbrake:0)+(hold?6:0)+(Math.abs(throttle)<=.05?CAR.regen:0);
    let nv=v+a*dt;
    if(Math.abs(nv)>1e-4){const dropped=Math.sign(nv)*Math.min(Math.abs(nv),resist*dt);nv-=dropped;}
    if(braking&&Math.sign(nv)!==Math.sign(v))nv=0;
    // Off the pedal, once it stops it stays: it never rolls back down the slope by itself.
    if(Math.abs(throttle)<=.05&&((v!==0&&Math.sign(nv)!==Math.sign(v))||(hold&&Math.abs(nv)<.05)))nv=0;
    nv=Math.max(-CAR.reverseSpeed,Math.min(CAR.maxSpeed,nv));
    // Steering: less lock at speed, quick self-centring.
    const lock=CAR.maxSteer/(1+nv*nv/60),want=Math.max(-1,Math.min(1,input.steer))*lock,rate=Math.abs(want)<Math.abs(state.steer)?CAR.steerReturn:CAR.steerRate;
    state.steer+=Math.max(-rate*dt,Math.min(rate*dt,want-state.steer));
    // Kinematic bicycle about the rear axle.
    const heading=state.heading+nv*Math.tan(state.steer)/CAR.wheelBase*dt,mid=(state.heading+heading)/2;
    const rear=state.pos.clone().addScaledVector(f,-CAR.wheelBase/2).addScaledVector(forwardOf(mid),nv*dt);
    const pos=rear.addScaledVector(forwardOf(heading),CAR.wheelBase/2);
    const grounds=wheelGrounds(pos,heading,state.base);
    const now=wheelGrounds(state.pos,state.heading,state.base);
    // A wheel hanging over nothing does not count as a step: it trapped the car with its back wheels off the end
    // of the cul-de-sac, every move forward or back read as a kerb (10/12/2026).
    const step=grounds.some((g,i)=>g!==null&&now[i]!==null&&g-now[i]>CAR.maxStep);
    if(step)state.lastBlock=['escalon',grounds.map(v=>v===null?null:+v.toFixed(2)),now.map(v=>v===null?null:+v.toFixed(2))];
    if(Math.abs(nv)>1e-4&&(step||blocked(state.pos,state.heading,pos,heading,state.base,now,grounds))){
      state.bump=Math.min(1,Math.abs(nv)/6);state.v=-nv*.15;settle(dt,now);
    }else{
      state.pos.copy(pos);state.heading=heading;state.v=nv;
      const allFour=settle(dt,grounds);
      state.safeTimer+=dt;if(allFour&&state.safeTimer>.5){state.safe={pos:state.pos.clone(),heading:state.heading,base:state.base};state.safeTimer=0;}
    }
    state.spin-=state.v*dt/wheelRadius;state.bump=Math.max(0,state.bump-dt*3);
    if(state.base<(state.safe?.base??state.base)-8&&state.safe)reset(state.safe);
    place();
  }
  function reset(p){state.pos.copy(p.pos);state.heading=p.heading;state.base=p.base;state.v=state.vy=state.steer=0;place();}
  // Plan distance from a point to the body outline.
  function distanceTo(p){
    const f=forwardOf(state.heading),l=leftOf(f),d=V(p.x-state.pos.x,0,p.z-state.pos.z);
    const along=Math.max(0,Math.abs(d.dot(f))-CAR.halfLength),across=Math.max(0,Math.abs(d.dot(l))-CAR.halfWidth);
    return Math.hypot(along,across);
  }
  // Places to get out, driver's side first (left-hand drive): beside the front door, then the other side, behind, ahead.
  function exits(){
    const f=forwardOf(state.heading),l=leftOf(f),o=state.pos;
    return [[l,CAR.halfWidth+.55,.25],[l,-(CAR.halfWidth+.55),.25],[f,-(CAR.halfLength+.6),0],[f,CAR.halfLength+.6,0]]
      .map(([dir,dist,ahead])=>V(o.x+dir.x*dist+f.x*ahead,state.base,o.z+dir.z*dist+f.z*ahead));
  }
  const eye=()=>V(-.37,1.22,.1).applyMatrix4(rig.matrixWorld);   // driver's seat, left side
  place();
  return {CAR,rig,state,own,update,distanceTo,exits,eye,forward:()=>forwardOf(state.heading),wheels:wheels.length,frontSign};
}
