require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const postRoutes = require('./routes/posts');
const userRoutes = require('./routes/users');
const graphRoutes = require('./routes/graph');

const app = express();

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Routes ────────────────────────────────────────────────────────────────────
// NOTE: All routes are mounted WITHOUT /api prefix here.
// In production, Netlify rewrites /api/* → /.netlify/functions/api/:splat
// so Express only sees the path after /api/.
// For local dev, Vite proxy strips /api before forwarding to port 4000.

const apiRouter = express.Router();

apiRouter.use('/auth', authRoutes);
apiRouter.use('/', postRoutes);
apiRouter.use('/', userRoutes);
apiRouter.use('/graph', graphRoutes);

// Mount the router on multiple paths to handle different environments
// 1. Netlify Production (from rewritten url)
app.use('/.netlify/functions/api', apiRouter);
// 2. Original API path (just in case event.path doesn't include the netlify functions prefix)
app.use('/api', apiRouter);
// 3. Local Development (Vite proxy strips /api before it hits here)
app.use('/', apiRouter);

// 404
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
