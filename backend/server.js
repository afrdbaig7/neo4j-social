// Local development server — NOT used in Netlify deployment.
// In production the app is exported via app.js and wrapped by serverless-http.
require('dotenv').config();
const app = require('./app');
const { verifyConnectivity, initConstraints } = require('./config/neo4j');

const PORT = process.env.PORT || 4000;

const start = async () => {
  console.log('\n🚀 Starting Neo4j Social API (local dev)...\n');
  const connected = await verifyConnectivity();
  if (connected) await initConstraints();
  else console.warn('⚠️  Neo4j not connected — set NEO4J_URI/USERNAME/PASSWORD in .env\n');

  app.listen(PORT, () => {
    console.log(`✅ API running on http://localhost:${PORT}`);
    console.log(`   Frontend: http://localhost:5173 (run: cd frontend && npm run dev)\n`);
  });
};

start();
