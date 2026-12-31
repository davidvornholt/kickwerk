import { afterAll, expect, test } from 'bun:test';

const port = 4700 + (process.pid % 90);
const server = Bun.spawn(['bun', `${import.meta.dir}/../server.js`], { env: { ...process.env, PORT: String(port), RENDER_DIR: '' }, stdout: 'pipe' });
afterAll(() => server.kill());
const up = server.stdout.getReader().read();
const get = async (path, options) => {
  await up;
  return fetch(`http://localhost:${port}${path}`, options);
};

test('serves the page and its modules', async () => {
  expect(await (await get('/')).text()).toContain('<title>Kickwerk');
  expect((await get('/engine.js')).headers.get('content-type')).toContain('javascript');
});

test('does not serve files outside the app', async () => {
  for (const path of ['/..%2fserver.js', '/%2e%2e/server.js', '/missing']) expect((await get(path)).ok, path).toBe(false);
});

test('stores nothing without a folder for test renders', async () => {
  expect((await get('/render/x', { method: 'POST', body: 'x' })).status).toBe(404);
});
