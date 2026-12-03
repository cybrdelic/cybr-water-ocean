export const bedLight=`
uniform float uBedMethod,uBedAngular,uBedSun;
const float bedIOR=1.333;
const float authoredSunSolidAngle=.000063717674;
vec3 bedWaveDisp(vec2 q){
 float r=length(q-uEye.xz), f1=1.-smoothstep(500.,1800.,r), f2=1.-smoothstep(70.,300.,r);
 vec3 a=texture(uDisplacement0,q/768.+vec2(.5/128.)).xyz;
 vec3 b=texture(uDisplacement1,q/96.+vec2(.5/128.)).xyz;
 vec3 c=texture(uDisplacement2,q/12.+vec2(.5/128.)).xyz;
 return runupDisp(q,(a+b*f1+c*f2)*shoreFade(q));
}
vec3 bedWaterAt(vec2 point){
 // Invert the original choppy map to obtain material coordinates.
 vec2 q=point;
 for(int i=0;i<2;i++)q=point-bedWaveDisp(q).xz;
 vec3 d=bedWaveDisp(q);
 return vec3(q,d.y-shoreCurvature(q));
}
vec3 bedWaterNormal(vec2 q){
 const vec2 x=vec2(.18,0.), z=vec2(0.,.18);
 vec3 px=bedWaveDisp(q+x),nx=bedWaveDisp(q-x),pz=bedWaveDisp(q+z),nz=bedWaveDisp(q-z);
 vec3 X=vec3(.36,shoreCurvature(q-x)-shoreCurvature(q+x),0.)+(px-nx);
 vec3 Z=vec3(0.,shoreCurvature(q-z)-shoreCurvature(q+z),.36)+(pz-nz);
 vec3 n=normalize(cross(Z,X));return n.y>=0.?n:-n;
}
bool bedToSurface(vec3 O,vec3 W,out float dist,out vec3 normal,out float error){
 dist=0.;error=0.;normal=vec3(0.,1.,0.);
 if(W.y<.19)return false;
 float depth=-(O.y+shoreCurvature(O.xz));
 float wetWave=runupWeight(O.xz);
 if(depth<.0 && (wetWave<.999 || runupState(O.xz).g<.002))return false;
 float center=max(0.,depth)/W.y;
 // Narrow bracket around the static-datum intersection, with explicit checks.
 float radius=(.06+2.4*max(shoreFade(O.xz),wetWave))/W.y;
 float a=max(0.,center-radius), b=min(120.,center+radius);
 vec3 qa=O+W*a,qb=O+W*b;
 float fa=qa.y-bedWaterAt(qa.xz).z, fb=qb.y-bedWaterAt(qb.xz).z;
 if(fa>0.){
   a=0.;qa=O;fa=O.y-bedWaterAt(O.xz).z;
   if(fa>.002)return false;
 }
 if(fb<0.){
   b=min(120.,b+2.*radius);qb=O+W*b;fb=qb.y-bedWaterAt(qb.xz).z;
   if(fb<0.)return false;
 }
 bool finished=false;
 for(int i=0;i<8;i++){
   float t=mix(a,b,clamp(-fa/max(1e-8,fb-fa),.035,.965));
   vec3 P=O+W*t,h=bedWaterAt(P.xz);
   float f=P.y-h.z;
   if(abs(f)<.0025 || i==7){
      dist=t;error=f;
      if(abs(f)>.012 || (runupWeight(P.xz)>.999 ? runupState(P.xz).g<.002 : shoreDepth(P.xz)<-.001))return false;
      normal=bedWaterNormal(h.xy);finished=true;break;
   }
   if(f<0.){a=t;fa=f;}else{b=t;fb=f;}
 }
 if(!finished || dot(normal,W)<=0.)return false;
 // Shallow-angle directions can run into higher bed/land first.
 if(W.y<.29){
   float blocker=shoreRay(O+W*.022,W,dist);
   if(blocker>.025 && blocker<dist-.025)return false;
 }
 return true;
}
vec3 bedSkyRadiance(vec3 P,vec3 W,vec3 sigma){
 float t,e;vec3 N;
 if(!bedToSurface(P,W,t,N,e))return vec3(0.);
 vec3 air=refract(W,-N,bedIOR);
 if(dot(air,air)<.5 || dot(air,N)<=0. || air.y<0.)return vec3(0.);
 // Sampling is already in water solid angle, so there is no additional
 // angular change-of-variable here. Incoming radiance grows by n²; the
 // same underwater-to-air transport in the caller multiplies by 1/n².
 return environment(air)*((1.-shoreFresnel(dot(air,N)))*bedIOR*bedIOR)*exp(-sigma*t);
}
bool bedSolarPath(vec3 P,out vec3 W,out float len,out vec3 N,out float error){
 W=-refract(-uSun,vec3(0.,1.,0.),1./bedIOR);
 for(int i=0;i<3;i++){
   if(!bedToSurface(P,W,len,N,error) || dot(uSun,N)<=0.)return false;
   W=-refract(-uSun,N,1./bedIOR);
 }
 if(!bedToSurface(P,W,len,N,error))return false;
 vec3 da=refract(W,-N,bedIOR);
 // Reject inconsistent iterations instead of manufacturing sunlight. The
 // finite-source irradiance below approximates local flat-interface transfer.
 if(dot(da,da)<.5 || dot(da,uSun)<cos(.012))return false;
 return true;
}
vec3 bedTracedIrradianceOverPi(vec3 P,vec3 sigma){
 vec3 B=shoreNormal(P.xz), ambient=vec3(0.);
 bool dense=uBedAngular>24.5;
 // Ring quadrature integrates the world-up cosine measure du, u=mu².
 // Split at the flat Snell window to resolve the sharp Fresnel shoulder,
 // while retaining all lower-angle directions for tilted wave surfaces.
 const float split=1.-1./(bedIOR*bedIOR);
 const float nodes2[2]=float[2](-.57735026919,.57735026919);
 const float wg2[2]=float[2](1.,1.);
 const float nodes3[3]=float[3](-.77459666924,0.,.77459666924);
 const float wg3[3]=float[3](.55555555556,.88888888889,.55555555556);
 const float nodes4[4]=float[4](-.86113631159,-.33998104358,.33998104358,.86113631159);
 const float wg4[4]=float[4](.34785484514,.65214515486,.65214515486,.34785484514);
 const float nodes6[6]=float[6](-.93246951420,-.66120938647,-.23861918608,.23861918608,.66120938647,.93246951420);
 const float wg6[6]=float[6](.17132449238,.36076157305,.46791393457,.46791393457,.36076157305,.17132449238);
 int inner=dense?3:2, outer=dense?6:4, az=dense?6:4;
 for(int i=0;i<9;i++){
   if(i>=inner+outer)break;
   bool low=i<inner;
   int j=low?i:i-inner;
   float pos=0.,w=0.;
   if(low){
     pos=dense?nodes3[j]:nodes2[j];w=dense?wg3[j]:wg2[j];
   }else{
     pos=dense?nodes6[j]:nodes4[j];w=dense?wg6[j]:wg4[j];
   }
   float width=low?split:1.-split;
   float mu=sqrt((low?0.:split)+width*.5*(pos+1.));
   float radial=sqrt(max(0.,1.-mu*mu));
   for(int k=0;k<6;k++){
     if(k>=az)break;
     float f=float(i)+.5, a=(float(k)+fract(f*.38196601))*(2.*PI)/float(az);
     vec3 W=vec3(radial*cos(a),mu,radial*sin(a));
     float ct=max(0.,dot(B,W));
     if(ct>0.)ambient+=bedSkyRadiance(P+vec3(0.,.0008,0.),W,sigma)*(ct/mu)*(w*width*.5/float(az));
   }
 }
 if(uBedSun>.5){
   vec3 W,N;float len,error;
   if(bedSolarPath(P+vec3(0.,.0008,0.),W,len,N,error)){
     float ma=max(0.,dot(N,uSun)),mw=max(1e-4,dot(N,W));
     float brdfCos=max(0.,dot(B,W))/PI;
     // For a tiny air-side source, dω_water/dω_air = mu_air/(n²*mu_water).
     // It cancels incident n² but not Fresnel. The current authored Blue HDR
     // was checked not to contain this resolved disk.
     vec3 source=uSunColor*(18.*authoredSunSolidAngle*solarVisibility());
     ambient+=source*brdfCos*(1.-shoreFresnel(ma))*(ma/mw)*exp(-sigma*len);
   }
 }
 return ambient;
}
vec3 shoreTracedSand(vec3 point,vec3 sigma){
 return shoreSand(point.xz,true)*bedTracedIrradianceOverPi(point,sigma);
}
`;
