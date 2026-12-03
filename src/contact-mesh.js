import {coastX} from './shore.js';
// Conforming bisection in original radial UV positions; edge eligibility
// depends only on its endpoints. Adjacent parents split common edges identically.
// World XY optical uniforms, solver values, and dry terrain are untouched.
export function refineBank(mesh,eye,{maxX=.16,maxZ=.38}={}){
 const v=Array.from(mesh.vertices),inds=[],edges=new Map(),eligibility=[];
 const edgeKey=(a,b)=>a<b?b*b+a:a*a+b;
 const allow=i=>{
   if(eligibility[i]!==undefined)return eligibility[i];
   const z=v[3*i+2]+eye[2],x=v[3*i]+eye[0],q=x-coastX(z);
   return (eligibility[i]=q>=0&&q<=45&&z>=-95&&z<=40);
 };
 const long=(i,j)=>Math.abs(v[3*i]-v[3*j])>maxX||Math.abs(v[3*i+2]-v[3*j+2])>maxZ;
 function half(i,j){
   if(!allow(i)||!allow(j)||!long(i,j))return -1;
   const key=edgeKey(i,j);
   if(edges.has(key))return edges.get(key);
   const n=v.length/3;
   v.push(.5*(v[i*3]+v[j*3]),0,.5*(v[i*3+2]+v[j*3+2]));
   edges.set(key,n);return n;
 }
 let outside=0,baseChanged=0;
 function tri(a,b,c,depth=0){
   if(depth>24)throw Error('non-convergent local refinement');
   const ab=half(a,b),bc=half(b,c),ca=half(c,a),n=+(ab>=0)+ +(bc>=0)+ +(ca>=0);
   if(!depth){baseChanged+=n>0;outside+=n===0;}
   if(n===0){inds.push(a,b,c);return;}
   if(n===3){
     tri(a,ab,ca,depth+1);tri(ab,b,bc,depth+1);tri(ca,bc,c,depth+1);tri(ab,bc,ca,depth+1);
     return;
   }
   if(n===1){
     const [x,y,z,m]=ab>=0?[a,b,c,ab]:bc>=0?[b,c,a,bc]:[c,a,b,ca];
     tri(x,m,z,depth+1);tri(m,y,z,depth+1);
     return;
   }
   const [x,y,z,m,k]=ab>=0&&bc>=0?[a,b,c,ab,bc]:bc>=0&&ca>=0?[b,c,a,bc,ca]:[c,a,b,ca,ab];
   tri(y,k,m,depth+1);tri(x,m,z,depth+1);tri(m,k,z,depth+1);
 }
 for(let k=0;k<mesh.indices.length;k+=3)tri(mesh.indices[k],mesh.indices[k+1],mesh.indices[k+2]);
 const vertices=new Float32Array(v),indices=new Uint32Array(inds);
 for(let k=0;k<mesh.vertices.length;k++)if(vertices[k]!==mesh.vertices[k])throw Error('original vertex mismatch');
 // True closure in index space: new interior vertices may not lie on a
 // one-sided edge. The original polar chart's seam has duplicate indices.
 const freq=new Map();
 if(v.length/3>=2**26)throw Error('numeric edge key range exceeded');
 for(let k=0;k<indices.length;k+=3)for(let i=0;i<3;i++){
   const a=indices[k+i],b=indices[k+(i+1)%3],key=edgeKey(a,b);
   freq.set(key,(freq.get(key)||0)+1);
 }
 let openNew=0,polarBoundary=0;
 for(const [key,n] of freq){
   if(n>2)throw Error('new nonmanifold edge');
   if(n===1){
     const b=Math.floor(Math.sqrt(key)),a=key-b*b;
     if(a>=mesh.vertices.length/3||b>=mesh.vertices.length/3) {
       if(Math.abs(vertices[3*a+2])<1e-6&&Math.abs(vertices[3*b+2])<1e-6)polarBoundary++;
       else openNew++;
     }
   }
 }
 if(openNew)throw Error('hanging or open refinement edge: '+openNew);
 return {vertices,indices,data:{baselineTriangles:outside+baseChanged,refinedBaselineTriangles:baseChanged,
   retainedOriginalTriangles:outside,finalTriangles:indices.length/3,addedVertices:vertices.length/3-mesh.vertices.length/3,polarBoundary,openNew}};
}
