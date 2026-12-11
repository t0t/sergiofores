// Metres, seconds and radians. No renderer dependency: the same controller is
// exercised by the movement checks and used by keyboard and touch input.
export const WALK_SPEED=1.45;
export const RUN_SPEED=3.15;
export const FIXED_STEP=1/60;
export const MAX_FRAME_TIME=.15;
export const angleDelta=(from,to)=>((to-from+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt);

export function createLocomotion(facing=0){
  return {vx:0,vz:0,facing,turnSpeed:0,measuredSpeed:0,distance:0,forwardLean:0,sideLean:0,runBlend:0,movingBlend:0,airBlend:0};
}
export function resetLocomotion(state,facing=state.facing){Object.assign(state,createLocomotion(facing));}

export function advanceLocomotion(state,input,dt){
  let x=input.x,z=input.z;
  const magnitude=Math.hypot(x,z);
  if(magnitude>1){x/=magnitude;z/=magnitude;}
  const amount=Math.min(1,magnitude);
  const targetX=-Math.sin(input.yaw)*z+Math.cos(input.yaw)*x;
  const targetZ=-Math.cos(input.yaw)*z-Math.sin(input.yaw)*x;
  const oldFacing=state.facing;
  let alignment=1;
  if(amount>.025){
    const desired=Math.atan2(-targetX,-targetZ);
    const difference=angleDelta(state.facing,desired);
    const turn=clamp(difference*(1-Math.exp(-11*dt)),-5.2*dt,5.2*dt);
    state.facing+=turn;
    // Plant, turn, then advance instead of skating backwards through a U-turn.
    alignment=.12+.88*Math.pow(Math.max(0,Math.cos(angleDelta(state.facing,desired))),.65);
  }
  state.turnSpeed=damp(state.turnSpeed,angleDelta(oldFacing,state.facing)/dt,12,dt);
  const targetSpeed=(input.running?RUN_SPEED:WALK_SPEED)*alignment;
  const desiredX=targetX*targetSpeed,desiredZ=targetZ*targetSpeed;
  const previousX=state.vx,previousZ=state.vz;
  const dx=desiredX-state.vx,dz=desiredZ-state.vz,difference=Math.hypot(dx,dz);
  const braking=amount<.025||state.vx*desiredX+state.vz*desiredZ<0;
  const acceleration=(braking?8.2:input.running?5.8:5.2)*(input.grounded===false?.35:1);
  const change=Math.min(1,acceleration*dt/Math.max(difference,.00001));
  state.vx+=dx*change;state.vz+=dz*change;
  if(amount<.025&&Math.hypot(state.vx,state.vz)<.008)state.vx=state.vz=0;
  const forwardAcceleration=(-(state.vx-previousX)*Math.sin(state.facing)-(state.vz-previousZ)*Math.cos(state.facing))/dt;
  const lean=clamp(forwardAcceleration*.012,-.055,.075)+(input.running?.035:0)*state.runBlend;
  state.forwardLean=damp(state.forwardLean,lean,7,dt);
  state.sideLean=damp(state.sideLean,clamp(state.turnSpeed*state.measuredSpeed*.016,-.075,.075),9,dt);
  return {x:(previousX+state.vx)*.5*dt,z:(previousZ+state.vz)*.5*dt};
}

export function observeLocomotion(state,displacement,dt,grounded){
  const speed=Math.hypot(displacement.x,displacement.z)/dt;
  const intendedSpeed=Math.hypot(state.vx,state.vz);
  // Drop velocity into a wall; retain the component that actually slid along it.
  if(speed<intendedSpeed*.55){state.vx=displacement.x/dt;state.vz=displacement.z/dt;}
  state.measuredSpeed=damp(state.measuredSpeed,speed,speed<state.measuredSpeed?18:10,dt);
  if(grounded)state.distance+=Math.hypot(displacement.x,displacement.z);
  const move=clamp(state.measuredSpeed/.22,0,1)*(grounded?1:0);
  state.movingBlend=damp(state.movingBlend,move,move<state.movingBlend?13:10,dt);
  const run=clamp((state.measuredSpeed-1.65)/(RUN_SPEED-1.65),0,1);
  state.runBlend=damp(state.runBlend,run*run*(3-2*run),8,dt);
  state.airBlend=damp(state.airBlend,grounded?0:1,16,dt);
  return speed;
}

export function stepSimulation(accumulator,frameTime,step){
  accumulator+=Math.min(Math.max(frameTime,0),MAX_FRAME_TIME);
  while(accumulator+1e-10>=FIXED_STEP){step(FIXED_STEP);accumulator-=FIXED_STEP;}
  return Math.max(0,accumulator);
}
