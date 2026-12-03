// Passive moisture history for optical A/B. Does not add/remove water from
// the unchanged hydrodynamic control. Time scales are engineering assumptions,
// not the Netherlands lab's drying kinetics or a pore-scale Richards solve.
export const MOISTURE={wetSeconds:.8,drySeconds:36,contactDepth:.002};
export class SoilMoisture{
 constructor(runup,c=MOISTURE){this.c=c;this.runup=runup;this.sat=new Float64Array(runup.h.length);this.texture=new Float32Array(runup.h.length*4);}
 step(dt){
  const {wetSeconds,drySeconds,contactDepth}=this.c;
  const up=Math.exp(-dt/wetSeconds),down=Math.exp(-dt/drySeconds);
  for(let i=0;i<this.sat.length;i++)if(this.runup.b[i]>=0){
    const wet=this.runup.h[i]>contactDepth,old=this.sat[i];
    this.sat[i]=wet?1-(1-old)*up:old*down;
  }
 }
 pack(){
  for(let i=0;i<this.sat.length;i++){const o=4*i;this.texture[o]=this.sat[i];this.texture[o+1]=this.runup.h[i];}
  return this.texture;
 }
 receipt(){
    let exposed=0,wet=0,min=1,max=0,total=0;
    for(let i=0;i<this.sat.length;i++){
      const c=this.sat[i];if(!Number.isFinite(c)||c<0||c>1)throw Error('moisture reservoir bounds violated');
      const ground=this.runup.b[i]>=0;if(!ground)continue;
      if(this.runup.h[i]>this.c.contactDepth)wet++;
      else if(c>.01){exposed++;total+=c;min=Math.min(min,c);max=Math.max(max,c);}
    }
    const a=this.runup.c.dx*this.runup.c.dz;
    return {wetAreaM2:wet*a,dampExposedAreaM2:exposed*a,meanExposedSaturation:exposed?total/exposed:0,minExposedSaturation:exposed?min:0,maxExposedSaturation:max};
 }
}
