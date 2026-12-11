// A ledge is accepted only when the full approach, ascent and mantle route is
// clear. Vectors are Three.js-compatible; keeping this module renderer-free
// lets the same solver run against synthetic fixtures and the exported house.
const BODY_RADIUS=.23;
const BODY_HEIGHT=1.78;
const WALL_REACH=.7;
const MIN_FACING_COS=.65;
const MAX_RISE=5;
const ASCENT_SPEED=.65;
const EPS=.002;
const smooth=t=>t*t*(3-2*t);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function hitNormal(hit){
  if(hit.normal)return hit.normal.clone().normalize();
  if(!hit.face?.normal)return null;
  const normal=hit.face.normal.clone();
  if(hit.object?.matrixWorld)normal.transformDirection(hit.object.matrixWorld);
  return normal.normalize();
}
function cast(raycast,origin,direction,length,kind){
  return (raycast(origin,direction,length,kind)??[])
    .filter(hit=>Number.isFinite(hit.distance)&&hit.distance>=0&&hit.distance<=length+EPS)
    .sort((a,b)=>a.distance-b.distance);
}
function clearSegment(a,b,normal,raycast,debug,segment){
  const movement=b.clone().sub(a),length=movement.length();
  if(length<1e-5)return true;
  const direction=movement.divideScalar(length),tangent=normal.clone().set(-normal.z,0,normal.x);
  const zero=normal.clone().multiplyScalar(0);
  const offsets=[zero,normal.clone().multiplyScalar(BODY_RADIUS),normal.clone().multiplyScalar(-BODY_RADIUS),tangent.clone().multiplyScalar(BODY_RADIUS),tangent.clone().multiplyScalar(-BODY_RADIUS)];
  // Corners of low retaining walls can enter between the cardinal samples.
  // Cover the diagonal circumference as well before selecting ground travel.
  for(const a of [-1,1])for(const b of [-1,1])offsets.push(normal.clone().multiplyScalar(a*BODY_RADIUS/Math.SQRT2).addScaledVector(tangent,b*BODY_RADIUS/Math.SQRT2));
  for(const height of [.055,.4,.8,1.2,1.55,BODY_HEIGHT]){
    for(const offset of offsets){
      const origin=a.clone().add(offset);origin.y+=height;
      const collision=cast(raycast,origin,direction,length,'solid')[0];
      if(collision){debug?.({reason:'route-blocked',segment,object:collision.object?.name,point:collision.point?.toArray(),origin:origin.toArray(),direction:direction.toArray()});return false;}
    }
  }
  return true;
}
function clearStandingSpace(feet,normal,raycast){
  const up=feet.clone().set(0,1,0),tangent=normal.clone().set(-normal.z,0,normal.x);
  for(const offset of [normal.clone().multiplyScalar(0),normal.clone().multiplyScalar(BODY_RADIUS),normal.clone().multiplyScalar(-BODY_RADIUS),tangent.clone().multiplyScalar(BODY_RADIUS),tangent.clone().multiplyScalar(-BODY_RADIUS)]){
    const origin=feet.clone().add(offset);origin.y+=.05;
    if(cast(raycast,origin,up,BODY_HEIGHT-.05,'solid').length)return false;
  }
  return true;
}

export function findClimbTarget({position,forward,raycast,canStand,debug}){
  // Climbing belongs to exterior facades. An interior ceiling or roof above
  // Sergio makes the action ineligible even if a different ledge is reachable.
  const overheadOrigin=position.clone();overheadOrigin.y+=1.85;
  const overhead=cast(raycast,overheadOrigin,position.clone().set(0,1,0),6,'solid')[0];
  if(overhead){debug?.({reason:'overhead',object:overhead.object?.name,point:overhead.point?.toArray()});return null;}
  const direction=forward.clone();direction.y=0;
  if(direction.lengthSq()<1e-8)return null;
  direction.normalize();
  const candidates=[];
  for(const height of [1,1.5]){
    const origin=position.clone();origin.y+=height;
    // Reach is the perpendicular distance to the facade, not the longer
    // diagonal ray. This keeps a near wall reachable while approaching at 45°.
    for(const hit of cast(raycast,origin,direction,WALL_REACH/MIN_FACING_COS,'walls')){
      const normal=hitNormal(hit);
      if(!normal||Math.abs(normal.y)>=.25||normal.dot(direction)>-MIN_FACING_COS){debug?.({reason:'wall-normal',object:hit.object?.name,normal:normal?.toArray(),dot:normal?.dot(direction)});continue;}
      if(hit.distance*-normal.dot(direction)>WALL_REACH+EPS){debug?.({reason:'out-of-reach',object:hit.object?.name,perpendicularDistance:hit.distance*-normal.dot(direction)});continue;}
      normal.y=0;normal.normalize();
      if(hit.object?.userData?.climbable===false)continue;
      candidates.push({hit,normal});
      break;
    }
  }
  candidates.sort((a,b)=>a.hit.distance-b.hit.distance);
  if(!candidates.length)debug?.({reason:'no-wall'});
  const down=position.clone().set(0,-1,0);
  for(const {hit,normal}of candidates){
    for(const inset of [.55,.7,.85]){
      const origin=hit.point.clone().addScaledVector(normal,-inset);origin.y=position.y+MAX_RISE+.05;
      for(const topHit of cast(raycast,origin,down,MAX_RISE-.45,'tops')){
        const topNormal=hitNormal(topHit),rise=topHit.point.y-position.y;
        if(!topNormal||topNormal.y<=.65||rise<=.5||rise>MAX_RISE)continue;
        const end=topHit.point.clone();end.y+=.015;
        if(!canStand(end)||!clearStandingSpace(end,normal,raycast)){debug?.({reason:'landing-blocked',end:end.toArray()});continue;}
        const grab=hit.point.clone().addScaledVector(normal,BODY_RADIUS+.13);grab.y=position.y;
        const hang=grab.clone();hang.y=Math.max(grab.y,topHit.point.y-1.6);
        // Raise the feet outside the wall before crossing the roof edge.
        const lift=grab.clone();lift.y=topHit.point.y+.16;
        const across=end.clone();across.y=lift.y;
        const route=[position.clone(),grab,hang,lift,across,end];
        if(!route.slice(1).every((point,i)=>clearSegment(route[i],point,normal,raycast,debug,['grab','ascent','lift','across','settle'][i])))continue;
        const anchor=hit.point.clone();anchor.y=topHit.point.y-.12;
        return {
          normal:normal.clone(),anchor,start:position.clone(),hang:hang.clone(),end:end.clone(),
          topY:topHit.point.y,wallName:hit.object?.name??'wall',
          route:{grab,hang,lift,across,end},
        };
      }
    }
  }
  debug?.({reason:'no-clear-ledge'});
  return null;
}

