// netlify/functions/api.js
// This file is the entry point for ALL /api/* requests in production.
// Netlify rewrites /api/* → /.netlify/functions/api/:splat
// serverless-http adapts Express to work inside a Lambda/Netlify Function.

const serverless = require('serverless-http');
const app = require('../../backend/app');
const { verifyConnectivity, initConstraints } = require('../../backend/config/neo4j');

// Initialize Neo4j constraints once per cold start
let initialized = false;
const init = async () => {
  if (initialized) return;
  try {
    const ok = await verifyConnectivity();
    if (ok) await initConstraints();
    initialized = true;
  } catch (e) {
    console.error('Neo4j init error:', e.message);
  }
};

const handler = serverless(app);

exports.handler = async (event, context) => {
  // Reuse DB connections across warm invocations
  context.callbackWaitsForEmptyEventLoop = false;
  await init();
  return handler(event, context);
};
