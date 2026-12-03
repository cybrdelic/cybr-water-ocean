const EARTH=6371000;
export const SHORE_EYE=[-13.2,7.6,26.5], SHORE_TARGET=[-7.2,0,-78];
const S={x0:1.2,a:6,b:2.2,k0:.026,k1:.061,p0:.35,p1:.8,depth:22,underRun:92,rise:3.5,dryRun:14.63636};
const float=n=>Number.isInteger(n)?n.toFixed(1):String(n);
export function coastX(z){return S.x0+S.a*Math.sin(S.k0*z+S.p0)+S.b*Math.sin(S.k1*z+S.p1);}
function dryRise(d,z){
 const t=Math.max(0,Math.min(1,(d-5.)/29.));
 return -S.rise*Math.expm1(-d/S.dryRun)+t*t*(3-2*t)*(1.12+.94*Math.sin(d*.156+z*.030)+.47*Math.sin(d*.054-z*.081));
}
export function bedY(x,z,eye=SHORE_EYE){
 const d=x-coastX(z), datum=-((x-eye[0])**2+(z-eye[2])**2)/(2*EARTH);
 return (d<0 ? S.depth*Math.expm1(d/S.underRun) : dryRise(d,z))+datum;
}
export function depthAt(x,z){return -bedY(x,z,[x,0,z]);}
export function renderMesh(eye=SHORE_EYE,groundDetail=true){
 const zs=[-12700,-6000,-2900,-1300,-850,-500,-350,-235,-160];
 for(let z=-159;z<=116;z+=1)zs.push(z);
 zs.push(128,146,177,225,325,490,790,1200,2400,4800,8600,12700);
 const ds=[-13100,-8500,-5000,-2800,-1500,-850,-480,-290,-210,-160,-121,-98,-78,-62,-49,-40];
 for(let d=-38;d<=-12;d+=2)ds.push(d);
 for(let d=-11.25;d<=12;d+=.75)ds.push(d);
 ds.push(13,15,17,20,25,32,43,56,80,120,200,340,600,1200,2500,6000,12700);
 // Resolve wave films over the nonlinear dry berm. Keep every original d
 // sample and all submerged/outside triangles exactly as before.
 if(groundDetail){
   for(let d=5.5;d<56;d+=.5)if(!ds.includes(d))ds.push(d);
   ds.sort((a,b)=>a-b);
 }
 const n=ds.length,m=zs.length;
 const vs=new Float32Array(n*m*3), ns=new Float32Array(n*m*3), cs=new Float32Array(n*m*3);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const z=zs[j],x=coastX(z)+ds[i],y=bedY(x,z,eye),k=(j*n+i)*3;
   const u=-(bedY(x+.05,z,eye)-bedY(x-.05,z,eye))/.1;
   const v=-(bedY(x,z+.05,eye)-bedY(x,z-.05,eye))/.1;
   const h=Math.hypot(u,1,v);
   vs.set([x,y,z],k);ns.set([u/h,1/h,v/h],k);cs.set([.37,.34,.27],k);
 }
 const count=(n-1)*(m-1)*6,vertices=new Float32Array(count*3),normals=new Float32Array(count*3),colors=new Float32Array(count*3);
 let r=0;
 function emit(i){const k=i*3;vertices.set(vs.subarray(k,k+3),r);normals.set(ns.subarray(k,k+3),r);colors.set(cs.subarray(k,k+3),r);r+=3;}
 for(let j=0;j<m-1;j++)for(let i=0;i<n-1;i++){
   const a=j*n+i,b=a+1,c=a+n,e=c+1;emit(a);emit(c);emit(b);emit(b);emit(c);emit(e);
 }
 return {vertices,normals,colors,triangles:count/3,count,shoreSamples:zs.map(z=>[coastX(z),bedY(coastX(z),z,eye),z])};
}
export const shoreSurface = `
uniform float uShore,uShoreMask,uShoreView;
float shoreX(float z){
 return ${float(S.x0)}+${float(S.a)}*sin(${float(S.k0)}*z+${float(S.p0)})+${float(S.b)}*sin(${float(S.k1)}*z+${float(S.p1)});
}
float shoreDepth(vec2 q){
 float d=q.x-shoreX(q.y);
 if(d<0.)return ${float(S.depth)}*(1.-exp(d/${float(S.underRun)}));
 float p=smoothstep(5.,34.,d);
 return ${float(S.rise)}*(exp(-d/${float(S.dryRun)})-1.)
          -p*(1.12+.94*sin(d*.156+q.y*.030)+.47*sin(d*.054-q.y*.081));
}
float shoreCurvature(vec2 q){vec2 d=q-uEye.xz;return dot(d,d)/12742000.;}
float shoreY(vec2 q){return -shoreDepth(q)-shoreCurvature(q);}
float shoreFade(vec2 q){return smoothstep(.06,5.2,shoreDepth(q));}
`;
export const shoreOptics = `
vec3 shoreNormal(vec2 q){
 const float h=.12;
 return normalize(vec3(shoreY(q-vec2(h,0.))-shoreY(q+vec2(h,0.)),2.*h,shoreY(q-vec2(0.,h))-shoreY(q+vec2(0.,h))));
}
uniform float uShoreIOP,uShoreBedProfile,uShorePhase;
const vec3 shoreMeasuredA=vec3(0.41610000,0.29780000,0.94138000);
const vec3 shoreMeasuredB=vec3(4.52190000,5.01640000,4.91730000);
const vec3 shoreMeasuredSand=vec3(0.79701754,0.78785714,0.61490909);
const vec3 shoreMeasuredSediment=vec3(0.09185800,0.07868800,0.04583100);


const vec3 pureMeasuredA=vec3(0.264400000,0.056500000,0.010380000);
const vec3 coralMeasuredA=vec3(0.288113641,0.092513889,0.093702816);
const vec3 coralMeasuredB=vec3(0.348373465,0.367796637,0.384588763);
const vec3 coralHGg=vec3(0.873150114,0.867961904,0.852393601);
vec3 shoreExtinction(bool scatter){
 if(uShoreIOP>3.5)return coralMeasuredA+coralMeasuredB+vec3(.0009,.0014,.0033);
 if(uShoreIOP>2.5)return pureMeasuredA+vec3(.0009,.0014,.0033);
 return uShoreIOP<.5 ? vec3(.19,.052,.035)+(scatter?vec3(.0009,.0014,.0033):vec3(0.)) :
     shoreMeasuredA+(uShoreIOP>1.5?shoreMeasuredB+vec3(.0009,.0014,.0033):vec3(0.));
}
// Nolet et al. measured same specimen dry-to-wet, digitized Figure 5.
vec3 measuredQuartz(float fraction){
 const float k[7]=float[7](0.000000, 0.125000, 0.250000, 0.375000, 0.500000, 0.875000, 1.000000);
 const vec3 v[7]=vec3[7](vec3(0.2803571,0.2500000,0.1964286), vec3(0.2598214,0.2303571,0.1754464), vec3(0.2151786,0.1901786,0.1446429), vec3(0.2044643,0.1803571,0.1366071), vec3(0.1991071,0.1750000,0.1325893), vec3(0.1642857,0.1464286,0.1125000), vec3(0.1129464,0.0973214,0.0714286));
 float s=clamp(fraction,0.,1.);
 for(int i=1;i<7;i++)if(s<=k[i])return mix(v[i-1],v[i],(s-k[i-1])/(k[i]-k[i-1]));
 return v[6];
}
vec3 shoreSand(vec2 q,bool wet){
 float height=-shoreDepth(q);
 float dry=smoothstep(-.2,1.5,height);
 float gr=texture(uMicro,q*.061).r;
 float ridges=.5+.5*sin(2.2*q.x+.58*sin(q.y*.42)+.5*sin(q.y*.93));
 ridges=mix(ridges,texture(uMicro,q*.413).r,dry);
 float stria=texture(uMicro,q*.211).g;
 vec3 c=mix(vec3(.39,.335,.244),vec3(.69,.49,.26),dry);
 // Only change submerged reflectance; dry terrain and its reflection remain identical.
 if(!wet && height>=0. && uSandReference>.5){
   float influence=runupWeight(q);
   // Absolute dry/rewet substitute measured on the SAME quartz sample.
   // Moisture changes only that exposed surface. Existing submerged sand,
   // water optical constants, scattering, waves and lighting are unchanged.
   c=mix(c,measuredQuartz(uSandMoisture>.5?shoreMoistAtlas(q).x:0.),influence);
 }
 if(wet && uShoreBedProfile>.5)
   c=uShoreBedProfile>1.5 ? shoreMeasuredSediment : shoreMeasuredSand;
 if(uShoreView>2.5 && uShoreView<3.6){
   float d=shoreDepth(q);
   float bar=1.-smoothstep(.10,.21,min(abs(d-.5),min(abs(d-2.),min(abs(d-5.),abs(d-10.)))));
   c=mix(c,mix(vec3(.08),vec3(.48),step(.48,fract(q.y/3.2))),bar);
 }
 return c*(.86+.13*gr+.07*ridges+.06*stria);
}
// A signed height-versus-ray root, not just a scene depth value.
float shoreRay(vec3 O,vec3 W,float farT){
 float prev=0.,curr=.09;
 if(O.y < shoreY(O.xz)-.005)return 0.;
 for(int j=0;j<18;j++){
   curr=min(curr,farT);
   vec3 pos=O+W*curr;
   if(pos.y<=shoreY(pos.xz)){
      float a=prev,b=curr;
      for(int k=0;k<12;k++){
        float m=(a+b)*.5;vec3 v=O+W*m;
        if(v.y>shoreY(v.xz))a=m;else b=m;
      }
      return .5*(a+b);
   }
   if(curr>=farT)break;
   prev=curr;curr=curr*1.53+.025;
 }
 return -1.;
}
const vec3 shoreSigmaA=vec3(.19,.052,.035),shoreSigmaS=vec3(.0009,.0014,.0033);
float shoreFresnel(float cosI){
 float c=clamp(cosI,0.,1.),n=1.333,t=sqrt(1.-(1.-c*c)/(n*n));
 float a=(c-n*t)/(c+n*t),b=(n*c-t)/(n*c+t);
 return .5*(a*a+b*b);
}
vec3 shoreLitSand(vec3 point,vec3 sig,bool wet){
 vec3 n=shoreNormal(point.xz);vec3 S=vec3(0.);
 // Six-direction sky quadrature, no extra studio lamps or ambient fill.
 for(int i=0;i<6;i++){
   float a=(float(i)+.5)*2.39996323,mu=(float(i)+.5)/6.;
   vec3 L=vec3(sqrt(1.-mu*mu)*cos(a),mu,sqrt(1.-mu*mu)*sin(a));
   vec3 Lm=wet?-refract(-L,vec3(0.,1.,0.),1./1.333):L;
   float d=wet?max(0.,-point.y-shoreCurvature(point.xz)):0.;
   vec3 T=exp(-sig*d/max(.04,Lm.y));
   float jac=wet?mu/(1.333*1.333*Lm.y):1.;
   float gain=wet?(1.-shoreFresnel(mu))*1.333*1.333:1.;
   S+=environment(L)*T*gain*jac*max(0.,dot(n,Lm))/3.;
 }
 return shoreSand(point.xz,wet)*S;
}
vec3 shoreScattering(vec3 W,float len,vec3 sig){
 vec3 S=vec3(0.);
 // First flight in a locally planar, homogeneous approximation. No palette
 // term; attenuates the incoming and view paths under the same real sky.
 for(int i=0;i<6;i++){
   float a=(float(i)+.5)*2.39996323,mu=(float(i)+.5)/6.;
   vec3 L=vec3(sqrt(1.-mu*mu)*cos(a),mu,sqrt(1.-mu*mu)*sin(a));
   vec3 Lm=-refract(-L,vec3(0.,1.,0.),1./1.333);
   float c=dot(W,Lm), phase=.75*(1.+c*c)/(4.*PI);
   vec3 rate=sig*(1.+max(0.,-W.y)/Lm.y);
   float jac=mu/(1.333*1.333*Lm.y);
   S+=environment(L)*shoreSigmaS*(1.-exp(-rate*len))/rate*phase*(1.-shoreFresnel(mu))*jac*(2.*PI/6.);
 }
 return S;
}

vec3 shoreMeasuredScatter(vec3 W,float len,vec3 sig){
 vec3 result=vec3(0.);
 // Water-side solid-angle quadrature for first flight, with locally plane interface.
 // n² in and 1/n² out cancel; transmission, HG and Rayleigh remain distinct.
 vec3 g=uShoreIOP>3.5?coralHGg:vec3(clamp(uShorePhase,0.,.999));
 vec3 bp=uShoreIOP>3.5?coralMeasuredB:shoreMeasuredB;
 float minMu=sqrt(1.-1./(1.333*1.333));
 for(int i=0;i<24;i++){
   float a=(float(i)+.5)*2.39996323,m=mix(minMu,1.,(float(i)+.5)/24.);
   vec3 Lw=vec3(sqrt(1.-m*m)*cos(a),m,sqrt(1.-m*m)*sin(a));
   vec3 L=refract(Lw,vec3(0.,-1.,0.),1.333);
   float cosine=clamp(dot(W,Lw),-1.,1.);
   float molecular=.75*(1.+cosine*cosine)/(4.*PI);
   vec3 den=max(vec3(1e-6),1.+g*g-2.*g*cosine);
   vec3 particle=(1.-g*g)/(4.*PI*den*sqrt(den));
   vec3 rate=sig*(1.+max(0.,-W.y)/m);
   result+=environment(L)*(shoreSigmaS*molecular+bp*particle)
       *(1.-exp(-rate*len))/rate*(1.-shoreFresnel(L.y))*(2.*PI*(1.-minMu)/24.);
 }
 return result;
}
vec3 shoreDebug(float value){
 float d=max(.0,value);
 vec3 c=mix(vec3(.88,.70,.36),vec3(.18,.55,.58),smoothstep(.05,4.5,d));
 c=mix(c,vec3(.085,.21,.36),smoothstep(4.5,22.,d));
 float line=min(abs(d-.5),min(abs(d-2.),min(abs(d-5.),min(abs(d-10.),abs(d-22.)))));
 return mix(c,vec3(.78,.91,.91),1.-smoothstep(.025,.10,line));
}
`;
