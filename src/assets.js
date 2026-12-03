/** Read exact authored sky bytes from a lossless compressed local asset. */
export async function assetBytes(path, gzip=false) {
  const source = gzip ? path + '.gz' : path;
  const response = await fetch(source);
  if (!response.ok || !response.body) throw Error('Could not load ' + source + ' (' + response.status + ')');
  const body = gzip ? response.body.pipeThrough(new DecompressionStream('gzip')) : response.body;
  return new Uint8Array(await new Response(body).arrayBuffer());
}
