// Preparación de la casa recién leída: huecos que se recortan en planta, mosquiteras perforadas y, pieza a pieza,
// sus materiales y su papel en el paseo (colisión, suelo, techo, asiento, puerta, planta con brisa, línea del mapa).
import * as THREE from 'three';

export function crear(E){
  const {V,meta,CALM,renderer,meshName,matchesSourceName,addWind,architectureDoorRooms,
    colliders,groundColliders,cameraColliders,viewFaders,roofs,doors,water,seatMeshes,mapSegments}=E;
  const SEAT_NAME=/sofa|silla|sillon|sillón|butaca|banco|taburete|chair|stool|bench|puff|tumbona/;
  // Thin outdoor pieces (the corten fence, the access gates) are not obstacles for a camera: they are kept apart.
  const VIEW_FADE=/(?:^|\s)(?:game_)?(?:valla_|acceso_puerta_|acceso_pano_|acceso_caja_|silla_huevo_)/;
  // Plan holes cut at load (meta.planHoles): a rectangle in Blender XY removed from a flat piece, with every vertex
  // attribute (normals, UVs, light-map UVs) interpolated along the cut. For pieces whose hole in the .blend lags behind.
  function cutPlanHoles(root){
    for(const spec of meta.planHoles??[]){
      const [x0,y0,x1,y1]=spec.rectBlenderXY,zmin=-y1,zmax=-y0;   // Blender XY → three.js XZ
      root.traverse(m=>{
        if(!m.isMesh||!matchesSourceName(m,spec.object))return;
        m.updateWorldMatrix(true,false);const inv=m.matrixWorld.clone().invert(),src=m.geometry,names=Object.keys(src.attributes);
        const index=src.index,count=index?index.count:src.attributes.position.count,out={};for(const k of names)out[k]=[];
        const w=new THREE.Vector3(),vert=i=>{const v={};for(const k of names){const at=src.attributes[k];v[k]=[];for(let c=0;c<at.itemSize;c++)v[k].push(at.getComponent(i,c));}w.fromBufferAttribute(src.attributes.position,i).applyMatrix4(m.matrixWorld);v.x=w.x;v.z=w.z;return v;};
        const lerp=(a,b,t)=>{const v={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};for(const k of names)v[k]=a[k].map((x,c)=>x+(b[k][c]-x)*t);return v;};
        const split=(poly,key,cut,keepBelow)=>{const keep=[],rest=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=a[key]-cut,db=b[key]-cut;
          (da<0?keep:rest).push(a);if(da*db<0){const v=lerp(a,b,da/(da-db));keep.push(v);rest.push(v);}}
          return keepBelow?[keep,rest]:[rest,keep];};
        const emit=poly=>{for(let i=1;i+1<poly.length;i++)for(const v of [poly[0],poly[i],poly[i+1]])for(const k of names)out[k].push(...v[k]);};
        let removed=0;
        for(let t=0;t<count;t+=3){
          let poly=[0,1,2].map(j=>vert(index?index.getX(t+j):t+j));
          const xs=poly.map(v=>v.x),zs=poly.map(v=>v.z);
          if(Math.max(...xs)<=x0||Math.min(...xs)>=x1||Math.max(...zs)<=zmin||Math.min(...zs)>=zmax){emit(poly);continue;}
          let keep;removed++;
          [keep,poly]=split(poly,'x',x0,true);if(keep.length>2)emit(keep);if(poly.length<3)continue;
          [keep,poly]=split(poly,'x',x1,false);if(keep.length>2)emit(keep);if(poly.length<3)continue;
          [keep,poly]=split(poly,'z',zmin,true);if(keep.length>2)emit(keep);if(poly.length<3)continue;
          [keep,poly]=split(poly,'z',zmax,false);if(keep.length>2)emit(keep);
        }
        if(!removed)return;
        const g=new THREE.BufferGeometry();for(const k of names){const at=src.attributes[k];g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(out[k]),at.itemSize,at.normalized));}
        g.computeBoundingBox();g.computeBoundingSphere();if(src.boundsTree)g.computeBoundsTree({indirect:true});m.geometry=g;
      });
    }
  }
  // Mosquiteras: black perforated sheet (Sergio, 05/12: «deben ser perforadas y de color negro»). The .blend draws the
  // holes procedurally (4,2 mm every 6 mm); here a small tiling alpha map does it, with UVs laid flat on the sheet in
  // metres, so it reads as perforated up close and as a dark veil from afar (mipmaps average the holes).
  function perforateScreens(root){
    const pitch=meta.screenPerforation?.pitch??.006,hole=meta.screenPerforation?.hole??.7;
    let map=null;
    root.traverse(m=>{
      if(!m.isMesh)return;const mats=Array.isArray(m.material)?m.material:[m.material];
      if(!mats.every(x=>/mosquitera/i.test(x.name)))return;
      if(!map){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,64,64);
        g.fillStyle='#000';g.beginPath();g.arc(32,32,32*hole,0,Math.PI*2);g.fill();
        map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;}
      const geo=m.geometry.clone(),pos=geo.attributes.position;m.updateMatrixWorld(true);
      const nrm=new THREE.Vector3(),a=V(),b=V(),c3=V();
      a.fromBufferAttribute(pos,0).applyMatrix4(m.matrixWorld);b.fromBufferAttribute(pos,1).applyMatrix4(m.matrixWorld);c3.fromBufferAttribute(pos,2).applyMatrix4(m.matrixWorld);
      nrm.subVectors(b,a).cross(V().subVectors(c3,a));nrm.y=0;if(nrm.lengthSq()<1e-9)nrm.set(0,0,1);nrm.normalize();
      const u=V(-nrm.z,0,nrm.x),uv=new Float32Array(pos.count*2),w=V();
      for(let i=0;i<pos.count;i++){w.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);uv[2*i]=w.dot(u)/pitch;uv[2*i+1]=w.y/pitch;}
      geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.computeBoundsTree?.();m.geometry=geo;
      const mat=new THREE.MeshStandardMaterial({name:mats[0].name,color:0x050505,roughness:.55,metalness:.4,alphaMap:map,transparent:true,depthWrite:false,side:THREE.DoubleSide});
      m.material=mat;m.castShadow=false;
    });
  }
  function prepareHouse(root){
    root.updateMatrixWorld(true);
    const vegetationCache=new WeakMap(),simpleMaterialCache=new Map(),roomZones=architectureDoorRooms();
    const architectureNames=new Set(meta.architectureMaterialNames??[]);
    const textureAnisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    function isArchitectureMaterial(material){
      return meta.architectureMaterials===true&&(material.userData.architecture===true||architectureNames.has(material.name));
    }
    const vegetationPattern=/grass|hierba|arbol|árbol|pino|arbusto|hojas|searsia|crystalline|vegetacion|vegetación|canas|cañas|flores|flower|(?:^|\s)(?:game_)?(?:mata_|matorral_|pampa_|olivo_|planta_|enredadera_|minipatio_canas|ramas_secas_)|alocasia|colocasia|cordyline|filodendro|palmito|palmera|strelitzia|lentisco|monstera|helecho|agave|aloe|cactus|suculenta|yuca|yucca|bambu|bambú|kentia|dracena|ficus/;   // plants are walked through (Sergio, 06/12: «las plantas no son obstáculos»)
    function isVegetation(object){
      if(!object)return false;if(vegetationCache.has(object))return vegetationCache.get(object);
      const value=object.userData.vegetation===true||object.userData.gameVegetation===true||object.userData.gameCategory==='vegetation'||vegetationPattern.test(meshName(object).toLowerCase())||isVegetation(object.parent);
      vegetationCache.set(object,value);return value;
    }
    function simpleMaterial(material){
      // The exported architectural finish keeps its PBR textures and parameters.
      if(isArchitectureMaterial(material))return material;
      if(simpleMaterialCache.has(material))return simpleMaterialCache.get(material);
      const plain=new THREE.MeshLambertMaterial({name:material.name,color:material.color??0xffffff,emissive:material.emissive??0x000000,opacity:material.opacity,transparent:material.transparent,vertexColors:false,side:THREE.DoubleSide});
      plain.depthWrite=!plain.transparent;simpleMaterialCache.set(material,plain);return plain;
    }
    root.traverse(m=>{
      if(!m.isMesh)return;const name=meshName(m),lower=name.toLowerCase();
      // Objects hidden in the game (e.g. the 3D hillside in front of the photographic horizon): no view, no collision.
      if((meta.hiddenObjects??[]).some(n=>matchesSourceName(m,n))){m.visible=false;m.castShadow=false;m.receiveShadow=false;return;}
      m.castShadow=true;m.receiveShadow=true;
      const fenceCollider=m.userData.fenceCollider||m.parent?.userData.fenceCollider;
      if(fenceCollider){m.visible=false;m.castShadow=false;m.receiveShadow=false;}
      if(meta.simpleMaterials)m.material=Array.isArray(m.material)?m.material.map(simpleMaterial):simpleMaterial(m.material);
      const materials=Array.isArray(m.material)?m.material:[m.material];
      for(const material of materials){
        const architecture=isArchitectureMaterial(material);
        if(architecture){
          // GLTFLoader assigns sRGB to color maps and linear space to data maps.
          // Keep those spaces, the baked relief, and the authored surface roughness.
          for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','clearcoatNormalMap','clearcoatRoughnessMap']){
            if(material[key])material[key].anisotropy=textureAnisotropy;
          }
        }else if(!meta.simpleMaterials){material.roughness=Math.max(material.roughness??.7,.35);if(material.map)material.map.anisotropy=4;}
        // Gravel from afar: the pebbles go sub-pixel and the tile reads as flat grey. A second, larger, rotated
        // sampling of the same texture adds patches of darker and lighter stone and hides the repeat.
        if(/grava/.test(material.name.toLowerCase())&&material.map&&!material.userData.gravelMacro){
          material.userData.gravelMacro=true;
          material.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          vec3 gMacro=texture2D(map,mat2(.8,-.6,.6,.8)*vMapUv*.17,3.).rgb,gMean=texture2D(map,vMapUv,14.).rgb;
          diffuseColor.rgb*=clamp(mix(1.,dot(gMacro,vec3(1))/max(dot(gMean,vec3(1)),1e-3),.8),.75,1.25);`);};
          material.customProgramCacheKey=()=>'gravel-macro';
        }
        // Texturas de la web (herramientas/texturas_web.py): cada una dice cada cuánto se repite, como fracción del
        // lado con el que el modelo trae las coordenadas. En los muros, además, una segunda lectura del color, más
        // grande y girada, aclara y oscurece por zonas para que no se vea la repetición cada 4 m.
        {const tile=material.userData.tile;if(tile){
          for(const key in tile)if(material[key])material[key].repeat.setScalar(tile[key]);
          if(/hormigon_impreso/.test(material.name.toLowerCase())&&material.map&&!material.userData.wallMacro){
            material.userData.wallMacro=true;
            // Las capas impresas miden 8 mm: a más de un par de metros caen por debajo de 3 píxeles y, al escalar la
            // imagen a la pantalla, baten (muaré). El relieve se lee un nivel de detalle más abajo, así las capas se
            // funden en liso antes de llegar ahí.
            const bias=(meta.wallLayerBias??1).toFixed(2);
            material.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
            vec3 wMacro=texture2D(map,mat2(.8,-.6,.6,.8)*vMapUv*.23,4.).rgb,wMean=texture2D(map,vMapUv,14.).rgb;
            diffuseColor.rgb*=clamp(mix(1.,dot(wMacro,vec3(1))/max(dot(wMean,vec3(1)),1e-3),.6),.9,1.1);`)
              .replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )',`texture2D( normalMap, vNormalMapUv, ${bias} )`));};
            material.customProgramCacheKey=()=>'wall-macro|'+bias;
          }
        }}
        // Interior white stucco: real-time light has no bounce, so a faint warm self-light stands in for it.
        // Procedural materials exported as a flat fallback grey: their Blender albedo, from the meta (procedural base colour has no glTF value).
        {const F=meta.flatMaterialColors?.[material.name];if(F&&material.color){material.color.setRGB(...F.color);if(F.roughness!=null)material.roughness=F.roughness;}}
        if(/estuco_blanco/.test(material.name.toLowerCase())&&material.emissive)material.emissive.set('#fff4e6').multiplyScalar(meta.interiorBounce??.22);
        if(/cristal|glass|vidrio/.test(material.name.toLowerCase())){// Thin glass by blending, not transmission: the transmission pass only sees opaque geometry and the HDR,
          // so the photographic backdrop (a transparent layer) vanished behind every window.
          material.transmission=0;material.transparent=true;material.opacity=.16;material.depthWrite=false;if(!meta.simpleMaterials&&!architecture){material.metalness=.08;material.roughness=.12;}}
        if(material.transparent)material.depthWrite=false;
        material.side=THREE.DoubleSide;
      }
      const roof=meta.roofs?meta.roofs.some(n=>matchesSourceName(m,n)):/techo|cubierta|forjado_superior/.test(lower)&&!/sotano|sótano|mueble|armario/.test(lower);
      const vegetation=isVegetation(m);
      const liquid=/agua|water|mar_mediterraneo/.test(lower);
      const glass=materials.every(mat=>mat.opacity<.25);
      // Glass is blended, not transmissive, but the shadow map would still treat it as opaque: the sun has to come
      // through the windows into the rooms (Sergio, 05/12: the south-west sun did not reach the north wing).
      if(glass&&!fenceCollider)m.castShadow=false;
      if(roof)roofs.push(m);
      if(SEAT_NAME.test(lower))seatMeshes.push(m);
      if(vegetation&&!CALM&&!fenceCollider)addWind(m,materials);
      if(liquid)water.push(m);
      const isDoor=(meta.doors??[]).some(n=>matchesSourceName(m,n))||!meta.doorsOnlyListed&&/puerta.*hoja|hoja.*puerta|hoja_paso|puerta_principal_madera|puerta_hab_doble|puerta_bano_servicios_corredera|puerta_corredera_almacen_estudio_noelia|puerta_garaje_parking|corredera_corten_patio/.test(lower);
      // The door's material is read from the mesh each time: probe light and reflections swap in copies after this,
      // and fading a stale copy left the wooden doors shut (Sergio, 05/12).
      if(isDoor&&materials.length===1){m.material=m.material.clone();doors.push({mesh:m,get material(){return this.mesh.material;},opacity:m.material.opacity,center:new THREE.Box3().setFromObject(m).getCenter(V()),bounds:new THREE.Box3().setFromObject(m),rooms:roomZones.filter(room=>room.doors.some(n=>matchesSourceName(m,n))),occupied:false});}
      // Mosquiteras are cloth: Sergio walks through them (Sergio, 06/12). A glass pivot door blocks until it swings open.
      const glassSwing=glass&&(meta.swingDoors??[]).some(d=>matchesSourceName(m,d.name));
      if(!vegetation&&!liquid&&(!glass||fenceCollider||glassSwing)&&!/rotulo|texto|luz|lampara|mujer|sophia|mosquitera/.test(lower)){
        // Instances share geometry: build once, retaining original index buffers.
        if(!m.geometry.boundsTree)m.geometry.computeBoundsTree({indirect:true});colliders.push(m);const viewFade=!fenceCollider&&VIEW_FADE.test(lower);if(viewFade)viewFaders.push(m);else if(!isDoor&&!fenceCollider)cameraColliders.push(m);
        const wall=/(?:^|\s)(?:game_)?(?:muro[_:]|muroesquinero_|muretes_|tabique_|tabiuqe_|pared_|fachada_|pano_dintel_|antepecho_|remate_esquina_|sotano_muros_)/.test(lower);
        const ground=(meta.floors??[]).some(n=>matchesSourceName(m,n))||/(?:^|\s)(?:game_)?(?:solera_|suelo_|plataforma_aplanamiento|terreno_|paisaje_mdt_ign|relleno_bajo_|calzada_|sotano_losa_|sotano_forjado_|escalera_sotano|escalera_publica|acera|calle_(?:acera|asfalto|continuacion|tramo)|arena_patio|losa_patio|fondo_piscina|vaso_piscina|escalones_piscina|playa_piscina|piscina)/.test(lower);   // escalones_piscina (05/12) and playa_piscina_norte (10/12): Sergio fell through them
        if(ground)m.userData.walkableTerrain=/(?:^|\s)(?:game_)?(?:terreno_|paisaje_mdt_ign|relleno_bajo_|calzada_|calle_)/.test(lower);
        if(ground||roof)groundColliders.push(m);
      }
      if(/muro|tabique|pared/.test(lower)&&!roof){
        const g=m.geometry,position=g.attributes.position;const idx=g.index;const cut=.85;
        const va=V(),vb=V(),vc=V();
        for(let i=0;i<(idx?idx.count:position.count);i+=3){
          va.fromBufferAttribute(position,idx?idx.getX(i):i).applyMatrix4(m.matrixWorld);vb.fromBufferAttribute(position,idx?idx.getX(i+1):i+1).applyMatrix4(m.matrixWorld);vc.fromBufferAttribute(position,idx?idx.getX(i+2):i+2).applyMatrix4(m.matrixWorld);
          const pts=[];for(const [a,b] of [[va,vb],[vb,vc],[vc,va]])if((a.y<cut)!==(b.y<cut)){const t=(cut-a.y)/(b.y-a.y);pts.push([a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t]);}
          if(pts.length===2)mapSegments.push([...pts[0],...pts[1]]);
        }
      }
    });
  }
  return {cutPlanHoles,perforateScreens,prepareHouse};
}
