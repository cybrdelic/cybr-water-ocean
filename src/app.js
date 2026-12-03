import {refineBank} from './contact-mesh.js';
import {assetBytes} from './assets.js';
import {SoilMoisture} from './soil.js';
import {Runup,RUNUP} from './runup.js';
import {renderMesh,SHORE_EYE,SHORE_TARGET} from './shore.js';
import {Ocean,PRESETS} from './ocean.js';
import {RippleField,Buoy,Spray} from './interaction.js';
import {NativeBackend,ThreeBackend} from './backend.js';
import {oceanGeometry,sphereGeometry} from './geometry.js';
import {clamp,V,perspective,lookAt,matmul,cameraBasis,lerp} from './math.js';
const $=s=>document.querySelector(s),params=new URLSearchParams(window.__QUERY__||location.search),capture=params.has('capture');
const shoreOn=params.has('shore');let shoreMask=7,shoreView=0,bedMethod=1,bedAngular=24,bedSun=1,shoreIOP=0,shoreBedProfile=0,shorePhase=.85,shoreCache=null,shoreKey='',runup=null,runupOn=0,soil=null,sandReference=0,sandMoisture=0;
let sceneKey=params.get('scene')||(shoreOn?'blue':'dawn');if(!PRESETS[sceneKey])sceneKey='dawn';
let groundDetail=true;let showBuoy=false,debug=0,paused=shoreOn,cinematic=true,filmTime=0,simTime=57,speed=1,zoom=1,yaw=0,pitch=0,last=0,frameNumber=0,resScale=1;
const canvas=$('#water');
const shoreCamera=params.get('view')==='overhead'
 ? {eye:[25,42,-5],target:[22,0,-20],fov:53}
 : {eye:SHORE_EYE,target:SHORE_TARGET,fov:54};
const baseGeometry=oceanGeometry(params.get('quality')==='high'?280:200,params.get('quality')==='high'?512:320,12500);
const contact=params.get('contact');
const contactDetail=shoreOn&&contact==='refined'?{maxX:.32,maxZ:.75}
  :shoreOn&&contact==='light'?{maxX:.48,maxZ:1.0}:null;
// The shoreline camera is fixed; cache this mesh once, never per simulation frame.
const geometry=contactDetail?refineBank(baseGeometry,shoreCamera.eye,contactDetail):baseGeometry;
let backend;
async function chooseBackend(){
 if(params.get('backend')!=='three')return new NativeBackend(canvas,geometry);
 const three=await import('../vendor/three.module.js');
 return new ThreeBackend(three,canvas,geometry);
}
const skyData={};
async function loadAssets(){for(const name of (capture&&params.has('singleSky')?[PRESETS[sceneKey].sky]:['dawn','blue','storm'])){const raw=await assetBytes('assets/'+name+'.rgba16f',true);if(raw.byteLength!==2048*1024*8)throw Error('Invalid '+name+' sky byte count');skyData[name]=new Uint16Array(raw.buffer,raw.byteOffset,raw.byteLength/2);}const raw=await assetBytes('assets/micro.png'),bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}));backend.texture('uMicro',bitmap.width,bitmap.height,bitmap,{image:true});}
const ocean=new Ocean(sceneKey,128),ripples=new RippleField(),buoy=new Buoy(6,-14),spray=new Spray();
const width=()=>capture?Number(params.get('width')||1280):Math.floor(innerWidth*Math.min(devicePixelRatio,1.5)*resScale),height=()=>capture?Number(params.get('height')||720):Math.floor(innerHeight*Math.min(devicePixelRatio,1.5)*resScale);
function resize(){backend.resize(width(),height());}
function upload(){if(shoreOn){backend.texture('uRunupState',RUNUP.nx,RUNUP.nz,runup.pack(),{repeat:false});backend.texture('uSoilState',RUNUP.nx,RUNUP.nz,soil.pack(),{repeat:false});}for(let i=0;i<3;i++){const c=ocean.cascades[i];backend.texture('uDisplacement'+i,c.n,c.n,c.displacement);backend.texture('uDerivativeX'+i,c.n,c.n,c.derivativeX);backend.texture('uDerivativeZ'+i,c.n,c.n,c.derivativeZ);}backend.texture('uRipple',ripples.n,ripples.n,ripples.data,{repeat:false});}
function setPreset(key){if(!PRESETS[key])return;sceneKey=key;ocean.reset(key);ripples.reset();simTime=57;filmTime=0;spray.life.fill(0);if(shoreOn){runup=new Runup();soil=new SoilMoisture(runup);}ocean.step(simTime-7,0);for(let i=0;i<(capture&&params.has("restoreState")?0:42);i++){ocean.step(simTime-7+(i+1)/6,1/6);if(shoreOn){runup.step(1/6,ocean);soil.step(1/6);}}backend.texture('uSky',2048,1024,skyData[ocean.preset.sky],{half:true});$('#scene-title').textContent=ocean.preset.name;$('#scene-subtitle').textContent=ocean.preset.subtitle;document.querySelectorAll('[data-scene]').forEach(el=>el.classList.toggle('selected',el.dataset.scene===key));upload();}
function camera(t){if(cameraOverride)return cameraOverride;if(shoreOn)return shoreCamera;const storm=sceneKey==='storm',h=storm?4.8:4.8;let eye,target,fov=55;const local=t%24;
 if(local<8){const s=local/8;eye=[14-s*9,h+Math.sin(s*Math.PI)*.65,30-s*12];target=[-32+s*3,0,-68];fov=54;}
 else if(local<16){const s=(local-8)/8;eye=[-30+s*11,storm?16:9,26-s*5];target=[-70,storm?-.7:-.2,-84];fov=44;}
 else{const s=(local-16)/8;eye=[20-s*12,storm?44:30,26-s*11];target=[-8,0,-16-s*7];fov=51;}
 if(!cinematic){eye=[Math.sin(yaw)*42*zoom,clamp(12+pitch*30,2,90)*zoom,Math.cos(yaw)*42*zoom];target=[0,0,-10];}
 else if(zoom!==1||yaw!==0){const dir=V.sub(eye,target),s=Math.sin(yaw),c=Math.cos(yaw);eye=V.add(target,[(dir[0]*c-dir[2]*s)*zoom,Math.max(1.8,dir[1]*zoom+pitch*8),(dir[0]*s+dir[2]*c)*zoom]);}
 eye[1]=Math.max(eye[1],ocean.sample(eye[0],eye[2])+1.25);return {eye,target,fov};}
