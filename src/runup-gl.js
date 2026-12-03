import {RUNUP} from './runup.js';
export const runupGL=`
uniform float uRunup;
uniform sampler2D uRunupState,uSoilState;
uniform float uSandReference,uSandMoisture;
vec2 shoreGridUV(vec2 p){
 const vec2 size=vec2(${RUNUP.nx}.0,${RUNUP.nz}.0);
 vec2 g=vec2((p.x-shoreX(p.y)+25.)*4.-.5,(p.y+145.)/${RUNUP.dz}.0);
 return (g+.5)/size;
}
vec4 runupState(vec2 p){return textureLod(uRunupState,shoreGridUV(p),0.);}
vec2 shoreMoistAtlas(vec2 p){return textureLod(uSoilState,shoreGridUV(p),0.).rg;}
float runupWeight(vec2 p){
 if(uRunup<.5 || uShore<.5)return 0.;
 return smoothstep(-24.5,-16.5,p.x-shoreX(p.y))*smoothstep(-144.,-100.,p.y)*(1.-smoothstep(42.,56.,p.y));
}
vec3 runupDisp(vec2 p,vec3 original){
 float w=runupWeight(p);
 if(w<=0.)return original;
 return mix(original,vec3(0.,runupState(p).r,0.),w);
}
`;