// The playable climb is the clear exterior panel beside the entrance. Keep
// this authored interaction separate from the generic ledge geometry solver.
export const DEFAULT_ENTRANCE_CLIMB=Object.freeze({
  wallName:'GAME_muro_nicho001',anchor:[13.796,0,-2.4],normal:[1,0,0],roofTop:2.9,
  zone:{minDistance:.004,maxDistance:2.004,minLateral:-1.35,maxLateral:1.85,minY:-.85,maxY:1.3},
});
// An authored climb may name objects that the route ignores (a ladder is
// climbed through, not around) and a stand-off from the wall (its rungs).
function ignoring(raycast,names){
  if(!names?.length)return raycast;
  const ignored=object=>{for(let o=object;o;o=o.parent){const n=(o.name??'').toLowerCase();if(names.some(k=>n.includes(k.toLowerCase())))return true;}return false;};
  return (origin,direction,length,kind)=>(raycast(origin,direction,length,kind)??[]).filter(hit=>!ignored(hit.object));
}
export function findEntranceClimbTarget({position,raycast:baseRaycast,canStand,debug,entrance}){
  const config={...DEFAULT_ENTRANCE_CLIMB,...entrance},zone={...DEFAULT_ENTRANCE_CLIMB.zone,...entrance?.zone};
  const raycast=ignoring(baseRaycast,config.ignore),standOff=config.standOff??.36;
  const base=position.clone().fromArray(config.anchor),normal=position.clone().fromArray(config.normal);normal.y=0;
  if(normal.lengthSq()<1e-8)return null;normal.normalize();
  const tangent=normal.clone().set(-normal.z,0,normal.x),relative=position.clone().sub(base);
  const distance=relative.dot(normal),lateral=relative.dot(tangent);
  if(distance<zone.minDistance-1e-6||distance>zone.maxDistance+1e-6||lateral<zone.minLateral-1e-6||lateral>zone.maxLateral+1e-6||relative.y<zone.minY||relative.y>zone.maxY){
    debug?.({reason:'outside-entrance-zone'});return null;
  }
  // This is an authored interaction, not a directional wall sensor. The
  // destination and outside-wall line belong to this particular entrance.
  const down=position.clone().set(0,-1,0),roofOrigin=base.clone().addScaledVector(normal,-(config.landingInset??.55));roofOrigin.y=config.roofTop+.6;
  const roof=cast(raycast,roofOrigin,down,1,'tops').find(hit=>hitNormal(hit)?.y>.65&&hit.point.y>config.roofTop-.3&&hit.point.y<config.roofTop+.2);
  if(!roof){debug?.({reason:'entrance-roof-missing'});return null;}
  const end=roof.point.clone();end.y+=.015;
  if(!canStand(end)||!clearStandingSpace(end,normal,raycast)){debug?.({reason:'entrance-landing-blocked'});return null;}
  const outward=position.clone().addScaledVector(normal,Math.max(0,standOff+.024-distance));
  // The actual east retaining wall reaches .552 m. A small assisted hop
  // clears it before moving towards the wall; its top is not a ceiling.
  const raised=outward.clone();raised.y=Math.max(position.y,base.y+.72);
  const grab=base.clone().addScaledVector(normal,standOff);grab.y=position.y;
  // Keep the alignment on the ground whenever the full route is already
  // clear. Only the retaining wall / rising terrain needs the assisted hop.
  const needsHop=!clearSegment(outward,grab,normal,raycast,null,'entrance-align');
  if(needsHop)grab.y=raised.y;
  const hang=grab.clone();hang.y=Math.max(grab.y,roof.point.y-1.6);
  // A parapet on the edge (peto at 3.20 over a 2.90 roof) must be cleared: lift to its top, not only to the roof.
  let edgeTop=roof.point.y;
  for(const k of [0,.15,.3]){const o=base.clone().addScaledVector(normal,-k);o.y=config.roofTop+2;
    const hit=cast(raycast,o,down,2.3,'solid')[0];if(hit)edgeTop=Math.max(edgeTop,hit.point.y);}
  const lift=grab.clone();lift.y=Math.max(roof.point.y+.16,edgeTop+.12);
  const across=end.clone();across.y=lift.y;
  const supportExitRaycast=(origin,direction,length,kind)=>(raycast(origin,direction,length,kind)??[]).filter(hit=>{
    // At ground level the old controller can leave the feet overlapping a
    // low curb. Permit only travel OUT of that support. Entering faces and
    // every obstacle above .65 m still block, including ceilings and walls.
    // Three.js flips interpolated hit.normal against the ray. Exit tests
    // need the geometric face orientation, which retains its winding.
    const n=hit.face?.normal?.clone()??hitNormal(hit);
    if(hit.face?.normal&&hit.object?.matrixWorld)n.transformDirection(hit.object.matrixWorld);
    return !(kind==='solid'&&hit.point?.y<=base.y+.65&&n&&n.dot(direction)>.05);
  });
  if(!clearSegment(position,outward,normal,supportExitRaycast,debug,'entrance-outward'))return null;
  if(needsHop&&(!clearSegment(outward,raised,normal,supportExitRaycast,debug,'entrance-hop')||
     !clearSegment(raised,grab,normal,raycast,debug,'entrance-align')))return null;
  const route=[grab,hang,lift,across,end];
  if(!route.slice(1).every((point,i)=>clearSegment(route[i],point,normal,raycast,debug,['ascent','lift','across','settle'][i])))return null;
  const anchor=base.clone();anchor.y=roof.point.y-.12;
  return {normal,anchor,start:position.clone(),hang:hang.clone(),end:end.clone(),topY:roof.point.y,
    wallName:config.wallName,interaction:config.interaction??'entrance',approach:needsHop?[outward,raised,grab]:[outward,grab],route:{grab,hang,lift,across,end}};
}

