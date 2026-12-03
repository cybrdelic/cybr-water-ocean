import assert from 'node:assert/strict';
import {Runup,RUNUP} from '../src/runup.js';
import {SoilMoisture} from '../src/soil.js';
import {Ocean} from '../src/ocean.js';
import {performance} from 'node:perf_hooks';
const maxAbs=x=>x.reduce((a,b)=>Math.max(a,Math.abs(b)),0);
const step=(s,duration,cmd=null)=>{const n=Math.ceil(duration/.075);for(let i=0;i<n;i++)s.step(duration/n,null,cmd);};
const turn=z=>.45*Math.sin(z*.31) +z*.07;
const custom={...RUNUP,nx:54,nz:52,q0:-8,z0:-13,dz:.5,closed:true};
const rest=new Runup(custom,(x,z)=>.22*(x-turn(z))+.13*Math.cos(z*.8),turn);
const saved=rest.h.slice();step(rest,4);
const quiet={depthError:maxAbs(rest.h.map((x,i)=>x-saved[i])),p:maxAbs(rest.p),r:maxAbs(rest.r),...rest.receipt()};
assert(quiet.depthError<1e-13&&quiet.p<1e-12&&quiet.r<1e-12&&!rest.h.some((x,i)=>saved[i]===0&&x>2e-3));
const open=new Runup(RUNUP),old=open.h.slice();step(open,3);
const quietOpen={depthError:maxAbs(open.h.map((x,i)=>x-old[i])),p:maxAbs(open.p),r:maxAbs(open.r),...open.receipt()};
assert(quietOpen.depthError<1e-13&&quietOpen.p<1e-12&&quietOpen.r<1e-12&&quietOpen.onLandWetAreaM2===0);
function wave(dz){
 const c={...custom,nx:10,nz:Math.round(60/dz),q0:0,z0:-30+dz/2,dz,manning:0};
 const w=new Runup(c,()=>-2,()=>0);
 for(let j=0;j<c.nz;j++){
   const z=c.z0+j*dz,h=.010*Math.exp(-.5*(z/1.5)**2);
   for(let i=0;i<c.nx;i++){const k=j*c.nx+i;w.h[k]+=h;w.r[k]=h*Math.sqrt(2*9.81);}
 }
 w.startMass=w.mass();step(w,2.4);
 let amp=0,center=0,mass=0,leftAmp=0,peakZ=0;
 for(let j=0;j<c.nz;j++){
   const a=w.h[j*c.nx]-2,z=c.z0+j*dz;mass+=a;center+=a*z;
   if(a>amp){peakZ=z;amp=a;}
   if(z<0)leftAmp=Math.max(leftAmp,Math.abs(a));
 }
 return {dz,predictedCentroidM:2.4*Math.sqrt(2*9.81),centroidM:center/mass,peakZ,amp,leftAmp,maxAlongshoreMomentum:maxAbs(w.r),massClosure:w.receipt().massClosure};
}
const lateral=[wave(1),wave(.5)];
for(const k of lateral)assert(Math.abs(k.centroidM-k.predictedCentroidM)<.06&&k.amp>.002&&k.leftAmp<.0001&&Math.abs(k.massClosure)<1e-8);
assert(lateral[1].amp>lateral[0].amp);
const o=new Ocean('blue'),sw=new Runup(),soil=new SoilMoisture(sw);
const t0=performance.now();let prev=Uint8Array.from(sw.h,h=>h>.002),advance=0,recede=0,rows=[],peak=0;
function one(t,dt){
 // Boundary reads unchanged cascade coefficients plus Ocean clock; FFT generation not needed in numerical-only scan.
 o.time=t;sw.step(dt,o);soil.step(dt);
 let a=0,r=0;
 for(let k=0;k<prev.length;k++){
   const p=sw.b[k]>=0&&sw.h[k]>.002;
   if(sw.b[k]>=0){a+=p&&!prev[k];r+=!p&&prev[k];}
   prev[k]=p;
 }
 advance+=a;recede+=r;
 if(rows.length===0 || t-rows.at(-1).time>.98){
   const receipt=sw.receipt();peak=Math.max(peak,receipt.onLandWetAreaM2);
   rows.push({time:t,...receipt,footAdvanceCells:a,footRecedeCells:r,moisture:soil.receipt()});
 }
}
for(let i=1;i<=42;i++)one(50+i/6,1/6);
for(let i=1;i<=27;i++)one(57+i/12,1/12);
const long=process.argv.includes('--extended');
for(let i=1;i<=(long?370:30);i++)one(59.25+i/10,.1);
const auth={elapsedSeconds:(performance.now()-t0)/1000,peakBankM2:peak,cumulativeAdvanceCellEvents:advance,cumulativeRecessionCellEvents:recede,maxMassResidualM3:Math.max(...rows.map(x=>Math.abs(x.massClosure))),rows};
assert(advance>100&&(!long||recede>100)&&auth.maxMassResidualM3<1e-7&&sw.minH>=-1e-10);
if(long)console.log(JSON.stringify({quiet,quietOpen,lateral,auth},null,2));
else console.log('Rest and lateral pulse verified; minimum depth',sw.minH,'m; maximum mass residual',auth.maxMassResidualM3,'m^3');
