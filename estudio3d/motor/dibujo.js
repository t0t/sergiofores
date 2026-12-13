// Lo que hace barato el dibujo sin cambiar lo que se ve: la brisa de las plantas (en el sombreador), las matas
// fundidas en una malla, las piezas pequeñas que se esconden de lejos y lo fijo redibujado en pocas mallas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function crear(E){
  const {V,meta,scene,camera,broad,colliders,cameraColliders,groundColliders,viewFaders,roofs,water,mapMeshes,doors,mirrors,windowLeaves,movables}=E;
  // Scattered vegetation (Geometry Nodes instances: meadows, wheat, canes, the garage creeper) comes out of Blender
  // as 1.900 meshes, one draw call each. Static and never touched, so each meadow is merged into one mesh per
  // material. Anything the game moves, fades or collides with stays apart.
  // Web de Sergio Forés: brisa en las plantas. Cada hoja se mueve unos milímetros (meta.windM) con su propio compás y
  // con rachas que cruzan el patio; lo que está a ras de la base de su pieza (tronco, maceta) no se mueve: el peso
  // de cada vértice es su altura sobre el punto más bajo de su malla, hasta WIND_RISE. Con «reducir movimiento», nada.
  const windTime={value:0},windGeoms=new WeakSet(),windMats=new WeakSet(),WIND_RISE=.4;
  function addWind(m,materials){
    const g=m.geometry,p=g?.attributes.position;if(!p||m.isSkinnedMesh)return;
    if(!windGeoms.has(g)){
      windGeoms.add(g);m.updateWorldMatrix(true,false);
      const e=m.matrixWorld.elements,n=p.count,h=new Float32Array(n),w=new Uint8Array(n);let lo=Infinity;
      for(let i=0;i<n;i++){h[i]=e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i);if(h[i]<lo)lo=h[i];}
      for(let i=0;i<n;i++)w[i]=Math.min(255,(h[i]-lo)/WIND_RISE*255);
      g.setAttribute('wind',new THREE.BufferAttribute(w,1,true));
    }
    const amp=(meta.windM??.006).toFixed(4);
    for(const mt of materials){
      if(windMats.has(mt))continue;windMats.add(mt);
      const previous=mt.onBeforeCompile,key=mt.customProgramCacheKey?.()??'';
      mt.onBeforeCompile=(sh,r)=>{previous?.call(mt,sh,r);sh.uniforms.windTime=windTime;
        sh.vertexShader='attribute float wind;uniform float windTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;float ph=wp.x*2.1+wp.z*1.7+wp.y*1.3,gust=.4+.6*(.5+.5*sin(windTime*.4+wp.x*.23+wp.z*.19));
      transformed+=vec3(sin(windTime*1.7+ph),sin(windTime*2.3+ph*1.3)*.35,cos(windTime*1.4+ph*.8))*(wind*gust*${amp}/length(modelMatrix[0].xyz));}`);};
      mt.customProgramCacheKey=()=>'wind|'+key;mt.needsUpdate=true;
    }
  }
  function mergeScatteredPlants(){
    const busy=new Set([...colliders,...cameraColliders,...groundColliders,...viewFaders,...roofs,...water,...mapMeshes,...broad.dynamic]);
    const groups=new Map();
    scene.traverse(m=>{
      if(!m.isMesh||!/^GN_Instance/.test(m.name)||busy.has(m)||!m.visible||Array.isArray(m.material)||m.isSkinnedMesh||m.morphTargetInfluences)return;
      const g=m.geometry,key=[m.parent.uuid,m.material.uuid,Object.keys(g.attributes).sort().join(),m.castShadow,m.receiveShadow].join('|');
      let e=groups.get(key);if(!e)groups.set(key,e={parent:m.parent,material:m.material,list:[]});e.list.push(m);
    });
    let before=0,after=0;
    for(const e of groups.values()){
      if(e.list.length<2)continue;
      e.parent.updateWorldMatrix(true,true);const inv=e.parent.matrixWorld.clone().invert();
      const geoms=e.list.map(m=>{
        let g=m.geometry.clone();if(!g.index){const n=g.attributes.position.count,idx=new (n>65535?Uint32Array:Uint16Array)(n);for(let i=0;i<n;i++)idx[i]=i;g.setIndex(new THREE.BufferAttribute(idx,1));}
        const mat=inv.clone().multiply(m.matrixWorld);g.applyMatrix4(mat);
        if(mat.determinant()<0){const I=g.index.array;for(let i=0;i<I.length;i+=3){const t=I[i+1];I[i+1]=I[i+2];I[i+2]=t;}}
        for(const k of Object.keys(g.morphAttributes))delete g.morphAttributes[k];return g;
      });
      const merged=mergeGeometries(geoms,false);if(!merged)continue;
      const mesh=new THREE.Mesh(merged,e.material);mesh.name='GN_merged_'+e.parent.name;mesh.castShadow=e.list[0].castShadow;mesh.receiveShadow=e.list[0].receiveShadow;
      mesh.userData.sourceName=e.parent.userData?.name??e.parent.name;e.parent.add(mesh);
      for(const m of e.list)m.removeFromParent();before+=e.list.length;after++;
    }
    return {before,after};
  }
  // Small pieces (cups, books, handles, under 25 cm): no shadow, and hidden beyond a distance that grows with their
  // size. With them, 4.300 meshes cast shadows and each frame drew 5.000–10.000 calls.
  const smallPieces=[];let smallTimer=0;
  function setupSmallPieces(){
    const keep=new Set();for(const m of roofs)keep.add(m);for(const d of doors)keep.add(d.mesh);for(const M of mirrors)keep.add(M.mesh);
    const sphere=new THREE.Sphere(),scale=V();
    scene.traverse(m=>{
      if(!m.isMesh||keep.has(m)||!m.visible||m.isSkinnedMesh||!m.geometry)return;
      if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
      sphere.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);if(sphere.radius>=.25)return;
      m.castShadow=false;smallPieces.push({mesh:m,centre:sphere.center.clone(),far:14+sphere.radius*90});
    });
  }
  function cullSmallPieces(dt){
    smallTimer-=dt;if(smallTimer>0)return;smallTimer=.25;
    const c=camera.position;for(const p of smallPieces)p.mesh.visible=p.centre.distanceToSquared(c)<p.far*p.far;
  }
  // Static batching for drawing (11/12): each frame drew ~1.900 meshes, plus ~1.400 again into the sun's near shadow,
  // one call each. Everything that never moves, fades or toggles is redrawn as one mesh per material, shadow flags
  // and 12 m cell (so frustum culling still works). The originals stay in the scene as they were (visible, same
  // geometry and BVH) for rays, seats and names; only their material becomes an invisible stand-in with the same
  // side, so three skips them when drawing while raycasts still see the right faces. Small pieces are merged per
  // cell too and the cell keeps their distance culling.
  const STATIC_CELL=12,hiddenStandIns=new Map();let staticDraw=null;
  function hiddenStandIn(side){let h=hiddenStandIns.get(side);if(!h){h=new THREE.MeshBasicMaterial({visible:false,side});h.name='game_dibujo_fundido';hiddenStandIns.set(side,h);}return h;}
  function floatCopy(at){const n=at.count,s=at.itemSize,a=new Float32Array(n*s);for(let i=0;i<n;i++)for(let c=0;c<s;c++)a[i*s+c]=at.getComponent(i,c);return new THREE.BufferAttribute(a,s);}
  function mergeStaticForDraw(root){
    const t0=performance.now(),keep=new Set([...roofs,...doors.map(d=>d.mesh),...water,...viewFaders,...mirrors.map(M=>M.mesh),...windowLeaves.map(l=>l.mesh),...movables.flatMap(u=>u.meshes),...broad.dynamic]);
    const small=new Map(smallPieces.map(p=>[p.mesh,p])),groups=new Map(),box=new THREE.Box3(),centre=V();
    root.updateMatrixWorld(true);
    root.traverse(m=>{
      if(!m.isMesh||m.isInstancedMesh||m.isSkinnedMesh||keep.has(m)||!m.visible||!m.geometry?.attributes.position||Array.isArray(m.material)||!m.material?.visible)return;
      if(m.morphTargetInfluences||Object.keys(m.geometry.morphAttributes).length||m.material.transparent||m.material.transmission>0)return;
      for(let o=m;o;o=o.parent)if(!o.visible)return;
      box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
      const g=m.geometry,attrs=Object.keys(g.attributes).sort().map(k=>k+g.attributes[k].itemSize).join(),sp=small.get(m);
      const key=[m.material.uuid,attrs,m.castShadow,m.receiveShadow,!!sp,Math.floor(centre.x/STATIC_CELL),Math.floor(centre.z/STATIC_CELL)].join('|');
      let e=groups.get(key);if(!e)groups.set(key,e={material:m.material,list:[],small:[]});e.list.push(m);if(sp)e.small.push(sp);
    });
    let before=0,after=0;const smallCells=[];
    for(const e of groups.values()){
      if(e.list.length<2)continue;
      const geoms=e.list.map(m=>{
        const src=m.geometry,g=new THREE.BufferGeometry();
        for(const k of Object.keys(src.attributes))g.setAttribute(k,floatCopy(src.attributes[k]));
        const n=src.attributes.position.count;let idx;
        if(src.index){idx=new Uint32Array(src.index.count);for(let i=0;i<idx.length;i++)idx[i]=src.index.getX(i);}else{idx=new Uint32Array(n);for(let i=0;i<n;i++)idx[i]=i;}
        if(m.matrixWorld.determinant()<0)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}
        g.setIndex(new THREE.BufferAttribute(idx,1));g.applyMatrix4(m.matrixWorld);return g;
      });
      const merged=mergeGeometries(geoms,false);if(!merged)continue;
      merged.computeBoundingBox();merged.computeBoundingSphere();
      const mesh=new THREE.Mesh(merged,e.material);mesh.name='game_dibujo_fundido';mesh.castShadow=e.list[0].castShadow;mesh.receiveShadow=e.list[0].receiveShadow;
      mesh.matrixAutoUpdate=false;mesh.updateMatrixWorld(true);root.add(mesh);
      for(const m of e.list){m.material=hiddenStandIn(m.material.side);m.castShadow=false;}
      if(e.small.length){
        const c=merged.boundingSphere.center.clone();let far=0;for(const p of e.small)far=Math.max(far,p.far+p.centre.distanceTo(c));
        for(const p of e.small){p.mesh.visible=true;const i=smallPieces.indexOf(p);if(i>=0)smallPieces.splice(i,1);}
        smallCells.push({mesh,centre:c,far});
      }
      before+=e.list.length;after++;
    }
    smallPieces.push(...smallCells);
    return {before,after,ms:Math.round(performance.now()-t0)};
  }
  return {windTime,addWind,mergeScatteredPlants,setupSmallPieces,cullSmallPieces,mergeStaticForDraw};
}
