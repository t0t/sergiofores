// Postproceso del juego, sin dependencias: la escena se pinta una vez en un búfer HDR con suavizado (MSAA)
// y profundidad; de ahí salen el sombreado de rincones (AO desde la profundidad, a media resolución),
// el brillo suave de lo muy iluminado (bloom en cadena de mips) y, al final, AgX, la corrección de color y sRGB.
// En esa misma pasada final va el objetivo (web de Sergio Forés, 13/12/2026): caída de luz hacia las esquinas, grano
// de película y estela al girar la cámara. Con «reducir movimiento» en el sistema, ni estela ni grano que se mueva.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv;\nvoid main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';

export const POST_DEFAULTS = {
  ao: .75,          // fuerza del sombreado de rincones
  aoRadius: .45,    // metros
  aoBright: [.55, 1.6], // luminancia en la que el AO se retira (lo que da el sol no se oscurece)
  aoFade: [18, 40], // metros: el AO se apaga a lo lejos
  bloom: .35,       // fuerza del brillo (repartida entre los 5 mips)
  bloomThreshold: 1.4, // luminancia (ya con exposición) desde la que brilla
  bloomKnee: .5,
  contrast: 1.06,   // alrededor del gris medio
  saturation: 1.04,
  warmth: .012,     // + cálido, − frío
  vignette: .16,    // caída de luz en las esquinas (0: nada; .16 = las esquinas reciben un 16 % menos)
  grain: .014,      // grano de película, en fracción del blanco
  motionBlur: .5,   // estela al girar: fracción del fotograma con el obturador abierto (0: sin estela)
  motionBlurMax: .008, // tope de la estela, en fracción de la pantalla (13 px en una de 1.638)
};

