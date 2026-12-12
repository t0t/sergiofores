// Vidrio de los ventanales (Sergio, 11/12/2026: «los cristales deben verse realistas»).
// Un vidrio limpio no tiene color propio: se ve por lo que refleja. De frente refleja un 4 % y deja pasar el
// resto; en rasante refleja casi todo (Fresnel). Con el interior en penumbra y el patio al sol, ese 4 % del
// cielo ya se lee sobre lo oscuro, como en una fachada real. Se resuelve por mezcla, sin pase de transmisión:
// color = reflejo + fondo × (1 − alfa), con alfa = velo + Fresnel.
const VELO = 0.035;         // lo poco que un vidrio real apaga lo que hay detrás
const VELO_TINTADO = 0.96;  // vidrio tintado en negro: no deja ver el interior; solo refleja

// `espejo` (opcional): reflejo plano de verdad en lugar del reflejo de ambiente. Son tres uniformes que rellena quien
// pinta el reflejo: { textura, matriz, activo } (ver entrada-galeria.js).
export function vidrioRealista(material, velo = VELO, espejo = null) {
  if (material.userData.vidrioRealista) return material;
  const previo = material.onBeforeCompile, clave = material.customProgramCacheKey?.() ?? '';
  Object.assign(material, { transparent: true, depthWrite: false, premultipliedAlpha: true, opacity: 0.2, roughness: 0.03, metalness: 0, transmission: 0 });
  material.color?.setRGB(0, 0, 0);            // sin difuso: nada de velo lechoso
  if ('specularIntensity' in material) material.specularIntensity = 1;
  if ('ior' in material) material.ior = 1.5;
  material.envMapIntensity = 1;
  material.onBeforeCompile = (shader, renderer) => {
    previo?.call(material, shader, renderer);
    if (espejo) {
      Object.assign(shader.uniforms, { tEspejo: espejo.textura, matrizEspejo: espejo.matriz, espejoActivo: espejo.activo });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 matrizEspejo;\nvarying vec4 vEspejo;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvEspejo = matrizEspejo * vec4( transformed, 1.0 );');
      // El reflejo plano sustituye al de ambiente, con el mismo Fresnel; el brillo directo del sol se queda.
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tEspejo;\nuniform float espejoActivo;\nvarying vec4 vEspejo;')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      {
        float nvE = abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) );
        float fE = 0.04 + 0.96 * pow( 1.0 - nvE, 5.0 );
        reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, fE * texture2DProj( tEspejo, vEspejo ).rgb, espejoActivo );
      }`);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', `
      {
        float nv = abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) );
        float fresnel = 0.04 + 0.96 * pow( 1.0 - nv, 5.0 );
        gl_FragColor.a = clamp( ${velo.toFixed(3)} + ( 1.0 - ${velo.toFixed(3)} ) * fresnel, 0.0, 1.0 );
      }`);
  };
  material.customProgramCacheKey = () => 'vidrio-realista|' + velo + '|' + (espejo ? 'espejo|' : '') + clave;
  material.userData.vidrioRealista = true;
  material.needsUpdate = true;
  return material;
}

// Ala norte (Sergio, 11/12/2026): «los ventanales del ala norte deben ser tintados negros». Esa parte de la casa
// no se usa en la web y va vacía. Son los vidrios del salón al patio (en diagonal) y los de la fachada norte.
const ALA_NORTE = /(?:^|\s)(hoja_fija_patio|hoja_corredera_patio_(este|oeste)|corredera_patio|ventanal_norte_salon|ventana_cocina|ventana_bano_juvenil|ventanal_distribuidor|fijo_ventanal_distribuidor|ventanal_estrecho_esquina_lavanderia|puerta_distribuidor_oeste)/;

export default function ({ THREE, house, meshName, colliders }) {
  const claros = new Set(), tintados = new Map(), caja = new THREE.Box3(), c = new THREE.Vector3();
  let tintadas = 0, pared = 0;
  house.traverse(m => {
    if (!m.isMesh) return;
    const lista = [].concat(m.material);
    // Solo el vidrio plano de ventanales y puertas; botes y tarros conservan su color.
    if (!lista.some(t => /cristal|vidrio_ventan|glass/i.test(t.name) && t.isMeshStandardMaterial)) return;
    caja.setFromObject(m).getCenter(c);
    const x = c.x, y = -c.z;                                       // Blender
    const norte = ALA_NORTE.test(meshName(m)) || (x > -8.1 && x < 8.45 && y > 3.55 - 0.27 * x - 0.4 && y < 10);
    const cambia = t => {
      if (!/cristal|vidrio_ventan|glass/i.test(t.name) || !t.isMeshStandardMaterial) return t;
      if (!norte) { claros.add(t.name); return vidrioRealista(t); }
      if (!tintados.has(t.uuid)) { const n = t.clone(); n.name = t.name + '_tintado_negro'; tintados.set(t.uuid, vidrioRealista(n, VELO_TINTADO)); }
      return tintados.get(t.uuid);
    };
    m.material = Array.isArray(m.material) ? m.material.map(cambia) : cambia(m.material);
    // El motor del tour deja atravesar el vidrio fijo. Aquí todo vidrio es pared: Sergio no entra en el salón,
    // los dormitorios ni el estudio de Noelia. (Las dos hojas de la entrada las pone entrada-galeria.js.)
    if (!colliders.includes(m)) { if (!m.geometry.boundsTree) m.geometry.computeBoundsTree({ indirect: true }); colliders.push(m); pared++; }
    if (norte) tintadas++;
  });
  return { claros: [...claros], tintadas, pared };
}
