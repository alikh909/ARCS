import express from 'express';
import { resolve } from 'node:path';
import { auth, authenticate } from './routes/auth.mjs';
import { tutoring } from './routes/tutoring.mjs';
import { seed } from './database/seed.mjs';

if (process.env.SEED_DEMO === '1') seed();
export const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options','nosniff');
  res.set('Referrer-Policy','same-origin');
  res.set('X-Frame-Options','DENY');
  if (req.path.startsWith('/api/')) res.set('Cache-Control','no-store');
  if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ message:'Cross-site requests are forbidden.' });
  next();
});
app.use(express.json({ limit:'32kb' }));
app.use('/api/auth', auth);
app.use('/api', authenticate, tutoring);
app.use('/api', (req,res) => res.status(404).json({ message:'API route not found.' }));
app.use(express.static(resolve('dist')));
app.get('/{*path}', (req,res) => res.sendFile(resolve('dist/index.html')));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : error.name === 'MulterError' ? 400 : error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ message: status >= 500 ? 'The server could not complete your request.' : status === 413 ? 'The upload exceeds the 5 MB limit.' : status === 400 && error.type === 'entity.parse.failed' ? 'Invalid JSON request.' : error.message });
});
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const port = Number(process.env.API_PORT || 3001);
  app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`CS ARCS API listening on port ${port}`));
}
