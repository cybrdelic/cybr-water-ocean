/* Optional real Chromium smoke: npm install --no-save playwright; CHROMIUM=... node tests/smoke.cjs */
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const cwd=path.resolve(__dirname,'..');
 const server=http.createServer((req,res)=>{
   const u=new URL(req.url,'http://localhost'),p=path.resolve(cwd,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!p.startsWith(cwd+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'content-type':({'.js':'text/javascript','.html':'text/html','.png':'image/png','.gz':'application/gzip'})[path.extname(p)]??'application/octet-stream'});
   fs.createReadStream(p).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));server.unref();
 const opt={args:['--disable-background-networking']};
 if(process.env.CHROMIUM)opt.executablePath=process.env.CHROMIUM;
 if(process.env.CPU)opt.args.push('--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader');
 const b=await chromium.launch(opt);
 try{
   const p=await b.newPage({viewport:{width:320,height:180}}),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const query='shore=1&view=overhead&contact=refined&capture=1&singleSky=1&scene=blue&width=320&height=180';
   await p.goto(`http://127.0.0.1:${server.address().port}/?${query}`);
   await p.waitForFunction(()=>window.__READY__||window.__ERROR__,{},{timeout:95000});
   const proof=await p.evaluate(()=>{
    if(window.__ERROR__)throw Error(window.__ERROR__);
    const app=window.app,g=app.backend.gl,initial=app.shoreRunupReceipt();
    app.frame(.04);const next=app.shoreRunupReceipt();
    const w=g.drawingBufferWidth,h=g.drawingBufferHeight,data=new Uint8Array(w*h*4);
    g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,data);
    const colors=new Set();for(let i=0;i<data.length;i+=4)colors.add((data[i]<<16)+(data[i+1]<<8)+data[i+2]);
    return {width:w,height:h,colors:colors.size,waterTriangles:app.diagnostics().triangles,
      glError:g.getError(),lost:g.isContextLost(),frameAdvanced:next.substeps>initial.substeps,
      camera:app.getCamera(),renderer:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      mode:app.backend.name,massClosure:next.massClosure};
   });
   if(errors.length)throw Error(errors.join('\n'));
   if(proof.glError||proof.lost||proof.width!==320||proof.height!==180||proof.colors<64||!proof.frameAdvanced||proof.waterTriangles!==309818||Math.abs(proof.massClosure)>1e-8)throw Error(JSON.stringify(proof));
   process.stdout.write(JSON.stringify(proof,null,2)+'\n');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
