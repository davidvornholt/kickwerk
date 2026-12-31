// Serves the app on this machine only. Web MIDI needs a local address, not a file.
const port = Number(process.env.PORT ?? 4747);
const root = new URL('./public/', import.meta.url);

Bun.serve({
  port,
  hostname: '127.0.0.1',
  maxRequestBodySize: 2 ** 30,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    // Test renders are written only when RENDER_DIR is set.
    if (request.method === 'POST' && process.env.RENDER_DIR && /^\/render\/[\w-]+$/.test(pathname)) {
      await Bun.write(`${process.env.RENDER_DIR}/${pathname.split('/')[2]}`, await request.arrayBuffer());
      return new Response('ok');
    }
    const file = Bun.file(new URL(`.${pathname === '/' ? '/index.html' : pathname}`, root));
    return (await file.exists()) ? new Response(file, { headers: { 'cache-control': 'no-store' } }) : new Response('Not found', { status: 404 });
  },
});
console.log(`Kickwerk: http://localhost:${port}`);
