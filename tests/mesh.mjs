import assert from 'node:assert/strict';
import {oceanGeometry} from '../src/geometry.js';
import {refineBank} from '../src/contact-mesh.js';
const base=oceanGeometry(200,320,12500);
assert.equal(base.indices.length/3,128000);
for(const c of [[.32,.75,309818],[.48,1.0,207578]]){
 const r=refineBank(base,[25,42,-5],{maxX:c[0],maxZ:c[1]});
 assert.equal(r.data.finalTriangles,c[2]);
 assert.equal(r.data.openNew,0);
 assert(r.data.retainedOriginalTriangles>100000);
 assert.deepEqual(r.vertices.slice(0,base.vertices.length),base.vertices);
 console.log('Conforming contact mesh:',c[2],r.data.retainedOriginalTriangles,'unchanged triangles');
}
