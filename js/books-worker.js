// HUBRIS static play page: book chunks are fetched, gunzipped and split here, off the main thread (a 1.5 MB chunk took
// 10 to 45 ms of main-thread time at spin start, _process/46-lag.md). rgs-local.js asks for one line; the last 6 chunks stay.
const cache = new Map();
async function gunzipText(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return new TextDecoder().decode(u);
  return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
self.onmessage = async e => {
  const { id, url, line } = e.data;
  try {
    let lines = cache.get(url);
    if (!lines) {
      const r = await fetch(url); if (!r.ok) throw new Error('books: ' + url + ' ' + r.status);
      lines = (await gunzipText(await r.arrayBuffer())).split('\n'); cache.set(url, lines); if (cache.size > 6) cache.delete(cache.keys().next().value);
    }
    self.postMessage({ id, text: lines[line] });
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