export function createPostprocess(renderer, scene, camera) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
  const config = { ...POST_DEFAULTS, enabled: true };
  const size = new THREE.Vector2();

  // Triángulo que cubre la pantalla.
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; quadScene.add(quad);
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };

  const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples || 4) });
  sceneRT.depthTexture = new THREE.DepthTexture(1, 1); sceneRT.depthTexture.type = THREE.UnsignedIntType;
  const aoRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const aoBlurRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const MIPS = 5;
  const down = Array.from({ length: MIPS }, () => new THREE.WebGLRenderTarget(1, 1, half));
  const up = Array.from({ length: MIPS - 1 }, () => new THREE.WebGLRenderTarget(1, 1, half));

  // Núcleo del AO: 16 direcciones en el hemisferio, más densas cerca del punto.
  const kernel = [];
  for (let i = 0; i < 16; i++) {
    const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()).normalize();
    const s = i / 16; v.multiplyScalar(THREE.MathUtils.lerp(.1, 1, s * s) * (.5 + .5 * Math.random()));
    kernel.push(v);
  }
  const noiseData = new Uint8Array(16 * 4);
  for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2; noiseData.set([128 + 127 * Math.cos(a), 128 + 127 * Math.sin(a), 128, 255], i * 4); }
  const noise = new THREE.DataTexture(noiseData, 4, 4); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.needsUpdate = true;

  const DEPTH = `
uniform sampler2D tDepth; uniform mat4 projInv;
vec3 viewAt(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 v=projInv*vec4(vec3(uv,d)*2.-1.,1.);return v.xyz/v.w;}`;
  const aoMat = pass(`${DEPTH}
uniform sampler2D tNoise; uniform mat4 proj; uniform vec3 kernel[16]; uniform vec2 texel, noiseScale; uniform float radius; uniform vec2 fade;
varying vec2 vUv;
void main(){
  float d=texture2D(tDepth,vUv).x; if(d>=.99999){gl_FragColor=vec4(1.);return;}
  vec3 P=viewAt(vUv);
  vec3 R=viewAt(vUv+vec2(texel.x,0.)),L=viewAt(vUv-vec2(texel.x,0.)),U=viewAt(vUv+vec2(0.,texel.y)),D=viewAt(vUv-vec2(0.,texel.y));
  vec3 dx=abs(R.z-P.z)<abs(P.z-L.z)?R-P:P-L, dy=abs(U.z-P.z)<abs(P.z-D.z)?U-P:P-D;
  vec3 N=normalize(cross(dx,dy));
  vec3 rv=vec3(texture2D(tNoise,vUv*noiseScale).xy*2.-1.,0.);
  vec3 T=normalize(rv-N*dot(rv,N)),B=cross(N,T); mat3 TBN=mat3(T,B,N);
  float occ=0.;
  for(int i=0;i<16;i++){
    vec3 s=P+TBN*kernel[i]*radius;
    vec4 c=proj*vec4(s,1.); vec2 uv=c.xy/c.w*.5+.5;
    float sz=viewAt(uv).z;
    float range=smoothstep(0.,1.,radius/abs(P.z-sz));
    occ+=(sz>=s.z+.02*radius?1.:0.)*range;
  }
  float ao=1.-occ/16.;
  ao=mix(ao,1.,smoothstep(fade.x,fade.y,-P.z));
  gl_FragColor=vec4(ao,ao,ao,1.);
}`, { tDepth: { value: null }, tNoise: { value: noise }, projInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, kernel: { value: kernel }, texel: { value: new THREE.Vector2() }, noiseScale: { value: new THREE.Vector2() }, radius: { value: config.aoRadius }, fade: { value: new THREE.Vector2() } });

  // Desenfoque 4×4 (el tamaño del ruido) que respeta los cambios de profundidad.
  const aoBlurMat = pass(`${DEPTH}
uniform sampler2D tAO; uniform vec2 texel;
varying vec2 vUv;
void main(){
  float z=viewAt(vUv).z,sum=0.,w=0.;
  for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){
    vec2 uv=vUv+(vec2(x,y)+.5)*texel;
    float k=1./(1.e-3+abs(viewAt(uv).z-z)*8.);
    k=min(k,1.); sum+=texture2D(tAO,uv).r*k; w+=k;
  }
  float ao=sum/max(w,1e-4); gl_FragColor=vec4(ao,ao,ao,1.);
}`, { tDepth: { value: null }, tAO: { value: null }, projInv: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() } });

  // Bloom: umbral suave + bajada con filtro de 13 tomas + subida en tienda.
  const brightMat = pass(`
uniform sampler2D tColor; uniform vec2 texel; uniform float threshold, knee, exposure;
varying vec2 vUv;
vec3 s(vec2 o){return texture2D(tColor,vUv+o*texel).rgb;}
void main(){
  vec3 c=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25*exposure;
  float l=max(c.r,max(c.g,c.b));
  float soft=clamp(l-threshold+knee,0.,2.*knee); soft=soft*soft/(4.*knee+1e-5);
  float k=max(soft,l-threshold)/max(l,1e-5);
  c*=k; c/=1.+max(c.r,max(c.g,c.b))*.25;   // evita luciérnagas de un píxel
  gl_FragColor=vec4(c,1.);
}`, { tColor: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1 }, knee: { value: .5 }, exposure: { value: 1 } });
  const downMat = pass(`
uniform sampler2D tSrc; uniform vec2 texel;
varying vec2 vUv;
vec3 s(float x,float y){return texture2D(tSrc,vUv+vec2(x,y)*texel).rgb;}
void main(){
  vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.);
  vec3 j=s(-1.,1.),k=s(1.,1.),l=s(-1.,-1.),m=s(1.,-1.);
  vec3 o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
  gl_FragColor=vec4(o,1.);
}`, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
  const upMat = pass(`
uniform sampler2D tSrc, tLow; uniform vec2 texel;
varying vec2 vUv;
vec3 s(float x,float y){return texture2D(tLow,vUv+vec2(x,y)*texel).rgb;}
void main(){
  vec3 t=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.);
  gl_FragColor=vec4(texture2D(tSrc,vUv).rgb+t/16.,1.);
}`, { tSrc: { value: null }, tLow: { value: null }, texel: { value: new THREE.Vector2() } });

  // Salida: AO + bloom en HDR, AgX con la exposición del juego, color y sRGB.
  const outMat = pass(`
uniform sampler2D tColor, tAO, tBloom, tDepth; uniform float exposure, aoStrength, bloomStrength, contrast, saturation, warmth, vignette, grain, seed; uniform vec2 aoBright, blur;
varying vec2 vUv;
void main(){
  vec3 c=texture2D(tColor,vUv).rgb;
  if(dot(blur,blur)>1e-8)c=(c+texture2D(tColor,vUv+blur*.25).rgb+texture2D(tColor,vUv+blur*.5).rgb+texture2D(tColor,vUv-blur*.25).rgb+texture2D(tColor,vUv-blur*.5).rgb)*.2;
  float lum=dot(c,vec3(.2126,.7152,.0722))*exposure;
  float ao=mix(texture2D(tAO,vUv).r,1.,smoothstep(aoBright.x,aoBright.y,lum));
  c*=mix(1.,ao,aoStrength);
  c+=texture2D(tBloom,vUv).rgb*bloomStrength/max(exposure,1e-3);
  c*=1.-vignette*smoothstep(.3,.85,length(vUv-.5)*1.2);   // la luz que pierde el objetivo hacia las esquinas
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  vec3 g=max(gl_FragColor.rgb,0.);
  float l=dot(g,vec3(.2126,.7152,.0722));
  g=mix(vec3(l),g,saturation);
  g=.18*pow(g/.18,vec3(contrast));
  g*=vec3(1.+warmth,1.,1.-warmth);
  gl_FragColor.rgb=clamp(g,0.,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy+seed*vec2(37.,17.),vec2(12.9898,78.233)))*43758.5453)-.5)*grain;
  gl_FragDepth=texture2D(tDepth,vUv).x;
}`, { tColor: { value: null }, tAO: { value: null }, tBloom: { value: null }, aoStrength: { value: 0 }, bloomStrength: { value: 0 }, contrast: { value: 1 }, saturation: { value: 1 }, warmth: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, seed: { value: 0 }, blur: { value: new THREE.Vector2() }, aoBright: { value: new THREE.Vector2() }, exposure: { value: 1 }, toneMappingExposure: { value: 1 }, tDepth: { value: null } }, { toneMapped: true, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });

  function setSize() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x), h = Math.max(1, size.y);
    sceneRT.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    aoRT.setSize(hw, hh); aoBlurRT.setSize(hw, hh);
    for (let i = 0; i < MIPS; i++) { down[i].setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))); if (i < MIPS - 1) up[i].setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))); }
  }
  setSize();

  const texelOf = (rt, v) => v.set(1 / rt.width, 1 / rt.height);

  // Lo transparente (vidrio, fondo fotográfico, puertas que se desvanecen) no entra en el búfer HDR: mezclado
  // en lineal, un 16 % de vidrio al sol blanqueaba todo lo que hay detrás. Se pinta después, sobre la imagen
  // ya terminada y con su profundidad, mezclado en pantalla como antes. El agua con refracción se queda en HDR.
  const OVER = 1, overlay = new Set();
  const matsOf = m => Array.isArray(m.material) ? m.material : [m.material];
  let frame = 0;
  // Estela al girar: cuánto se ha desplazado en pantalla el centro de la imagen desde el fotograma anterior.
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const haciaAntes = new THREE.Vector3(), hacia = new THREE.Vector3(), centroAntes = new THREE.Vector3(); let hayAntes = false;
  function estela(destino) {
    camera.updateMatrixWorld(); camera.getWorldDirection(hacia); destino.set(0, 0);
    if (hayAntes && config.motionBlur > 0 && !quieto && hacia.dot(haciaAntes) > .94) {   // un salto de más de 20° es un cambio de sitio, no un giro
      centroAntes.copy(camera.position).addScaledVector(haciaAntes, 100).project(camera);
      destino.set(centroAntes.x, centroAntes.y).multiplyScalar(.5 * config.motionBlur).clampLength(0, config.motionBlurMax);
      if (destino.lengthSq() < 4e-7) destino.set(0, 0);
    }
    haciaAntes.copy(hacia); hayAntes = true;
  }
  function collectOverlay() {
    const now = new Set();
    scene.traverse(m => {
      if (m.isLight) m.layers.enable(OVER);   // sin luces en la segunda pasada, el vidrio saldría sin sol ni sombras
      else if (m.isMesh && m.material && matsOf(m).some(t => t.transparent && !(t.transmission > 0))) now.add(m);
    });
    for (const m of overlay) if (!now.has(m)) m.layers.disable(OVER);
    overlay.clear(); for (const m of now) { m.layers.enable(OVER); overlay.add(m); }
  }
  // Apagar un material sin hacerlo invisible: sigue proyectando su sombra (visible=false la quitaría).
  const muted = [];
  const mute = test => { for (const m of overlay) for (const t of matsOf(m)) if (t.colorWrite && test(t)) { muted.push(t, t.depthWrite); t.colorWrite = false; t.depthWrite = false; } };
  const unmute = () => { for (let i = 0; i < muted.length; i += 2) { muted[i].colorWrite = true; muted[i].depthWrite = muted[i + 1]; } muted.length = 0; };
  function render() {
    if (!config.enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    const prevTarget = renderer.getRenderTarget(), info = renderer.info, autoReset = info.autoReset;
    info.reset(); info.autoReset = false;   // getState() cuenta el fotograma entero, no la última pasada
    if (frame++ % 60 === 0) collectOverlay();
    mute(t => t.transparent && !(t.transmission > 0));
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    unmute();
    const exposure = renderer.toneMappingExposure;
    const depth = sceneRT.depthTexture, color = sceneRT.texture;

    let aoTex = null;
    if (config.ao > 0) {
      const u = aoMat.uniforms;
      u.tDepth.value = depth; u.projInv.value.copy(camera.projectionMatrixInverse); u.proj.value.copy(camera.projectionMatrix);
      u.texel.value.set(1 / sceneRT.width, 1 / sceneRT.height); u.noiseScale.value.set(aoRT.width / 4, aoRT.height / 4);
      u.radius.value = config.aoRadius; u.fade.value.set(config.aoFade[0], config.aoFade[1]);
      draw(aoMat, aoRT);
      const b = aoBlurMat.uniforms; b.tDepth.value = depth; b.tAO.value = aoRT.texture; b.projInv.value.copy(camera.projectionMatrixInverse); texelOf(aoRT, b.texel.value);
      draw(aoBlurMat, aoBlurRT); aoTex = aoBlurRT.texture;
    }

    let bloomTex = null;
    if (config.bloom > 0) {
      const br = brightMat.uniforms; br.tColor.value = color; br.texel.value.set(.5 / sceneRT.width, .5 / sceneRT.height);
      br.threshold.value = config.bloomThreshold; br.knee.value = config.bloomKnee; br.exposure.value = exposure;
      draw(brightMat, down[0]);
      for (let i = 1; i < MIPS; i++) { downMat.uniforms.tSrc.value = down[i - 1].texture; texelOf(down[i - 1], downMat.uniforms.texel.value); draw(downMat, down[i]); }
      let low = down[MIPS - 1];
      for (let i = MIPS - 2; i >= 0; i--) { upMat.uniforms.tSrc.value = down[i].texture; upMat.uniforms.tLow.value = low.texture; texelOf(low, upMat.uniforms.texel.value); draw(upMat, up[i]); low = up[i]; }
      bloomTex = up[0].texture;
    }

    const o = outMat.uniforms;
    o.tColor.value = color; o.tAO.value = aoTex ?? down[0].texture; o.aoStrength.value = aoTex ? config.ao : 0;
    o.tBloom.value = bloomTex ?? color; o.bloomStrength.value = bloomTex ? config.bloom / MIPS : 0;
    o.aoBright.value.set(config.aoBright[0], config.aoBright[1]);
    o.contrast.value = config.contrast; o.saturation.value = config.saturation; o.warmth.value = config.warmth;
    o.vignette.value = config.vignette; o.grain.value = config.grain; o.seed.value = quieto ? 0 : frame % 64; estela(o.blur.value);
    o.tDepth.value = depth; o.exposure.value = exposure; o.toneMappingExposure.value = exposure;
    draw(outMat, prevTarget);

    if (overlay.size) {
      mute(t => !t.transparent || t.transmission > 0);
      const bg = scene.background, clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, mask = camera.layers.mask;
      scene.background = null; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; camera.layers.set(OVER);
      renderer.render(scene, camera);
      scene.background = bg; renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows; camera.layers.mask = mask;
      unmute();
    }
    info.autoReset = autoReset;
  }

  return { config, render, setSize, overlay };
}
