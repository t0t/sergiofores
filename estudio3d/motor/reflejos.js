// Reflejos: los espejos que pintan la escena desde la cámara reflejada y las dos capturas de ambiente (interior y
// patio) que toman los materiales que brillan.
import * as THREE from 'three';

export function crear(E){
  const {V,b2t,meta,meshName,POIS,renderer,scene,camera,player,colliders,mirrors}=E;
  // Espejos que reflejan (Sergio, 05/12: «los espejos de los baños deben reflejar»). Solo juego: un plano sobre la cara
  // del espejo que pinta la escena vista desde la cámara reflejada (como el Reflector de three). Se renderiza solo el
  // espejo más cercano a Sergio, a menos de meta.mirrors.near metros y con la cámara delante.
  const MIRROR=/^espejo/i;
  const MIRROR_VS=`uniform mat4 textureMatrix;varying vec4 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){vUv=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#include <logdepthbuf_vertex>
}`;
  const MIRROR_FS=`uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;
#include <logdepthbuf_pars_fragment>
void main(){
#include <logdepthbuf_fragment>
vec4 base=texture2DProj(tDiffuse,vUv);gl_FragColor=vec4(base.rgb*color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
  function setupMirrors(root){
    const cfg=meta.mirrors??{},found=[];
    root.traverse(m=>{if(m.isMesh&&MIRROR.test(m.name))found.push(m);});
    for(const m of found){
      m.updateMatrixWorld(true);
      // The mirror may be turned in plan (espejo_bano, ~16°): its normal is the area-weighted normal of its largest faces.
      const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry,pos=g.attributes.position,tris=[];
      const A=V(),B=V(),C=V(),e1=V(),e2=V();
      for(let i=0;i<pos.count;i+=3){
        A.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);B.fromBufferAttribute(pos,i+1).applyMatrix4(m.matrixWorld);C.fromBufferAttribute(pos,i+2).applyMatrix4(m.matrixWorld);
        const n=e1.subVectors(B,A).cross(e2.subVectors(C,A)).clone(),area=n.length()/2;if(area<1e-7)continue;
        tris.push({n:n.normalize(),area,p:[A.clone(),B.clone(),C.clone()]});
      }
      if(!tris.length)continue;
      const big=tris.reduce((x,y)=>y.area>x.area?y:x).n,normal=V();
      for(const t of tris){const d=t.n.dot(big);if(Math.abs(d)>.95)normal.addScaledVector(t.n,t.area*Math.sign(d));}
      normal.y=0;if(normal.lengthSq()<1e-6)continue;normal.normalize();
      const centre=new THREE.Box3().setFromObject(m).getCenter(V());
      // The room is the side with more free space (rays at three heights, ignoring the mirror, its LED and its cabinet).
      const ray=new THREE.Raycaster();ray.far=4;const others=colliders.filter(c=>!/espejo|mueble_lavabo/i.test(meshName(c)));
      const free=dir=>{let sum=0;for(const dy of [-.25,0,.25]){ray.set(centre.clone().add(V(0,dy,0)).addScaledVector(dir,.02),dir);const h=ray.intersectObjects(others,false)[0];sum+=h?h.distance:4;}return sum;};
      if(free(normal)<free(normal.clone().negate()))normal.negate();
      const u=V(0,1,0).cross(normal).normalize(),up=V(0,1,0);
      let frontArea=0,front=-Infinity,umin=Infinity,umax=-Infinity,vmin=Infinity,vmax=-Infinity;
      for(const t of tris){if(t.n.dot(normal)<.95)continue;frontArea+=t.area;for(const q of t.p){front=Math.max(front,q.dot(normal));const a=q.dot(u),c=q.y;umin=Math.min(umin,a);umax=Math.max(umax,a);vmin=Math.min(vmin,c);vmax=Math.max(vmax,c);}}
      if(g!==m.geometry)g.dispose();
      const width=(umax-umin)*(cfg.inset??.97),height=(vmax-vmin)*(cfg.inset??.97);
      if(!(width>.1&&height>.1))continue;
      // Round or oval glass covers ~π/4 of its box; a rectangle, all of it.
      const round=frontArea/((umax-umin)*(vmax-vmin))<.86;
      const geometry=round?new THREE.CircleGeometry(.5,64).scale(width,height,1):new THREE.PlaneGeometry(width,height);
      const res=cfg.resolution??768,aspect=width/height;
      const rt=new THREE.WebGLRenderTarget(aspect>=1?res:Math.round(res*aspect),aspect>=1?Math.round(res/aspect):res,{type:THREE.HalfFloatType,samples:4});
      const material=new THREE.ShaderMaterial({name:'espejo_reflejo',uniforms:{color:{value:new THREE.Color(cfg.tint??0xe8ecec)},tDiffuse:{value:rt.texture},textureMatrix:{value:new THREE.Matrix4()}},vertexShader:MIRROR_VS,fragmentShader:MIRROR_FS});
      const mesh=new THREE.Mesh(geometry,material);mesh.name=m.name+'_reflejo';
      // Plane point: front face, centred on its extent (u along the wall, y up); 3 mm in front of the glass.
      const along=centre.dot(u),off=(umin+umax)/2-along;
      mesh.position.copy(centre).addScaledVector(u,off).addScaledVector(normal,front+.003-centre.dot(normal));mesh.position.y=(vmin+vmax)/2;
      mesh.quaternion.setFromUnitVectors(V(0,0,1),normal);mesh.updateMatrixWorld(true);
      mesh.visible=false;scene.add(mesh);mirrors.push({mesh,rt,normal,round,source:m.name,camera:new THREE.PerspectiveCamera()});
      // Far away the mirror is polished metal: the room capture (captureReflections) gives it a believable sheen.
      m.material=new THREE.MeshStandardMaterial({name:'espejo_lejos',color:0xd8dcdc,metalness:1,roughness:.04});
    }
  }
  const mirrorDrawables=[],mirrorAway=[],mirrorSphere=new THREE.Sphere();
  function renderMirror(){
    if(!mirrors.length)return;
    const near=meta.mirrors?.near??5,p=E.playing?player:camera.position;
    let best=null,bd=near;
    for(const M of mirrors){
      const c=M.mesh.position,d=Math.hypot(c.x-p.x,c.z-p.z);
      const toCam=V().subVectors(camera.position,c);
      if(d<bd&&toCam.dot(M.normal)>0&&Math.abs(p.y+1-c.y)<2.5){best=M;bd=d;}
    }
    for(const M of mirrors)M.mesh.visible=M===best;
    if(!best)return;
    const M=best,c=M.mesh.position,n=M.normal,cam=M.camera;
    camera.updateMatrixWorld();
    const camPos=V().setFromMatrixPosition(camera.matrixWorld),rot=new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const view=V().subVectors(c,camPos).reflect(n).negate().add(c);
    const look=V(0,0,-1).applyMatrix4(rot).add(camPos),target=V().subVectors(c,look).reflect(n).negate().add(c);
    cam.position.copy(view);cam.up.set(0,1,0).applyMatrix4(rot).reflect(n);cam.lookAt(target);
    cam.near=camera.near;cam.far=camera.far;cam.updateMatrixWorld();cam.projectionMatrix.copy(camera.projectionMatrix);
    const tm=M.mesh.material.uniforms.textureMatrix.value;
    tm.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(M.mesh.matrixWorld);
    // Oblique near plane on the mirror: nothing behind the wall gets into the reflection.
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(n,c).applyMatrix4(cam.matrixWorldInverse);
    const clip=new THREE.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),e=cam.projectionMatrix.elements;
    const q=new THREE.Vector4((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
    clip.multiplyScalar(2/clip.dot(q));e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
    const prevTarget=renderer.getRenderTarget(),prevShadow=renderer.shadowMap.autoUpdate;
    M.mesh.visible=false;renderer.shadowMap.autoUpdate=false;
    // The reflection only shows the room (11/12): it redrew the whole house, ~630 calls a frame near a mirror. The
    // oblique near plane bends the far plane, so the camera's far cannot cut it; what lies beyond reach is hidden
    // for this pass only.
    const reach=meta.mirrors?.reach??10,away=mirrorAway;away.length=0;
    if(E.frame%30===0||!mirrorDrawables.length){mirrorDrawables.length=0;scene.traverse(o=>{if(o.isMesh&&o!==M.mesh)mirrorDrawables.push(o);});}
    for(const o of mirrorDrawables){if(!o.visible||!o.geometry)continue;const g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
      mirrorSphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);if(mirrorSphere.center.distanceTo(c)-mirrorSphere.radius>reach){o.visible=false;away.push(o);}}
    renderer.setRenderTarget(M.rt);renderer.clear();renderer.render(scene,cam);
    for(const o of away)o.visible=true;
    renderer.setRenderTarget(prevTarget);renderer.shadowMap.autoUpdate=prevShadow;M.mesh.visible=true;M.rendered=true;
  }
  // Real reflections: two HDR cube maps captured in the game itself at load (lit by the baked light), one in the
  // living room and one in the patio. Glass, pool, polished concrete and other glossy PBR materials reflect the one
  // of their zone instead of the open sky; what is outside both zones keeps the sky.
  function captureReflections(){
    const R=meta.reflections??{},size=R.size??256,pmrem=new THREE.PMREMGenerator(renderer);
    const zones=(R.zones??[{name:'interior',place:'Salón'},{name:'patio',place:'Patio y piscina'}]).map(z=>{
      const poi=POIS.find(p=>p.name===z.place);if(!poi)return null;
      const at=(poi.three?V(...poi.three):b2t(poi.pos)).add(V(0,z.height??1.5,0));return {...z,at};
    }).filter(Boolean);
    if(!zones.length)return null;
    const t0=performance.now();
    shootReflections(zones,size,pmrem);
    pmrem.dispose();
    // Assign: interior where the baked probe says the sky is mostly hidden; patio within its radius; glass and
    // water near the patio take the patio (they are seen from it).
    const byZone=Object.fromEntries(zones.map(z=>[z.name,z])),box=new THREE.Box3(),centre=V(),clones=new Map();let meshes=0;
    const radius=R.patioRadius??11,indoor=R.indoorBelow??.45;
    // Only what shines: glass, water, polished or metallic finishes and anything smoother than satin.
    const glossy=t=>t.isMeshStandardMaterial&&!t.envMap&&(t.roughness<.6||t.metalness>.3||/cristal|vidrio|agua|piscina|pulido|inox|acero|cromo|aluminio|metal/i.test(t.name));
    scene.traverse(m=>{
      if(!m.isMesh||!m.visible)return;
      const mats=Array.isArray(m.material)?m.material:[m.material];
      if(!mats.some(glossy))return;
      box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
      const sheer=mats.some(t=>/cristal|vidrio|agua|piscina/i.test(t.name));
      const nearPatio=byZone.patio&&Math.hypot(centre.x-byZone.patio.at.x,centre.z-byZone.patio.at.z)<radius;
      const f=E.probeAt?E.probeAt(centre.x,-centre.z,box.min.y):1;
      const zone=sheer&&nearPatio?byZone.patio:f<indoor?byZone.interior:nearPatio?byZone.patio:null;
      if(!zone||box.max.y<-.3)return;   // basement (wholly underground): no capture down there
      const convert=t=>{
        if(!glossy(t))return t;
        const key=t.uuid+zone.name;
        if(!clones.has(key)){
          const c=t.clone();c.onBeforeCompile=t.onBeforeCompile;c.customProgramCacheKey=t.customProgramCacheKey;
          c.envMap=zone.env;c.envMapIntensity=(R.intensity??1);
          // The capture already holds the room's light: the probe must not darken it a second time.
          if(t.userData.probeAmbient){const prev=t.onBeforeCompile;c.onBeforeCompile=(sh,r)=>{prev.call(t,sh,r);sh.uniforms.probeAmbient={value:1};};}
          clones.set(key,c);
        }
        return clones.get(key);
      };
      m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
    });
    reflectionState={zones,clones,size};
    return {zones:zones.map(z=>({name:z.name,at:z.at.toArray().map(v=>+v.toFixed(2))})),meshes,materials:clones.size,ms:Math.round(performance.now()-t0)};
  }
  let reflectionState=null;
  function shootReflections(zones,size,pmrem){
    // What would not belong in a reflection: thin glass (blended in linear HDR it would whiten the view).
    const hidden=[];
    scene.traverse(m=>{if(m.isMesh&&m.visible&&(Array.isArray(m.material)?m.material:[m.material]).every(t=>t.transparent&&!(t.transmission>0))){hidden.push([m,true]);m.visible=false;}});
    for(const z of zones){
      const rt=new THREE.WebGLCubeRenderTarget(size,{type:THREE.HalfFloatType});
      const cam=new THREE.CubeCamera(.05,250,rt);cam.position.copy(z.at);scene.add(cam);cam.update(renderer,scene);scene.remove(cam);
      z.env=pmrem.fromCubemap(rt.texture).texture;rt.dispose();
    }
    for(const [o,v] of hidden)o.visible=v;
    renderer.setRenderTarget(null);
  }
  // Each hour of the sun lights the patio and the rooms differently: the captures are taken again.
  function refreshReflections(){
    if(!reflectionState)return;
    const {zones,clones,size}=reflectionState,old=new Map(zones.map(z=>[z.name,z.env])),pmrem=new THREE.PMREMGenerator(renderer);
    shootReflections(zones,size,pmrem);pmrem.dispose();
    for(const c of clones.values())for(const z of zones)if(c.envMap===old.get(z.name))c.envMap=z.env;
    for(const t of old.values())t.dispose();
  }
  return {setupMirrors,renderMirror,captureReflections,refreshReflections};
}
