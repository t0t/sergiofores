// Interfaz: teclado, ratón, trackpad y táctil; el menú de lugares, los botones y lo que el HUD dice del paseo.
import * as THREE from 'three';

export function crear(E){
  const {V,b2t,$,toast,meta,VER,POIS,canvas,player,motion,rest,keys,touchMove,visited,mapSegments,
    spawn,goToStart,toggleSeat,seatPrompt,transicionEntrada,nextLightPreset}=E;
  const {resetLocomotion}=E.loco;
  let drag=null;
  function updateMap(){
    const cv=$('minimap'),ctx=cv.getContext('2d'),w=cv.width,h=cv.height;
    ctx.clearRect(0,0,w,h);const bounds=meta.mapBounds??[-10,-10,16,11];
    const scale=Math.min((w-24)/(bounds[2]-bounds[0]),(h-20)/(bounds[3]-bounds[1]));
    const x=v=>12+(v-bounds[0])*scale,z=v=>10+(v-bounds[1])*scale;
    ctx.strokeStyle='#9ab4a680';ctx.lineWidth=1.5;
    ctx.beginPath();for(const line of mapSegments){ctx.moveTo(x(line[0]),z(line[1]));ctx.lineTo(x(line[2]),z(line[3]));}ctx.stroke();
    for(const p of POIS){const t=p.three??[p.pos[0],p.pos[2],-p.pos[1]];if(Math.abs(t[1]-player.y)>1.5)continue;
      ctx.beginPath();ctx.arc(x(t[0]),z(t[2]),visited.has(p.name)?3:2,0,7);ctx.fillStyle=visited.has(p.name)?'#c2d69a':'#708e80';ctx.fill();}
    ctx.save();ctx.translate(x(player.x),z(player.z));ctx.rotate(-E.yaw);ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(5.5,6);ctx.lineTo(0,3);ctx.lineTo(-5.5,6);ctx.closePath();ctx.fillStyle='#e6f4a8';ctx.shadowColor='#d6ec9e';ctx.shadowBlur=10;ctx.fill();ctx.restore();
  }
  function updateHUD(){
    let closest=null,distance=Infinity;
    for(const p of POIS){const q=p.three?V(...p.three):b2t(p.pos);let d=Math.hypot(q.x-player.x,q.z-player.z)+Math.abs(q.y-player.y)*4;if(d<distance){distance=d;closest=p;}}
    if(closest){$('place').textContent=distance<5?closest.name:'Jardín';if(distance<2.1&&!visited.has(closest.name)){visited.add(closest.name);document.querySelector(`[data-place="${POIS.indexOf(closest)}"]`)?.classList.add('visited');}}
    $('explored').textContent=`${visited.size} / ${POIS.length} lugares`;
    const hb=meta.houseBoundsBlender,inHouse=!hb||(player.x>hb[0][0]-1&&player.x<hb[1][0]+1&&-player.z>hb[0][1]-1&&-player.z<hb[1][1]+1);
    $('level').textContent=!inHouse?'Calle y alrededores':player.y>2.3?'Cubierta':player.y<-1.5?'Sótano':'Planta principal';
    const near=seatPrompt();
    $('touchSit').classList.toggle('hidden',!(near||(E.seat&&rest.state!=='chairUp')));$('touchSit').textContent=E.seat?'Levantarse':'Sentarse';
    $('modeLabel').textContent='Desde los ojos de Sergio';
    updateMap();
  }
  // Web de Sergio Forés: los lugares viven en el menú único (se despliega al pasar el cursor; M o un toque lo fijan).
  function togglePlaces(force){const open=$('menu').classList.toggle('abierto',force);$('menuBtn').setAttribute('aria-expanded',String(open));if(open)$('help').classList.add('hidden');resetKeys();if(!open)canvas.focus();}
  $('menuBtn').onclick=()=>togglePlaces();document.addEventListener('pointerdown',e=>{if($('menu').classList.contains('abierto')&&!$('menu').contains(e.target))togglePlaces(false);});
  function resetKeys(){for(const k in keys)keys[k]=false;touchMove.x=touchMove.y=0;resetLocomotion(motion);E.accumulator=0;}
  // Web de Sergio Forés (Sergio, 12/12/2026: «tras cargarse la pagina debe abrirse automaticamente en lugar de tener que
  // clicar en un boton ENTRAR»): entrar() se llama sola al acabar la carga; el botón queda para Recargar o Web clásica si falla.
  const entrar=()=>{if(!E.ready||E.playing)return;E.playing=true;document.body.classList.add('tour-active');transicionEntrada();$('hud').classList.remove('hidden');goToStart(true);canvas.tabIndex=0;canvas.focus();
    const tactil=matchMedia('(pointer:coarse)').matches;
    // La guía animada de controles (guia-teclas.js), según el dispositivo; si no carga, el aviso de texto.
    const aviso=()=>toast(E.seat?(tactil?'Mueve el círculo para levantarte y caminar · arrastra para mirar':'↑ ↓ para levantarte y caminar · ← → para girar · arrastra para mirar')
      :(tactil?'Mueve el círculo para caminar · arrastra para mirar':'↑ ↓ para caminar · ← → para girar · arrastra para mirar'),7000);
    import(new URL('../guia-teclas.js',import.meta.url).href+VER).then(m=>m.mostrar({sentado:!!E.seat}),aviso);};
  $('start').onclick=entrar;
  $('cameraBtn').hidden=true;   // solo primera persona (Sergio, 11/12/2026: «Sólo quiero la opción en primera persona»)
  $('placesBtn').onclick=()=>{$('help').classList.add('hidden');togglePlaces();};$('closePlaces').onclick=()=>togglePlaces(false);$('placesTop')?.addEventListener('click',()=>{$('help').classList.add('hidden');togglePlaces();});
  $('resetBtn').onclick=()=>goToStart();
  $('helpBtn').onclick=()=>{const hidden=$('help').classList.toggle('hidden');if(!hidden){$('places').classList.add('hidden');$('placesBtn').setAttribute('aria-expanded','false');$('menu').classList.remove('abierto');$('closeHelp').focus();}resetKeys();if(hidden)canvas.focus();};$('closeHelp').onclick=()=>$('help').classList.add('hidden');
  $('lightBtn').onclick=()=>nextLightPreset();
  for(const id of ['resetBtn','lightBtn','closeHelp','closePlaces'])$(id).addEventListener('click',()=>{$('help').classList.add('hidden');canvas.focus();});
  $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Pantalla completa no disponible');}finally{canvas.focus();}};
  if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.code==='Escape'){$('help').classList.add('hidden');$('menu').classList.remove('abierto');$('places').classList.add('hidden');$('placesBtn').setAttribute('aria-expanded','false');resetKeys();if(E.playing)canvas.focus();return;}
    if(!E.playing||e.target.matches('input,select,textarea')||(e.code==='Space'&&e.target.matches('button')))return;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.code==='Space'&&e.repeat)return;
    keys[e.code]=true;if(e.repeat)return;
    // Keep a brief press until the next simulation step even if keyup arrives
    // first on a slow frame. resetKeys also clears this one-shot request.
    if(e.code==='Space')keys.jumpRequested=true;
    if(e.code==='KeyM')togglePlaces();if(e.code==='KeyR')goToStart();
    if(e.code==='KeyE')toggleSeat();if(e.code==='KeyL')nextLightPreset();
  });window.addEventListener('keyup',e=>keys[e.code]=false);window.addEventListener('blur',resetKeys);
  document.addEventListener('visibilitychange',()=>{resetKeys();E.lastFrame=performance.now();});
  canvas.addEventListener('pointerdown',e=>{if(!E.playing||drag)return;canvas.focus();drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;E.yaw-=(e.clientX-drag.x)*.006;E.pitch=THREE.MathUtils.clamp(E.pitch-(e.clientY-drag.y)*.004,-.55,.9);drag.x=e.clientX;drag.y=e.clientY;});
  // Trackpad (dos dedos) y rueda: mirar alrededor, como arrastrando la escena (Sergio, 13/12/2026: «un pc con ratón no
  // navega igual que un ipad o un macbook con trackpad»). El pellizco (ctrl) se deja al navegador.
  canvas.addEventListener('wheel',e=>{if(!E.playing||e.ctrlKey)return;e.preventDefault();const k=e.deltaMode?16:1;E.yaw+=e.deltaX*k*.003;E.pitch=THREE.MathUtils.clamp(E.pitch+e.deltaY*k*.002,-.55,.9);},{passive:false});
  // Con dos dedos en la escena manda el primero; el segundo ni lo sustituye ni lo suelta.
  for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,e=>{if(drag?.id===e.pointerId)drag=null;});
  const stick=$('joystick');let stickId=null;
  stick.addEventListener('pointerdown',e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);});
  stick.addEventListener('pointermove',e=>{if(stickId!==e.pointerId)return;const r=stick.getBoundingClientRect();const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;const len=Math.max(35,Math.hypot(dx,dy));touchMove.x=dx/len;touchMove.y=-dy/len;stick.firstElementChild.style.transform=`translate(${touchMove.x*28}px,${-touchMove.y*28}px)`;});
  function releaseStick(){stickId=null;touchMove.x=touchMove.y=0;stick.firstElementChild.style.transform='';}stick.addEventListener('pointerup',releaseStick);stick.addEventListener('pointercancel',releaseStick);
  // Los botones táctiles responden al tocar y no al «click»: con un dedo en el mando, el toque de otro dedo no
  // genera click, y no se podría saltar andando. El click queda para el teclado y los lectores de pantalla.
  function alTocar(id,fn){
    const b=$(id);let ultimo=-1e4;
    b.addEventListener('pointerdown',e=>{if(e.button>0)return;ultimo=performance.now();fn();});
    for(const t of ['pointerup','pointercancel'])b.addEventListener(t,()=>ultimo=performance.now());
    b.addEventListener('click',()=>{if(performance.now()-ultimo>500)fn();});
  }
  alTocar('touchJump',()=>{keys.jumpRequested=true;});
  alTocar('touchSit',()=>{toggleSeat();canvas.focus();});
  // Los lugares del menú: uno por punto de interés.
  function crearLugares(){
    for(const [i,p]of POIS.entries()){const button=document.createElement('button');button.textContent=p.name;button.dataset.place=i;button.onclick=()=>{spawn(p);togglePlaces(false);button.blur();canvas.focus();};$('placeList').append(button);}
  }
  return {updateHUD,entrar,crearLugares,resetKeys};
}
