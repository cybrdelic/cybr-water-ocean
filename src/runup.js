import {bedY,coastX} from './shore.js';

// Hydrostatic reconstruction with local Lax-Friedrichs flux (Audusse et al. 2004).
// Conserved state is (h, h*u_worldX, h*u_worldZ), not strip velocity.
// Mapped rectangular cell (q,z), x=q+coastX(z), Jacobian=1:
// face-integrated normals divided by parametric face length are (1,-dc/dz) and (0,1).
export const RUNUP={q0:-25,dx:.25,nx:320,z0:-145,dz:1,nz:204,film:.002,dry:.001,manning:.021};
const G=9.81;
export class Runup {
 constructor(c=RUNUP,terrain=(x,z)=>bedY(x,z,[x,0,z]),coast=coastX){
   this.c=c;this.coast=coast;const n=c.nx*c.nz;
   for(const k of ['b','h','p','r','dh','dp','dr','qmax'])this[k]=new Float64Array(n);
   this.texture=new Float32Array(n*4);
   this.incoming=new Float64Array(c.nz);
   this.slope=new Float64Array(c.nz);
   this.f=new Float64Array(5);
   this.spectralRows=null;this.cascade=null;
   for(let j=0;j<c.nz;j++){
    const z=c.z0+j*c.dz;
    this.slope[j]=(coast(z+.5*c.dz)-coast(z-.5*c.dz))/c.dz;
    for(let i=0;i<c.nx;i++){
      const b=terrain(coast(z)+c.q0+(i+.5)*c.dx,z),k=j*c.nx+i;
      this.b[k]=b;this.h[k]=Math.max(0,-b);
    }
   }
   this.startMass=this.mass();this.boundary=0;this.stepCount=0;this.minH=Infinity;this.peakCFL=0;this.roundoff=0;
 }
 mass(){return this.h.reduce((a,b)=>a+b,0)*this.c.dx*this.c.dz;}
 flux(h0,p0,r0,b0,h1,p1,r1,b1,nx,nz,norm){
   const bs=Math.max(b0,b1),l=Math.max(0,h0+b0-bs),r=Math.max(0,h1+b1-bs);
   const il=h0>this.c.dry?1/h0:0,ir=h1>this.c.dry?1/h1:0;
   const ux=p0*il,uz=r0*il,vx=p1*ir,vz=r1*ir,un=ux*nx+uz*nz,vn=vx*nx+vz*nz;
   const s=Math.max(Math.abs(un)+Math.sqrt(G*l)*norm,Math.abs(vn)+Math.sqrt(G*r)*norm);
   const d=.5*G*(l*l+r*r), cl=.5*G*(h0*h0-l*l),cr=.5*G*(h1*h1-r*r);
   const mf=.5*(l*un+r*vn-s*(r-l));
   const mx=.5*(l*un*ux+r*vn*vx-s*(r*vx-l*ux)+d*nx);
   const mz=.5*(l*un*uz+r*vn*vz-s*(r*vz-l*uz)+d*nz);
   // d is half of g times sum of squared depths; average momentum flux adds d*n/2.
   this.f[0]=mf;this.f[1]=mx+cl*nx;this.f[2]=mz+cl*nz;this.f[3]=mx+cr*nx;this.f[4]=mz+cr*nz;
 }
 edge(a,b,d,nx,nz,norm){
   this.flux(this.h[a],this.p[a],this.r[a],this.b[a],this.h[b],this.p[b],this.r[b],this.b[b],nx,nz,norm);
   const f=this.f;
   this.dh[a]-=d*f[0];this.dp[a]-=d*f[1];this.dr[a]-=d*f[2];
   this.dh[b]+=d*f[0];this.dp[b]+=d*f[3];this.dr[b]+=d*f[4];
 }
 wall(k,d,nx,nz,norm){
   const h=this.h[k],p=this.p[k],r=this.r[k],b=this.b[k],normal2=norm*norm;
   const k2=2*(p*nx+r*nz)/normal2;
   this.flux(h,p,r,b,h,p-k2*nx,r-k2*nz,b,nx,nz,norm);
   // Face orientation is outward from internal cell. Exact zero wall mass flux.
   this.dp[k]-=d*this.f[1];this.dr[k]-=d*this.f[2];
 }
 setupBoundary(src){
   if(src===this.cascade)return;
   this.cascade=src;
   const {nz,z0,dz,q0,nx}=this.c;
   this.spectralRows=[];
   for(let j=0;j<nz;j++){
     const z=z0+j*dz,x=this.coast(z)+q0,s=this.slope[j],norm=Math.hypot(1,s),H=-this.b[j*nx],keep=[];
     for(let i=0;i<src.h0r.length;i++){
       const k=Math.hypot(src.kx[i],src.kz[i]);
       if(k===0||k*H>=1.||!(src.h0r[i]||src.h0i[i]))continue;
       const mu=(src.kx[i]-s*src.kz[i])/(k*norm);
       if(mu<=0.)continue;
       const t=Math.max(0.,Math.min(1.,(k*H-.7)/.3)),w=(1.-t*t*(3.-2.*t))*(1.+mu);
       keep.push([w*src.h0r[i],w*src.h0i[i],src.kx[i]*x+src.kz[i]*z,src.omega[i]]);
     }
     this.spectralRows.push(keep);
   }
 }
 incomingAt(j,t){
   let h=0.;
   for(const m of this.spectralRows[j]){
     const a=m[2]-m[3]*t;
     h+=m[0]*Math.cos(a)-m[1]*Math.sin(a);
   }
   return h;
 }
 step(dt,ocean=null,override=null){
   const {nx,nz,dx,dz,z0,dry,manning,closed=false}=this.c;
   if(!(dt>=0&&dt<=.2))throw Error('unexpected run-up step');
   if(ocean)this.setupBoundary(ocean.cascades[0]);
   for(let j=0;j<nz;j++){
     this.incoming[j]=override?override(z0+j*dz):ocean?this.incomingAt(j,ocean.time):0;
     if(!Number.isFinite(this.incoming[j]))throw Error('invalid boundary');
   }
   let left=dt;
   while(left>1e-10){
     let speedQ=.01,speedZ=.01;
     for(let j=0;j<nz;j++){
       const s=this.slope[j],norm=Math.hypot(1,s),begin=j*nx;
       for(let i=begin,e=begin+nx;i<e;i++){
         const h=this.h[i],a=Math.sqrt(G*h),ih=h>dry?1/h:0;
         speedQ=Math.max(speedQ,Math.abs(this.p[i]-s*this.r[i])*ih+a*norm);
         speedZ=Math.max(speedZ,Math.abs(this.r[i])*ih+a);
       }
       if(!closed){
         const ref=Math.max(.02,-this.b[begin]),h=this.h[begin],ih=h>dry?1/h:0;
         const up=(this.p[begin]-s*this.r[begin])*ih/norm;
         const plus=4*Math.sqrt(G*Math.max(.02,ref+this.incoming[j]))-2*Math.sqrt(G*ref);
         const minus=up-2*Math.sqrt(G*h);
         const boundarySpeed=(Math.abs(.5*(plus+minus))+Math.max(0,.25*(plus-minus)))*norm;
         speedQ=Math.max(speedQ,boundarySpeed);
       }
     }
     const rate=speedQ/dx+speedZ/dz,sub=Math.min(left,.40/rate),dq=sub/dx,dzdt=sub/dz;
     this.peakCFL=Math.max(this.peakCFL,sub*rate);left-=sub;this.stepCount++;
     this.dh.fill(0);this.dp.fill(0);this.dr.fill(0);
     for(let j=0;j<nz;j++){
       const s=this.slope[j],normalZ=-s,norm=Math.hypot(1,s),k=j*nx,e=k+nx-1;
       if(closed) this.wall(k,dq,-1,s,norm);
       else {
         const h=this.h[k],b=this.b[k],ih=h>dry?1/h:0;
         const up=(this.p[k]-s*this.r[k])*ih/norm,ut=(s*this.p[k]+this.r[k])*ih/norm;
         if(-b<=.02)throw Error('offshore boundary is not submerged');
         const c0=Math.sqrt(G*(-b)),cin=Math.sqrt(G*Math.max(.02,-b+this.incoming[j]));
         const plus=4*cin-2*c0,minus=up-2*Math.sqrt(G*h);
         const cb=Math.max(0,.25*(plus-minus)),hb=cb*cb/G,ub=.5*(plus+minus);
         this.flux(hb,hb*(ub+s*ut)/norm,hb*(ut-s*ub)/norm,b,h,this.p[k],this.r[k],b,1,normalZ,norm);
         this.dh[k]+=dq*this.f[0];this.dp[k]+=dq*this.f[3];this.dr[k]+=dq*this.f[4];
         this.boundary+=sub*this.f[0]*dz;
       }
       for(let i=k;i<e;i++)this.edge(i,i+1,dq,1,normalZ,norm);
       this.wall(e,dq,1,normalZ,norm);
     }
     for(let k=0;k<nx;k++){this.wall(k,dzdt,0,-1,1);this.wall((nz-1)*nx+k,dzdt,0,1,1);}
     for(let k=0,m=(nz-1)*nx;k<m;k++)this.edge(k,k+nx,dzdt,0,1,1);
     for(let k=0;k<this.h.length;k++){
       const h=this.h[k]+this.dh[k];
       this.minH=Math.min(this.minH,h);
       if(h < -1.e-10 || !Number.isFinite(h))throw Error('run-up lost positivity: '+h);
       this.roundoff+=Math.max(0,-h)*dx*dz;this.h[k]=Math.max(0,h);
       const p=this.p[k]+this.dp[k],r=this.r[k]+this.dr[k];
       const d=h>dry?1/(1+sub*G*manning*manning*Math.hypot(p,r)/Math.pow(h,7/3)):0;
       this.p[k]=p*d;this.r[k]=r*d;this.qmax[k]=Math.max(this.qmax[k],h);
     }
   }
 }
 pack(){
   for(let k=0;k<this.h.length;k++){
     const at=4*k,h=this.h[k];
     this.texture[at]=h+this.b[k];this.texture[at+1]=h;
     this.texture[at+2]=h>this.c.dry?this.p[k]/h:0;this.texture[at+3]=h>this.c.dry?this.r[k]/h:0;
   }
   return this.texture;
 }
 receipt(){
   const {nx,nz,q0,dx,dz,film}=this.c;
   let onLand=0,total=0,reach=0,depth=0,rms=0,velocity=0,lateralSpeed=0;
   for(let k=0;k<this.h.length;k++){
     const h=this.h[k],wet=h>film,q=q0+(k%nx+.5)*dx;
     total+=wet;onLand+=wet&&q>=0;
     if(wet&&q>=0){
       reach=Math.max(q,reach);depth=Math.max(depth,h);
       velocity=Math.max(velocity,Math.hypot(this.p[k],this.r[k])/h);
       lateralSpeed=Math.max(lateralSpeed,Math.abs(this.r[k])/h);
     }
     rms+=(h-Math.max(0,-this.b[k]))**2;
   }
   return {nx,nz,dx,dz,substeps:this.stepCount,peakCFL:this.peakCFL,minH:this.minH,mass:this.mass(),
     integratedInflow:this.boundary,roundoff:this.roundoff,massClosure:this.mass()-this.startMass-this.boundary-this.roundoff,
     onLandWetAreaM2:onLand*dx*dz,currentWetAreaM2:total*dx*dz,currentReachM:reach,wettedLandMaxDepthM:depth,
     wettedLandMaxSpeed:velocity,wettedLandMaxAlongshoreSpeed:lateralSpeed,surfaceRMSChangeM:Math.sqrt(rms/this.h.length)};
 }
}