export function createClimbMotion(target){
  if(!target)throw new TypeError('A verified climb target is required');
  const {grab,hang,lift,across,end}=target.route;
  const ascent=Math.max(0,hang.y-grab.y);
  let approachFrom=target.start;
  const approachSegments=target.approach?target.approach.map(point=>{
    const segment={phase:'grab',from:approachFrom.clone(),to:point.clone(),duration:Math.max(.12,approachFrom.distanceTo(point)/1.7)};approachFrom=point;return segment;
  }).filter(segment=>segment.from.distanceToSquared(segment.to)>1e-10):[{phase:'grab',from:target.start.clone(),to:grab.clone(),duration:target.grabDuration??.18}];
  const segments=[...approachSegments,
    {phase:'climb',from:grab.clone(),to:hang.clone(),duration:ascent/ASCENT_SPEED},
    {phase:'mantle',from:hang.clone(),to:lift.clone(),duration:Math.max(.25,(lift.y-hang.y)/1.1)},
    {phase:'mantle',from:lift.clone(),to:across.clone(),duration:Math.max(.45,lift.distanceTo(across)/1.2)},
    {phase:'mantle',from:across.clone(),to:end.clone(),duration:.25},
  ];
  let time=0;
  for(const segment of segments){segment.startTime=time;time+=segment.duration;segment.endTime=time;}
  return {target,segments,elapsed:0,duration:time,ascent,mantleStart:segments.find(segment=>segment.phase==='mantle').startTime,position:target.start.clone(),done:false};
}

export function advanceClimbMotion(state,dt){
  state.elapsed=Math.min(state.duration,state.elapsed+Math.max(0,Number.isFinite(dt)?dt:0));
  const segment=state.segments.find(s=>s.duration>0&&state.elapsed<s.endTime-1e-10);
  if(!segment){
    state.done=true;state.position.copy(state.target.end);
    return {position:state.position.clone(),phase:'done',phaseProgress:1,climbDistance:state.ascent,done:true};
  }
  const progress=clamp((state.elapsed-segment.startTime)/segment.duration,0,1);
  // Uniform ascent keeps the hand-over-hand clip in step with vertical travel.
  state.position.copy(segment.from).lerp(segment.to,segment.phase==='climb'?progress:smooth(progress));
  const phaseProgress=segment.phase==='mantle'
    ?clamp((state.elapsed-state.mantleStart)/(state.duration-state.mantleStart),0,1):progress;
  const climbDistance=segment.phase==='grab'?0:segment.phase==='climb'?state.ascent*progress:state.ascent;
  return {position:state.position.clone(),phase:segment.phase,phaseProgress,climbDistance,done:false};
}
