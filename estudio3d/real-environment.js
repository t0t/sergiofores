import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// Real sky radiance for illumination; camera photographs remain sRGB imagery.
export async function createRealEnvironment({THREE,scene,renderer,meta,loadBytes}) {
  const config=meta.photographicEnvironment;
  if(!config)return null;
  const [hdrBytes,photoBytes]=await Promise.all([
    loadBytes('environmentHDR',config.hdrAsset),
    loadBytes('landscapePhoto',config.photoAsset)
  ]);
  const data=new HDRLoader().parse(hdrBytes);
  const sky=new THREE.DataTexture(data.data,data.width,data.height,THREE.RGBAFormat,data.type);
  for(const key of ['colorSpace','minFilter','magFilter','generateMipmaps','flipY'])sky[key]=data[key];
  sky.mapping=THREE.EquirectangularReflectionMapping;sky.needsUpdate=true;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const lighting=pmrem.fromEquirectangular(sky);pmrem.dispose();
  scene.background=sky;scene.environment=lighting.texture;
  // The HDR turns about the vertical so its sun falls where the game's sun is (skyRotationDeg, like the
  // Mapping node of the Blender world). Three.js rotates the image: its lookup turns the other way.
  const skyTurn=THREE.MathUtils.degToRad(config.skyRotationDeg??0);
  scene.backgroundRotation.set(0,-skyTurn,0);scene.environmentRotation.set(0,-skyTurn,0);
  scene.environmentIntensity=.65;scene.backgroundIntensity=.8;
  const photoMime=/\.webp(?:$|[?#])/i.test(config.photoAsset)?'image/webp':'image/png';
  const url=URL.createObjectURL(new Blob([photoBytes],{type:photoMime}));
  let photo;
  try{photo=await new THREE.TextureLoader().loadAsync(url);}finally{URL.revokeObjectURL(url);}
  photo.colorSpace=THREE.SRGBColorSpace;photo.wrapS=THREE.RepeatWrapping;
  photo.minFilter=THREE.LinearMipmapLinearFilter;photo.magFilter=THREE.LinearFilter;
  // The photograph sits in front of distant MDT geometry. Its transparent sky
  // must reveal the HDR at that same depth, not the old solid 3D ridge behind it.
  // Keep depth testing so nearby house/parcel geometry still occludes both layers.
  const radius=85;
  const skyShader=THREE.ShaderLib.equirect;
  const skyUniforms=THREE.UniformsUtils.clone(skyShader.uniforms);
  skyUniforms.tEquirect.value=sky;
  skyUniforms.backgroundIntensity={value:scene.backgroundIntensity};
  skyUniforms.photoCoverage={value:new THREE.Vector2(...(config.photoCoverageUv??[212/2048,1364/2048]))};
  skyUniforms.coverageFeather={value:12/2048};
  skyUniforms.skyRotation={value:new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(skyTurn))};
  const skyFragment=`uniform float backgroundIntensity;\nuniform vec2 photoCoverage;\nuniform float coverageFeather;\nuniform mat3 skyRotation;\n${skyShader.fragmentShader.replace('equirectUv( direction )','equirectUv( skyRotation * direction )')}`
    .replace('#include <tonemapping_fragment>',`
      float photoU = atan(direction.x, -direction.z) / (2.0 * PI) + 0.5;
      float coverage = smoothstep(photoCoverage.x, photoCoverage.x + coverageFeather, photoU)
        * (1.0 - smoothstep(photoCoverage.y - coverageFeather, photoCoverage.y, photoU));
      if (coverage <= 0.0) discard;
      gl_FragColor.rgb *= backgroundIntensity;
      gl_FragColor.a = coverage;
      #include <tonemapping_fragment>`);
  const skyMaterial=new THREE.ShaderMaterial({uniforms:skyUniforms,vertexShader:skyShader.vertexShader,fragmentShader:skyFragment,side:THREE.BackSide,transparent:true,depthTest:true,depthWrite:false,toneMapped:true,fog:false});
  const skyBackdrop=new THREE.Mesh(new THREE.SphereGeometry(radius,96,48),skyMaterial);
  skyBackdrop.name='Cielo_HDR_detras_del_panorama';skyBackdrop.frustumCulled=false;
  skyBackdrop.renderOrder=-1001;scene.add(skyBackdrop);
  const geometry=new THREE.SphereGeometry(radius,96,48);
  // Photo: middle column = geographic north; increasing u = east. Three.js
  // sphere UVs run the other way, so mirror U and rotate the sphere 90 degrees.
  const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
  geometry.rotateY(Math.PI/2);
  const material=new THREE.MeshBasicMaterial({map:photo,transparent:true,side:THREE.BackSide,depthWrite:false,alphaTest:.008,fog:false,toneMapped:false});
  const panorama=new THREE.Mesh(geometry,material);panorama.name='Panorama_fotografico_Almadrava';
  panorama.frustumCulled=false;panorama.renderOrder=-1000;scene.add(panorama);
  // Horas del sol (L): el cielo gira para que su sol caiga en el acimut del sol del juego. Con un sol que no es el
  // pintado en el HDR (48° de altura), ese se recorta (clip, como sol_hdr_recortado del .blend): si no, daría una
  // segunda luz y un brillo en el cielo a otra altura.
  let clipped=null;
  function skyFor(clip){
    if(!(clip>0))return {bg:sky,env:lighting.texture};
    if(clipped?.clip===clip)return clipped;
    const src=data.data,out=src.slice(),half=src instanceof Uint16Array,DU=THREE.DataUtils;
    for(let i=0;i<out.length;i++){if((i&3)===3)continue;const v=half?DU.fromHalfFloat(src[i]):src[i];if(v>clip)out[i]=half?DU.toHalfFloat(clip):clip;}
    const t=new THREE.DataTexture(out,data.width,data.height,THREE.RGBAFormat,data.type);
    for(const key of ['colorSpace','minFilter','magFilter','generateMipmaps','flipY'])t[key]=data[key];
    t.mapping=THREE.EquirectangularReflectionMapping;t.needsUpdate=true;
    const g=new THREE.PMREMGenerator(renderer),env=g.fromEquirectangular(t).texture;g.dispose();
    if(clipped){clipped.bg.dispose();clipped.env.dispose();}
    return clipped={clip,bg:t,env};
  }
  function setLight(rotationDeg,clip){
    const turn=THREE.MathUtils.degToRad(rotationDeg??config.skyRotationDeg??0),s=skyFor(clip);
    scene.backgroundRotation.set(0,-turn,0);scene.environmentRotation.set(0,-turn,0);
    skyUniforms.skyRotation.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(turn));
    scene.background=s.bg;scene.environment=s.env;skyUniforms.tEquirect.value=s.bg;
  }
  return {setLight,update(camera){panorama.position.copy(camera.position);skyBackdrop.position.copy(camera.position);},stats:{source:'HDR sky + Almadrava photographs with extended lower landscape',hdr:[data.width,data.height],photos:config.sources,orientation:'EXIF compass, approximate',completePhotoSphere:false,photographicSkyOccludesDistantTerrain:true}};
}