let currentCamera=null,cameraOverride=null;
function draw(){const p=ocean.preset,c=currentCamera=camera(filmTime),basis=cameraBasis(c.eye,c.target),projection=perspective(c.fov*Math.PI/180,width()/height(),.10,40000),view=lookAt(c.eye,c.target),color=sceneKey==='dawn'?[2.1,1.10,.46]:sceneKey==='storm'?[.65,.71,.73]:[2.3,2.25,2.12];const values={uSandReference:sandReference,uSandMoisture:sandMoisture,uRunup:runupOn,uShore:shoreOn?1:0,uShoreMask:shoreMask,uShoreView:shoreView,uShoreIOP:shoreIOP,uShoreBedProfile:shoreBedProfile,uShorePhase:shorePhase,uBedMethod:bedMethod,uBedAngular:bedAngular,uBedSun:sceneKey==='blue'?bedSun:0,uEye:c.eye,uViewProjection:matmul(projection,view),uForward:basis.forward,uRight:basis.right,uUp:basis.up,uTanFov:Math.tan(c.fov*Math.PI/360),uAspect:width()/height(),uSun:V.norm(p.sun),uSunColor:color,uExposure:p.exposure,uTime:simTime,uResolution:[width(),height()],uBuoyPosition:[buoy.x,buoy.y,buoy.z],uBuoyRadius:buoy.radius,uBuoyVisible:showBuoy?1:0,uWater:p.water,uDepth:p.depth,uRoughness:p.roughness,uWind:p.wind,uDebug:debug,uRippleCenter:ripples.center,uRippleSize:ripples.size,uPointScale:height()*1.35};
 let objects=showBuoy?sphereGeometry([buoy.x,buoy.y,buoy.z],buoy.radius,[.48,.065,.015]):null;
 if(shoreOn){const key=c.eye.join()+groundDetail;if(shoreKey!==key){shoreCache=renderMesh(c.eye,groundDetail);shoreKey=key;}objects=shoreCache;values.uBuoyVisible=0;}
 backend.render(values,objects,shoreOn?null:spray);}
