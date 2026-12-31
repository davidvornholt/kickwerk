import { afterAll, beforeAll, describe, expect, it } from 'bun:test';

const SCRIPT = /<script[^>]* src="(?<path>[^"]+)"/u;

// Other tests of the machine may run at the same time.
const server = Bun.spawn(['bun', `${import.meta.dir}/server.ts`], {
  env: { ...Bun.env, PORT: '0', RENDER_DIR: '' },
  stdout: 'pipe',
});
let address = '';

beforeAll(async () => {
  const { value } = await server.stdout.getReader().read();
  address = new TextDecoder().decode(value).trim().replace('Kickwerk: ', '');
});
afterAll(() => server.kill());

describe('the server', () => {
  it('serves the page and its bundled script', async () => {
    const page = await (await fetch(address)).text();
    expect(page).toContain('<title>Kickwerk');
    const script = SCRIPT.exec(page)?.groups?.path ?? '';
    const { headers, ok } = await fetch(new URL(script, address));
    expect(ok).toBe(true);
    expect(headers.get('content-type')).toContain('javascript');
  });

  it.each(['..%2fserver.ts', 'set/..%2f..%2fpackage.json', 'missing'])(
    'does not serve %s',
    async (path) => {
      expect((await fetch(`${address}${path}`)).status).toBe(404);
    },
  );

  it('stores nothing without a folder for test results', async () => {
    const { status } = await fetch(`${address}results/x`, {
      method: 'POST',
      body: 'x',
    });
    expect(status).toBe(404);
  });
});
