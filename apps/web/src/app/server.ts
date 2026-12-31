// Serves the app on this machine only. Web MIDI needs a local address, not a
// file.
import fuzz from './fuzz.html';
import app from './index.html';
import render from './render.html';

const LOCAL_PORT = 4747;
// A render of ten minutes has about 230 MB.
const LARGEST_RESULT = 2 ** 30;
const FILE_NAME = /^[\w-]+\.[a-z]+$/u;
const RESULT_NAME = /^[\w-]+$/u;

const { PORT: port = LOCAL_PORT, RENDER_DIR: results } = Bun.env;
const data = new URL('../../public/', import.meta.url);

const missing = () => new Response('Not found', { status: 404 });

type Request<Name extends string> = {
  readonly params: Readonly<Record<Name, string>>;
};

// A file from one of the folders that stay out of Git
const serveData =
  (folder: string) =>
  async ({ params: { file: name } }: Request<'file'>) => {
    const file = Bun.file(new URL(`${folder}/${name}`, data));
    return FILE_NAME.test(name) && (await file.exists())
      ? new Response(file, { headers: { 'cache-control': 'no-store' } })
      : missing();
  };

// Stores what the render page sends, when RENDER_DIR is set.
const storeResult = async (
  request: Request<'name'> & Pick<Response, 'arrayBuffer'> & { method: string },
) => {
  const { name } = request.params;
  if (request.method !== 'POST' || !results || !RESULT_NAME.test(name)) {
    return missing();
  }
  await Bun.write(`${results}/${name}`, await request.arrayBuffer());
  return new Response('ok');
};

const server = Bun.serve({
  port,
  hostname: '127.0.0.1',
  maxRequestBodySize: LARGEST_RESULT,
  // Every page load bundles the current files, so an update needs no build
  // and no restart.
  development: { hmr: false },
  routes: {
    '/': app,
    '/render.html': render,
    '/fuzz.html': fuzz,
    '/set/:file': serveData('set'),
    '/waves/:file': serveData('waves'),
    '/results/:name': storeResult,
  },
  fetch: missing,
});
console.log(`Kickwerk: ${server.url}`);
