import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const root=new URL('../',import.meta.url);
for(const row of readFileSync(new URL('assets/source.sha256',root),'utf8').trim().split('\n')){
 const [expected,path]=row.trim().split(/\s+/), sky=path.endsWith('.rgba16f');
 const file=readFileSync(new URL(path+(sky?'.gz':''),root));
 const bytes=sky?gunzipSync(file):file;
 if(sky)assert.equal(bytes.length,2048*1024*8);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,path);
 console.log('Exact decoded asset:',path);
}
