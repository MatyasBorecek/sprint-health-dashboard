// Vitest config for the browser test target (`npm run test:browser`), loaded by the Angular unit-test
// builder through `runnerConfig` in angular.json. The builder owns include, browsers and the build;
// this file only adds what it lacks. See docs/adr/0009-browser-tests.md.
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The build emits each Web Worker as `worker-<hash>.js` at the output root and points
 * `new URL('worker-<hash>.js', import.meta.url)` at it. In the app, `import.meta.url` is the bundle at
 * the root too. In a test, the builder serves the bundled spec under its source path
 * (`/src/app/…/x.browser.spec.ts`), so the same URL lands next to the spec, where nothing is served.
 * Redirect it to the root, where the builder serves its output files. The worker itself is the real
 * bundled one; only its address is fixed.
 */
function workerChunksFromBuildRoot(): Plugin {
  const workerChunk = /^\/(?:.+\/)?(worker-[A-Z0-9]+\.js(?:\.map)?)(\?.*)?$/;
  return {
    name: 'sprint-health:worker-chunks-from-build-root',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = req.url?.match(workerChunk);
        if (!match || req.url === `/${match[1]}`) {
          next();
          return;
        }
        res.statusCode = 302;
        res.setHeader('Location', `/${match[1]}`);
        res.end();
      });
    },
  };
}

export default defineConfig({
  plugins: [workerChunksFromBuildRoot()],
});
