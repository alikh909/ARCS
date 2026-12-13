import { parseArgs } from 'node:util';
import { createServer, version } from 'vite';

const { values } = parseArgs({ options: { port: { type: 'string' } } });
const port = values.port === undefined ? undefined : Number(values.port);
if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) {
  throw new Error('--port must be an integer between 1 and 65535.');
}

const started = performance.now();
process.env.NODE_ENV = 'development';
process.env.SEED_DEMO ??= '1';
process.env.ENABLE_ATTENDANCE_SIMULATION ??= '1';

const { app } = await import('../backend/server.mjs');
const server = await createServer({
  server: { port },
  plugins: [{
    name: 'cs-arcs-local-api',
    configureServer({ middlewares }) {
      middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0];
        if (pathname === '/api' || pathname?.startsWith('/api/')) {
          app(req, res, next);
        } else {
          next();
        }
      });
    },
  }],
});

try {
  await server.listen();
} catch (error) {
  await server.close();
  throw error;
}
console.log(`\n  VITE v${version}  ready in ${Math.round(performance.now() - started)} ms\n`);
server.printUrls();

async function shutdown() {
  process.off('SIGINT', shutdown);
  process.off('SIGTERM', shutdown);
  await server.close();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
