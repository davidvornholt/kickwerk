// Presses random controls on the engine in a headless browser: bun tools/fuzz.js [steps] [seed ...]
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const [steps = '2500', ...seeds] = process.argv.slice(2);
if (!seeds.length) seeds.push('1', '2', '3');
const browser = ['helium', 'google-chrome', 'chromium'].map((name) => Bun.which(name)).find(Boolean);
if (!browser) throw new Error('Needs Helium, Chrome or Chromium');
const dir = mkdtempSync(`${tmpdir()}/kickwerk-fuzz-`);
const port = 4800 + (process.pid % 190);
const server = Bun.spawn(['bun', `${import.meta.dir}/../server.js`], { env: { ...process.env, PORT: String(port), RENDER_DIR: dir }, stdout: 'pipe' });
await server.stdout.getReader().read();

const run = async (seed) => {
  const result = `${dir}/fuzz${seed}`;
  const page = Bun.spawn(
    [browser, '--headless=new', `--user-data-dir=${dir}/profile${seed}`, '--no-first-run', '--no-sandbox', '--disable-gpu', `http://localhost:${port}/fuzz.html?seed=${seed}&n=${steps}`],
    { stdout: 'ignore', stderr: 'ignore' },
  );
  for (let i = 0; i < 480 && !existsSync(result); i++) await Bun.sleep(250);
  page.kill();
  await page.exited;
  const text = existsSync(result) ? readFileSync(result, 'utf8') : `seed ${seed} gave no result within two minutes`;
  console.log(text);
  return text.startsWith('done ');
};
const passed = await Promise.all(seeds.map(run));
server.kill();
rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(passed.every(Boolean) ? 0 : 1);
