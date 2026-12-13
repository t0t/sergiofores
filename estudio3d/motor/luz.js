// Luz: el sol del sur con su sombra en dos capas, el sol del norte, la luz horneada con sus sondas, la exposición
// que se abre bajo techo y las horas del sol.
import * as THREE from 'three';

export function crear(E){
  const {V,b2t,$,toast,meta,ASSETS,VER,meshName,renderer,scene,camera,player,sun,sunFar,ambientSky,refreshReflections}=E;
  const ligero=E.ligero;
  // Sombra del sol en dos capas: la 0 (cerca, nítida, sigue a Sergio) y la 1 (todo el solar, fija, pintada una vez).
  // La luz 1 no alumbra (intensidad 0); solo presta su mapa donde la 0 no llega, con un fundido en el borde.
  // Una tercera luz con sombra (la 2: el sol del norte de la web) usa su propio mapa, sin capas.
  {
    const C=THREE.ShaderChunk,orig='directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
    if(!C.lights_fragment_begin.includes(orig))console.warn('Sombras en dos capas: three ha cambiado, queda una sola capa');
    C.lights_fragment_begin=C.lights_fragment_begin.replace(orig,`#if ( NUM_DIR_LIGHT_SHADOWS >= 2 ) && defined( SHADOWMAP_TYPE_PCF )
		#if ( UNROLLED_LOOP_INDEX == 0 )
		directLight.color *= ( directLight.visible && receiveShadow ) ? sunCascadeShadow() : 1.0;
		#elif ( UNROLLED_LOOP_INDEX > 1 )
		${orig}
		#endif
		#else
		${orig}
		#endif`);
    C.shadowmap_pars_fragment+=`
#if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS >= 2 ) && defined( SHADOWMAP_TYPE_PCF )
float sunCascadeShadow(){
	vec3 c=vDirectionalShadowCoord[ 0 ].xyz/vDirectionalShadowCoord[ 0 ].w;
	vec2 e=min(c.xy,1.0-c.xy);
	float w=c.z<1.0?smoothstep(0.0,0.06,min(e.x,e.y)):0.0;
	float s=1.0;
	if(w>0.0)s=getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
	if(w<1.0)s=mix(getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ),s,w);
	return s;
}
#endif`;
  }
  // Baked light (Cycles, pipeline/luz_*.py): sky and bounced light on the fixed architecture, in three.js light
  // units, on a second UV set. The sun stays real-time so Sergio keeps his shadow; on these surfaces the map
  // replaces the open-sky ambient (it already knows where walls and roofs hide the sky).
  const bakedLightChunk=THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );','');
  let bakedMaterials=[];
  function applyBakedLight(root,map,intensity){
    const lit=new Map();let meshes=0;
    root.traverse(m=>{
      if(!m.isMesh||!m.geometry.attributes.uv1)return;
      const convert=material=>{
        if(lit.has(material))return lit.get(material);
        const baked=material.clone(),previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
        baked.lightMap=map;baked.lightMapIntensity=intensity;
        if(baked.emissive&&/estuco_blanco/i.test(material.name))baked.emissive.set(0);// the map now carries the real bounce
        baked.onBeforeCompile=(shader,r)=>{previous?.call(material,shader,r);shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',bakedLightChunk);};
        baked.customProgramCacheKey=()=>'baked-light|'+key;
        lit.set(material,baked);return baked;
      };
      m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
    });
    bakedMaterials=[...lit.values()];
    return meshes;
  }
  // Light probes from the baked floor (pipeline/luz_aplicar.py): per 0.5 m cell and storey, the sky+bounce light
  // relative to the open roof. What has no light map (furniture, Sergio) gets its sky ambient scaled by it, and the
  // exposure opens up indoors the way eyes and cameras do.
  let ambientNow=1,zoneAdapt=.5,zoneMax=3.2;
  function makeProbeLookup(p){
    const levels=p.niveles.map(l=>({z:l.zSuelo,v:l.valores}));
    return (bx,by,bz)=>{// Blender coordinates
      const ix=Math.floor((bx-p.origen[0])/p.paso),iy=Math.floor((by-p.origen[1])/p.paso);
      if(ix<0||iy<0||ix>=p.nx||iy>=p.ny)return 1;
      let level=null;for(const l of levels)if(l.z<=bz+.3&&(!level||l.z>level.z))level=l;
      const f=level?level.v[iy*p.nx+ix]:-1;return f<0?1:f;
    };
  }
  // meta.lightmap.ambiente: the baked light of a room was raised by `factor` (herramientas/luz_ambiente.py; Sergio,
  // 12/12/2026: «sube la luz ambiental dentro del estudio, se ve muy oscuro ahí»). What takes its light from the probes
  // (paintings, furniture, Sergio) is raised here with the same count. The exposure keeps reading the probes as they
  // were baked: if it saw the raised light the eye would close and the room would look the same.
  function ambientBoost(bx,by,bz){// Blender coordinates
    const a=meta?.lightmap?.ambiente;if(!a)return 1;
    const [x0,y0,x1,y1]=a.caja,[rO,rS,rE,rN]=a.rampa,T=.02,RZ=.05;
    const ux=Math.max((x0-T-bx)/rO,(bx-x1-T)/rE,0),uy=Math.max((y0-T-by)/rS,(by-y1-T)/rN,0),uz=Math.max((-T-bz)/RZ,(bz-a.alto-T)/RZ,0);
    const t=Math.min(1,Math.hypot(ux,uy,uz));return 1+(a.factor-1)*(1-t*t*(3-2*t));
  }
  // Scales the sky light (IBL irradiance and reflection) a material receives; works for the Lambert furniture too.
  function probeAmbient(material,value,source=material){
    const previous=source.onBeforeCompile,key=source.customProgramCacheKey?.()??'',u={value};
    material.userData.probeAmbient=u;
    material.onBeforeCompile=(sh,r)=>{previous?.call(source,sh,r);sh.uniforms.probeAmbient=u;
      // Indoors the bounce off floor and walls lights furniture from every side, not only from the sky above: every
      // face gets at least the light of an upward face (meta.lightmap.furnitureFill), or sofa fronts read black.
      const fill=(meta.lightmap?.furnitureFill??1).toFixed(3);
      sh.fragmentShader='uniform float probeAmbient;\n'+sh.fragmentShader.replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( STANDARD )\n\t{vec3 upIrradiance=getIBLIrradiance(normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));iblIrradiance=mix(iblIrradiance,max(iblIrradiance,upIrradiance),'+fill+');}\n#endif\n\tiblIrradiance*=probeAmbient;\n#if defined( RE_IndirectSpecular )\n\tradiance*=probeAmbient;\n#endif');};
    material.customProgramCacheKey=()=>'probe-fill|'+key;material.needsUpdate=true;return u;
  }
  function applyProbeAmbient(root){
    const scaled=new Map(),box=new THREE.Box3(),centre=new THREE.Vector3();let meshes=0;
    // One piece of furniture made of modules (a sectional sofa) shares one light: each module sampling its own probe
    // made half the sofa read darker than the rest (Sergio, 05/12). Group members take the group's brightest probe.
    const groups=(meta.furnitureLightGroups??[]).map(g=>({re:new RegExp(g.match,'i'),max:0})),todo=[];
    root.traverse(m=>{
      if(!m.isMesh||m.geometry.attributes.uv1)return;
      box.setFromObject(m);if(box.isEmpty())return;box.getCenter(centre);
      const f=E.probeAt(centre.x,-centre.z,box.min.y),g=groups.find(g=>g.re.test(meshName(m)));if(g)g.max=Math.max(g.max,f);
      todo.push({m,f,g,boost:ambientBoost(centre.x,-centre.z,centre.y)});
    });
    for(const {m,f:own,g,boost} of todo){
      const probe=g?g.max:own,f=(probe>.97?1:probe)*boost;if(Math.abs(f-1)<.03)continue;
      const bucket=Math.max(.05,Math.round(f*20)/20);
      const convert=material=>{
        if(!(material.isMeshStandardMaterial||material.isMeshLambertMaterial||material.isMeshPhongMaterial)||/cristal|glass|vidrio|agua/i.test(material.name))return material;
        const key=material.uuid+bucket;if(!scaled.has(key)){const c=material.clone();probeAmbient(c,bucket,material);scaled.set(key,c);}
        return scaled.get(key);
      };
      m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);meshes++;
    }
    return meshes;
  }
  // La luz horneada del día y sus sondas, al cargar la casa.
  async function cargarLuzHorneada(house){
    const bytes=await fetch(ASSETS+meta.lightmap.asset+VER).then(r=>{if(!r.ok)throw Error('Luz horneada no disponible');return r.arrayBuffer();});
    const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
    let map;try{map=await new THREE.TextureLoader().loadAsync(url);}finally{URL.revokeObjectURL(url);}
    Object.assign(map,{flipY:false,colorSpace:THREE.SRGBColorSpace,channel:1,anisotropy:Math.min(4,renderer.capabilities.getMaxAnisotropy()),needsUpdate:true});
    E.bakedLight=applyBakedLight(house,map,meta.lightmap.intensity*(meta.lightmap.gain??1));
    if(meta.lightPresets?.[0])presetMaps.set(meta.lightPresets[0].id,map);
    if(meta.lightmap.probes){E.probeAt=makeProbeLookup(meta.lightmap.probes);applyProbeAmbient(house);}
  }
  // Hours of the sun (L), the same as the Sol tab of the .blend: direction, strength and colour of the sun, the sky
  // turned so its sun falls there, and the baked light of that hour (pipeline/luz_horas.sh). The probes stay the day's.
  let lightPresets=[],lightIndex=0,daySun=null;const presetMaps=new Map();
  async function presetLightmap(P){
    if(presetMaps.has(P.id))return presetMaps.get(P.id);
    const bytes=await fetch(ASSETS+P.lightmap).then(r=>{if(!r.ok)throw Error('Luz de '+P.name+' no disponible');return r.arrayBuffer();});
    const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
    let map;try{map=await new THREE.TextureLoader().loadAsync(url);}finally{URL.revokeObjectURL(url);}
    Object.assign(map,{flipY:false,colorSpace:THREE.SRGBColorSpace,channel:1,anisotropy:Math.min(4,renderer.capabilities.getMaxAnisotropy()),needsUpdate:true});
    presetMaps.set(P.id,map);return map;
  }
  async function setLightPreset(i,silent){
    const P=lightPresets[i];if(!P||!daySun)return;
    lightIndex=i;$('lightLabel').textContent=P.name;
    sunDirection.copy(V(...P.sunDirection).normalize());
    sun.intensity=daySun.intensity*P.sun/lightPresets[0].sun;
    if(i===0)sun.color.copy(daySun.color);else sun.color.setRGB(...P.sunColorLinear,THREE.LinearSRGBColorSpace);
    E.photographicEnvironment?.setLight?.(P.skyRotationDeg,P.clipHdrSun);
    if(bakedMaterials.length&&P.lightmapIntensity){
      try{const map=await presetLightmap(P);if(lightIndex!==i)return;
        // The reflection copies of baked materials carry the map too: every material with a light map changes.
        const all=new Set(bakedMaterials);scene.traverse(o=>{if(o.isMesh)for(const t of Array.isArray(o.material)?o.material:[o.material])if(t.lightMap)all.add(t);});
        for(const m of all){m.lightMap=map;m.lightMapIntensity=P.lightmapIntensity*(meta.lightmap.gain??1);}}
      catch(error){console.warn(error);}
    }
    sunFar.position.copy(SHADOW_FAR_CENTRE).addScaledVector(sunDirection,180);sunFar.updateMatrixWorld();sunFar.shadow.needsUpdate=true;
    updateSunShadow();refreshReflections();
    if(!silent)toast('Sol · '+P.name+(P.detail?' · '+P.detail:''));
  }
  function nextLightPreset(){if(lightPresets.length>1)setLightPreset((lightIndex+1)%lightPresets.length);}
  // Con todo cargado: las horas del sol que traen los metadatos. Con una sola (la web) se aplica entera, cielo girado
  // y su sol recortado, y no hay botón de horas.
  async function iniciarSol(){
    lightPresets=meta.lightPresets??[];daySun={intensity:sun.intensity,color:sun.color.clone()};
    if(lightPresets[0]&&meta.lightmap)lightPresets[0].lightmapIntensity=meta.lightmap.intensity;
    if(lightPresets.length<2)$('lightBtn').classList.add('hidden');
    if(lightPresets.length===1)await setLightPreset(0,true);
  }
  function updateBakedAmbient(dt){
    if(!E.probeAt)return;
    const p=E.playing?player:camera.position,f=E.probeAt(p.x,-p.z,p.y);
    ambientNow+=(f-ambientNow)*Math.min(1,dt*2.5);
    // Deep rooms lit only from the shaded side of the patio (the studios) let the eye adapt further (Sergio, 06/12:
    // «los estudios se ven muy oscuros en el juego»). meta.lightmap.zonas: Blender rectangles with their own limits.
    const zone=(meta.lightmap.zonas??[]).find(z=>p.x>=z.rect[0]&&p.x<=z.rect[2]&&-p.z>=z.rect[1]&&-p.z<=z.rect[3]);
    zoneAdapt+=((zone?.adaptation??meta.lightmap.adaptation??.4)-zoneAdapt)*Math.min(1,dt*2.5);
    zoneMax+=((zone?.maxAdaptation??meta.lightmap.maxAdaptation??2.6)-zoneMax)*Math.min(1,dt*2.5);
    renderer.toneMappingExposure=E.baseExposure*THREE.MathUtils.clamp(ambientNow**-zoneAdapt,1,zoneMax);
  }
  // Daylight: a strong sun against a weak sky fill, as outdoors. AgX matches Blender's view transform.
  // One 4096 shadow map follows Sergio (texel-snapped, no shimmer) for crisp contact and soft penumbra.
  const sunDirection=new THREE.Vector3(-15,28,-20).normalize();
  // Near layer 32 m wide at 3072 px: the same ~1 cm per texel as 44 m at 4096, with half the casters and pixels to
  // redraw each frame (11/12); beyond it the far layer takes over as before.
  // Perfil ligero (teléfonos): mapas de 2048 px, 84 MB menos de memoria gráfica entre las tres sombras. La penumbra se
  // da en téxeles: se reduce en la misma proporción para que mida lo mismo en el suelo.
  const SHADOW_HALF=16,SHADOW_MAP=ligero?2048:3072,SHADOW_MAP_FAR=ligero?2048:4096,SHADOW_FAR=75,SHADOW_FAR_CENTRE=new THREE.Vector3(3,0,0);
  function configureDaylight(){
    const L=meta.lighting??{};
    renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=L.exposure??1.05;
    sun.color.set(L.sunColor??'#fff1dc');sun.intensity=L.sun??4.4;
    ambientSky.color.set('#cfe0f2');ambientSky.groundColor.set('#8a8270');ambientSky.intensity=L.hemisphere??.06;
    scene.environmentIntensity=L.environment??.3;
    sun.shadow.mapSize.set(SHADOW_MAP,SHADOW_MAP);sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;shadowLast.x=NaN;
    Object.assign(sun.shadow.camera,{left:-SHADOW_HALF,right:SHADOW_HALF,top:SHADOW_HALF,bottom:-SHADOW_HALF,near:20,far:100});   // ±40 m along the ray around Sergio
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius=(L.shadowSoftness??2.2)*SHADOW_MAP/3072;sun.shadow.blurSamples=12;
    sun.shadow.bias=-.00008;sun.shadow.normalBias=.022;
    // Capa lejana: 150 m de lado centrados en la casa, 3,7 cm por texel; fija mientras no cambie el sol.
    sunFar.shadow.mapSize.set(SHADOW_MAP_FAR,SHADOW_MAP_FAR);sunFar.shadow.map?.dispose();sunFar.shadow.map=null;
    Object.assign(sunFar.shadow.camera,{left:-SHADOW_FAR,right:SHADOW_FAR,top:SHADOW_FAR,bottom:-SHADOW_FAR,near:1,far:400});
    sunFar.shadow.camera.updateProjectionMatrix();
    sunFar.shadow.radius=(L.shadowSoftness??2.2)*SHADOW_MAP_FAR/4096;sunFar.shadow.blurSamples=12;
    sunFar.shadow.bias=-.0002;sunFar.shadow.normalBias=.07*4096/SHADOW_MAP_FAR;
    sunFar.target.position.copy(SHADOW_FAR_CENTRE);sunFar.position.copy(SHADOW_FAR_CENTRE).addScaledVector(sunDirection,180);
    sunFar.target.updateMatrixWorld();sunFar.updateMatrixWorld();sunFar.shadow.needsUpdate=true;
  }
  // Web de Sergio Forés (Sergio, 12/12/2026: «Debe haber sol del norte para iluminar correctamente la cara norte del
  // estudio en el patio»; se suma al del sur, que sigue entrando por la celosía). Segundo sol, fijo (meta.solNorte, de
  // herramientas/sol.json): alumbra y da sombra con un mapa propio que se pinta una vez, porque la casa no se mueve,
  // ajustado a la caja de la casa sobre rasante. Es la luz 2 del sombreador; la 0 y la 1 son las dos capas del sol del
  // sur. Sus rebotes van en la luz horneada (herramientas/hornear_luz.sh hornea con los dos soles).
  function configureNorthSun(){
    const N=meta.solNorte;if(!N||E.sunNorte)return;
    const d=V(...N.sunDirection).normalize(),size=(N.shadowMap??2048)/(ligero?2:1);
    E.sunNorte=new THREE.DirectionalLight('#ffffff',sun.intensity*N.sun/(meta.lightPresets?.[0]?.sun??N.sun));
    E.sunNorte.color.setRGB(...N.sunColorLinear,THREE.LinearSRGBColorSpace);
    E.sunNorte.castShadow=true;E.sunNorte.shadow.autoUpdate=false;E.sunNorte.shadow.mapSize.set(size,size);
    const [lo,hi]=meta.houseBoundsBlender,centre=b2t([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,1.5]);
    E.sunNorte.target.position.copy(centre);E.sunNorte.position.copy(centre).addScaledVector(d,80);
    scene.add(E.sunNorte,E.sunNorte.target);E.sunNorte.target.updateMatrixWorld();E.sunNorte.updateMatrixWorld();
    const cam=E.sunNorte.shadow.camera,box=new THREE.Box3();
    cam.position.copy(E.sunNorte.position);cam.lookAt(centre);cam.updateMatrixWorld();
    for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [-.3,Math.max(hi[2],3.4)+.6])box.expandByPoint(b2t([x,y,z]).applyMatrix4(cam.matrixWorldInverse));
    Object.assign(cam,{left:box.min.x-.5,right:box.max.x+.5,bottom:box.min.y-.5,top:box.max.y+.5,near:Math.max(1,-box.max.z-2),far:-box.min.z+2});
    cam.updateProjectionMatrix();
    E.sunNorte.shadow.radius=sun.shadow.radius*3072/SHADOW_MAP/(ligero?2:1);E.sunNorte.shadow.bias=-.0002;E.sunNorte.shadow.normalBias=.04;E.sunNorte.shadow.needsUpdate=true;
  }
  const shadowTexel=2*SHADOW_HALF/SHADOW_MAP,shadowFocus=new THREE.Vector3(),shadowLast=new THREE.Vector3(NaN,0,0),shadowLastSun=new THREE.Vector3();let shadowIdle=0;
  function updateSunShadow(){
    // Follow Sergio (or the open-house view centre) in steps of one shadow texel.
    shadowFocus.copy(E.playing?player:V(3,0,0));
    shadowFocus.x=Math.round(shadowFocus.x/shadowTexel)*shadowTexel;shadowFocus.z=Math.round(shadowFocus.z/shadowTexel)*shadowTexel;shadowFocus.y=Math.round(shadowFocus.y);
    // La sombra cercana solo se repinta si el foco o el sol han cambiado (Sergio, 13/12/2026: «revisa rendimiento,
    // optimiza el código»): quieto, el mapa de 3072 px no se vuelve a dibujar. Cada 20 fotogramas se refresca por si
    // algo se ha movido sin moverse él (una hoja, una pieza que aparece).
    if(shadowFocus.equals(shadowLast)&&sunDirection.equals(shadowLastSun)&&++shadowIdle<20)return;
    shadowLast.copy(shadowFocus);shadowLastSun.copy(sunDirection);shadowIdle=0;
    sun.target.position.copy(shadowFocus);sun.position.copy(shadowFocus).addScaledVector(sunDirection,60);
    sun.target.updateMatrixWorld();sun.shadow.needsUpdate=true;
  }
  function configureArchitectureLighting(){
    if(!meta.architectureMaterials)return;
    // Softer fill preserves contrast and texture on pale concrete and plaster.
    renderer.toneMappingExposure=.95;
    scene.environmentIntensity=.5;
    ambientSky.color.set('#e5edf6');ambientSky.groundColor.set('#9c9788');ambientSky.intensity=.9;
    sun.color.set('#fff8ec');sun.intensity=2.6;
    sun.shadow.normalBias=.015;sun.shadow.bias=-.00015;
  }
  return {sunDirection,bakedLightChunk,applyBakedLight,probeAmbient,ambientBoost,cargarLuzHorneada,iniciarSol,nextLightPreset,updateBakedAmbient,
    configureDaylight,configureNorthSun,configureArchitectureLighting,updateSunShadow,ambiente:()=>ambientNow};
}
