// Motor del estudio 3D de sergiofores.es: punto de entrada. Aquí no hay lógica del paseo: lee los metadatos, pide a
// la vez el modelo y todos los módulos, compone el motor y lo pone a andar.
//   · motor/estado.js   el estado compartido E: escena, cámara, luces base, listas y lo que cambia
//   · motor/colisiones  qué hay cerca, suelo, resbalar contra muros, confinamiento, sillas que se empujan
//   · motor/puertas     hojas correderas y batientes
//   · motor/dibujo      brisa, mallas fundidas y piezas pequeñas (rendimiento del dibujo)
//   · motor/casa        preparación de la casa recién leída: materiales y papel de cada pieza
//   · motor/reflejos    espejos y capturas de ambiente
//   · motor/luz         soles, sombras, luz horneada, sondas y exposición
//   · motor/asientos    sentarse y levantarse
//   · motor/camara      la vista en primera persona
//   · motor/jugador     aparecer, andar, saltar y caer
//   · motor/interfaz    teclado, ratón, táctil, menú y HUD
//   · motor/depuracion  window.__almadrava
//   · motor/carga       la carga, de la portada al paseo
// Cada módulo exporta crear(E) y devuelve sus funciones, que se suman a E; por eso el orden de MOTOR importa: un
// módulo solo saca de E lo que han puesto los anteriores. Todo lo nuestro se pide con la versión de los metadatos
// (?v=), que vercel.json guarda un año: al publicar, sube la versión y nada viejo se sirve. Los módulos no se
// importan entre sí (pedirían otra copia sin versión). El código de terceros (vendor/) no lleva versión.
import 'three';
import 'three/addons/loaders/GLTFLoader.js';
import 'three/addons/utils/BufferGeometryUtils.js';
import 'three-mesh-bvh';
import './vendor/meshoptimizer/meshopt_decoder.module.js';   // lo de terceros baja ya, mientras llegan los metadatos

// Web de Sergio Forés: los modelos y texturas cuelgan de este módulo, no de la página que lo carga.
const ASSETS=new URL('./assets/',import.meta.url).href;
const MOTOR=['estado','colisiones','puertas','dibujo','casa','reflejos','luz','asientos','camara','jugador','interfaz','depuracion','carga'];

async function arrancar(){
  window.__estudioArranca=true;if(window.__estudioFallo)return;
  try{
    const meta=await fetch(ASSETS+'house-meta.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Metadatos no disponibles');return r.json();});
    // Versión de los datos en la dirección de todo lo que cambia: modelo, luz, módulos.
    const VER=meta.version?'?v='+meta.version:'';
    const pide=nombre=>import(new URL('./'+nombre,import.meta.url).href+VER);
    // Todo a la vez: el modelo (casi todo el peso) empieza a bajar ya; los módulos del estudio se aplican luego en su orden.
    const casaPedida=fetch(ASSETS+'house.glb.gz'+VER);casaPedida.catch(()=>{});
    const modulosPedidos=(meta.modulosEstudio??[]).map(nombre=>pide(nombre).catch(error=>({error})));
    const [loco,{createPostprocess},{createRealEnvironment},...motor]=await Promise.all([
      pide('locomotion.js'),pide('postproceso.js'),pide('real-environment.js'),...MOTOR.map(nombre=>pide('motor/'+nombre+'.js'))]);
    const E=motor[0].crear({meta,ASSETS,VER,loco,createPostprocess,createRealEnvironment});
    for(const modulo of motor.slice(1))Object.assign(E,modulo.crear(E));

    let lastHUD=0;
    function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-E.lastFrame)/1000,loco.MAX_FRAME_TIME);E.lastFrame=now;E.elapsed+=dt;E.windTime.value=E.elapsed;
      if(document.hidden)return;
      if(!E.playing){if(!E.ready||E.coverFrames<=0)return;E.coverFrames--;if(!E.coverFrames&&window.__estudioListo)E.entrar();}   // pintados los fotogramas de calentamiento tras la portada, se entra solo
      E.accumulator=loco.stepSimulation(E.accumulator,dt,E.updatePlayer);E.updateSeatBody(dt);E.updateCamera(dt);E.cullSmallPieces(dt);E.photographicEnvironment?.update(E.camera);E.updateSunShadow();E.updateBakedAmbient(dt);E.renderMirror();
      if(E.post)E.post.render();else E.renderer.render(E.scene,E.camera);
      if(E.playing&&now-lastHUD>200){E.updateHUD();lastHUD=now;}E.frame++;
    }
    requestAnimationFrame(animate);
    await E.load({casaPedida,modulosPedidos});
  }catch(error){console.error(error);window.__sinEstudio('No se ha podido cargar el estudio');}
}
arrancar();
