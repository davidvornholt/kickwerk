import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';

const PORT = 4757;

export default createBrowserTestConfig({
  baseUrl: `http://localhost:${PORT}`,
  webServerCommand: `PORT=${PORT} bun src/app/server.ts`,
});
