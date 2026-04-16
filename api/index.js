const app = require('../backend/app');
const { verifyConnectivity, initConstraints } = require('../backend/config/neo4j');

let initialized = false;

// Middleware to ensure DB is initialized on first request
app.use(async (req, res, next) => {
  if (!initialized) {
    try {
      const ok = await verifyConnectivity();
      if (ok) await initConstraints();
      initialized = true;
    } catch (e) {
      console.error('Neo4j init error:', e.message);
    }
  }
  next();
});

module.exports = app;
