import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
test('workspace routes render in demo mode', async () => {
  const shim = fileURLToPath(new URL('./router-shim.mjs',import.meta.url));
  const vite = await createServer({cacheDir:'node_modules/.vite-test-ssr',server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true,entries:[],include:[]},resolve:{alias:[{find:/^react-router-dom$/,replacement:shim}]}});
  try {
    const { App } = await vite.ssrLoadModule('/src/App.tsx');
    const { MemoryRouter } = await vite.ssrLoadModule(shim);
    for (const [route,expected] of [['/','Equipment overview'],['/equipment','Asset register'],['/clients','Client directory'],['/certificates','CERTIFICATE REGISTER'],['/equipment/20000000-0000-4000-8000-000000000001','Calibration history']]) {
      const html = renderToString(createElement(MemoryRouter,{initialEntries:[route]},createElement(App)));
      assert.ok(html.toLowerCase().includes(expected.toLowerCase()),route);
    }
  } finally { await vite.close(); }
});