function advance(dt,transfer=true){const step=Math.min(dt,.1);simTime+=step;filmTime+=step;ocean.step(simTime,step);if(shoreOn){runup.step(step,ocean);soil.step(step);}ripples.step(step);buoy.step(step,ocean.sample(buoy.x,buoy.z));spray.step(step,ocean,camera(filmTime).eye);if(transfer)upload();}
function diagnostics(){return {...ocean.diagnostics(),backend:backend.name,rippleVolume:ripples.mass(),rippleEnergy:ripples.energy(),sprayParticles:spray.count,buoy:{height:buoy.y,velocity:buoy.vy,submergedVolume:buoy.wetVolume},triangles:geometry.indices.length/3,resolution:[width(),height()]};}
function tick(now){const rawElapsed=last?(now-last)/1000:1/60;const elapsed=Math.min(rawElapsed,.07);last=now;if(!paused)advance(elapsed*speed);if(!shoreOn||!paused)draw();frameNumber++;if(frameNumber%18===0){const d=diagnostics();$('#fps').textContent=(1/Math.max(.001,rawElapsed)).toFixed(0);$('#height-stat').textContent=d.estimateHs.toFixed(2)+' m';$('#wind-stat').textContent=ocean.preset.wind+' m/s';$('#diagnostics').textContent=JSON.stringify(d,null,2);$('#backend').textContent=backend.name;}if(!capture)requestAnimationFrame(tick);}
function bindUI(){document.querySelectorAll('[data-scene]').forEach(el=>el.addEventListener('click',()=>{setPreset(el.dataset.scene);if(shoreOn&&paused)draw();}));$('#play').onclick=()=>{paused=!paused;$('#play').textContent=paused?'Play':'Pause';};$('#buoy').onclick=()=>{showBuoy=!showBuoy;$('#buoy').classList.toggle('active',showBuoy);};$('#film').onclick=()=>{cinematic=!cinematic;$('#film').classList.toggle('active',cinematic);};$('#quality').onchange=e=>{resScale=+e.target.value;resize();};$('#diagnostic-toggle').onclick=()=>$('#diagnostic-panel').classList.toggle('open');$('#speed').oninput=e=>{speed=+e.target.value;$('#speed-value').textContent=speed.toFixed(2)+'×';};$('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
 let drag=null;canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.004;pitch=clamp(pitch+(e.clientY-drag[1])*.004,-.8,2);drag=[e.clientX,e.clientY];});canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.0008),.35,4);},{passive:false});canvas.addEventListener('dblclick',e=>{const c=currentCamera,b=cameraBasis(c.eye,c.target),u=e.clientX/innerWidth*2-1,v=1-e.clientY/innerHeight*2,s=Math.tan(c.fov*Math.PI/360),ray=V.norm(V.add(b.forward,V.add(V.scale(b.right,u*innerWidth/innerHeight*s),V.scale(b.up,v*s))));if(ray[1]<-.015){const t=-c.eye[1]/ray[1];if(t<300)ripples.impulse(c.eye[0]+ray[0]*t,c.eye[2]+ray[2]*t,1.1,1.6);}});
 document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if('123'.includes(e.key))setPreset(['dawn','blue','storm'][+e.key-1]);if(e.code==='Space'){e.preventDefault();$('#play').click();}if(e.key.toLowerCase()==='b')$('#buoy').click();if(e.key.toLowerCase()==='d')$('#diagnostic-toggle').click();if(e.key.toLowerCase()==='h')document.body.classList.toggle('hide-ui');if(e.key.toLowerCase()==='n')debug=(debug+1)%3;});
 $('#record').onclick=()=>{const stream=canvas.captureStream(30),mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!mime){alert('This browser does not support WebM capture.');return;}const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:16000000}),chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=()=>{const url=URL.createObjectURL(new Blob(chunks,{type:mime})),a=document.createElement('a');a.href=url;a.download='cybr-water-'+sceneKey+'.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);$('#record').textContent='Record 24 s';};$('#record').textContent='Recording…';cinematic=true;filmTime=0;rec.start();setTimeout(()=>rec.stop(),24000);};
 window.addEventListener('resize',()=>{resize();if(shoreOn&&paused)draw();});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;$('#error').textContent='Graphics context lost. Reload this page to restart the simulation.';$('#error').hidden=false;});}
