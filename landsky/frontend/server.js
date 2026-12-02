import express from 'express';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4173;
const STATIC_ALLOWED_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

app.set('trust proxy', 'loopback');

// Remove technology fingerprint header (Finding 009)
app.disable('x-powered-by');

function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function buildFrontendCsp() {
  const isProd = process.env.NODE_ENV === 'production';
  const connectSources = [
    "'self'",
    'https://ai-streetlight.com',
    'wss://ai-streetlight.com',
    'https://*.basemaps.cartocdn.com',
    'https://*.tile.openstreetmap.org',
  ];
  if (!isProd) {
    connectSources.push('http://localhost:5001', 'ws://localhost:5001', 'http://127.0.0.1:5001', 'ws://127.0.0.1:5001');
  }

  return [
    "default-src 'self'",
    "script-src 'self' https://unpkg.com",
    "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://unpkg.com",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
}

// Security Headers & Method Enforcement (Findings 006, 009, 010, 011)
app.use((req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.removeHeader('Server');

  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (isHttpsRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Content-Security-Policy', buildFrontendCsp());

  const method = (req.method || '').toUpperCase();
  if (!STATIC_ALLOWED_METHODS.has(method)) {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    return res.status(405).json({ error: `Method ${method} is not allowed` });
  }

  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    return res.status(204).end();
  }

  next();
});

app.use(express.static(path.join(__dirname, 'dist'), { dotfiles: 'deny' }));

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(PORT, () => {
    console.log(`Frontend production server running on port ${PORT}`);
  });
}

export default app;