try{backend=await chooseBackend();resize();await loadAssets();setPreset(sceneKey);bindUI();if(capture)document.body.classList.add('hide-ui');$('#loading').remove();$('#backend').textContent=backend.name;
 window.app={ocean,ripples,buoy,backend,diagnostics,setPreset,setDebug:v=>debug=v,setBuoy:v=>showBuoy=v,setCinematic:v=>cinematic=v,render:draw,frame:(dt=1/30)=>{advance(dt);draw();return diagnostics();},setFilmTime:t=>filmTime=t,setCamera:c=>cameraOverride=c,screenshot:()=>canvas.toDataURL('image/png'),getCamera:()=>currentCamera};if(shoreOn){
    const panel=document.querySelector('#shore-controls');
    panel.hidden=false;document.querySelector('#play').textContent=paused?'Play':'Pause';
    const update=()=>{shoreView=Number(document.querySelector('#shore-view').value);
       runupOn=document.querySelector('#shore-runup').checked?1:0;
       sandReference=Number(document.querySelector('#shore-sand-moisture').value)>0?1:0;
       sandMoisture=Number(document.querySelector('#shore-sand-moisture').value)>1?1:0;
       shoreIOP=Number(document.querySelector('#shore-iop').value);
       shoreBedProfile=Number(document.querySelector('#shore-bed-profile').value);
       shorePhase=Number(document.querySelector('#shore-phase').value);
       bedMethod=Number(document.querySelector('#shore-bed-method').value);
       shoreMask=(document.querySelector('#shore-reflect').checked?1:0)+(document.querySelector('#shore-bed').checked?2:0)+Number(document.querySelector('#shore-body').value);
       draw();};
    panel.addEventListener('change',update);
    update();
    document.querySelector('#shore-lock').onclick=()=>{window.app.shoreReference();paused=true;document.querySelector('#play').textContent='Play';};
    app.shoreLayers=(mask,view=0)=>{shoreMask=mask;shoreView=view;draw();};
    app.shoreMaterials={wetBed:{id:'coastal-silica-sand',bsdf:'Lambertian'},swatches:{id:'neutral-lambertian-reference',depthsM:[.5,2,5,10]},water:{id:'legacy-blue-optical-coefficients',ior:1.333,sigmaA:[.19,.052,.035]}};
    app.shoreBed=(method,samples=24,sun=1)=>{bedMethod=method;bedAngular=samples;bedSun=sun;draw();};
    app.shoreReference=()=>{setPreset('blue');for(let k=1;k<=27;k++){ocean.step(57+k/12,1/12);runup.step(1/12,ocean);soil.step(1/12);}simTime=59.25;filmTime=2.25;upload();draw();};
    app.shoreProfile=(iop,bed=0,phase=.85)=>{shoreIOP=iop;shoreBedProfile=bed;shorePhase=phase;draw();};
    app.shoreApply=(o)=>{groundDetail=o.terrainDetail!==false;cameraOverride=o.camera;shoreIOP=o.iop;shoreBedProfile=o.bed;shorePhase=o.phase;shoreMask=7;shoreView=o.mode;draw();};
    app.shoreRunup=(on)=>{runupOn=on?1:0;};
    app.shoreSoil=(ref,wet)=>{sandReference=ref?1:0;sandMoisture=wet?1:0;};
    app.shoreSoilReceipt=()=>soil.receipt();
    app.shoreRunupReceipt=()=>runup.receipt();
    app.shoreStep=(dt)=>{advance(dt);};
    app.shoreStepBatch=(dt,n)=>{if(!capture||n<0||n>500||dt<0||dt>.1)throw Error("invalid capture batch");for(let i=0;i<n;i++)advance(dt,false);upload();};
    app.shoreGeometry=()=>shoreCache;
    app.shoreRestore=(array,time)=>{
      if(!capture || !params.has('restoreState') || !Number.isFinite(time))throw Error('not a capture restore');
      const tiles=[['uRunupState',RUNUP.nx,RUNUP.nz],['uSoilState',RUNUP.nx,RUNUP.nz],
        ...[0,1,2].flatMap(i=>['Displacement','DerivativeX','DerivativeZ'].map(n=>['u'+n+i,128,128]))];
      if(array.length!==tiles.reduce((n,[,w,h])=>n+4*w*h,0))throw Error('invalid capture input size');
      let off=0;for(const [name,w,h] of tiles){const end=off+4*w*h;backend.texture(name,w,h,array.subarray(off,end),{repeat:!name.includes('State')});off=end;}
      simTime=time;filmTime=time-57;
    };
 }
 window.__READY__=true;draw();if(!capture)requestAnimationFrame(tick);
}catch(error){console.error(error);$('#error').textContent=error.stack||String(error);$('#error').hidden=false;$('#loading').style.display='none';window.__ERROR__=String(error);}
