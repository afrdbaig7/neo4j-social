# GraphSocial — Neo4j Social Network on Netlify

A full-stack social network using **Neo4j** for all graph relationships, deployed entirely on **Netlify** (frontend + serverless functions) with **Neo4j Aura** as the cloud database.

---

## 🚀 Deploy to Netlify in 5 Steps

### Step 1 — Get a free Neo4j Aura database

1. Go to [console.neo4j.io](https://console.neo4j.io)
2. Click **"New Instance"** → choose **AuraDB Free**
3. Copy the **Connection URI**, **Username**, and **Password** shown after creation
4. Keep the password safe — it's only shown once

### Step 2 — Deploy to Netlify

**Option A — Drag & Drop (fastest)**
```bash
unzip neo4j-social-app.zip && cd neo4j-social
npm install
cd frontend && npm install && npm run build && cd ..
# → Drag the frontend/dist folder into app.netlify.com/drop
```

**Option B — GitHub + Netlify CI (recommended)**
```bash
git init && git add . && git commit -m "init"
git remote add origin https://github.com/YOUR_USERNAME/neo4j-social.git
git push -u origin main
# Connect repo at app.netlify.com → "Add new site"
# netlify.toml is auto-detected — no manual config needed
```

### Step 3 — Set Environment Variables

In Netlify dashboard: **Site Settings → Environment Variables → Add**

| Key | Value |
|-----|-------|
| `NEO4J_URI` | `neo4j+s://xxxxxxxx.databases.neo4j.io` |
| `NEO4J_USERNAME` | `neo4j` |
| `NEO4J_PASSWORD` | your Aura password |
| `JWT_SECRET` | any long random string |

### Step 4 — Trigger a Redeploy

**Deploys → Trigger deploy → Deploy site**

### Step 5 — Done!

Your app is live at `https://your-site-name.netlify.app`

---

## Architecture

```
Browser
  ├── GET /feed, /profile ...  →  frontend/dist (static React SPA)
  └── /api/*  ─────────────────────────────────────────────────────┐
                                netlify.toml redirect rule          │
                          /.netlify/functions/api/:splat            │
                                serverless-http + Express           │
                                backend/app.js routes              │
                                Neo4j Aura cloud graph DB  ◄────────┘
```

## Local Development

```bash
cp .env.example .env          # fill in Neo4j Aura credentials

npm install
cd frontend && npm install && cd ..

# Option A — mirrors production (requires netlify-cli)
npm run dev                   # http://localhost:8888

# Option B — separate processes
node backend/server.js        # Terminal 1 → port 4000
cd frontend && npm run dev    # Terminal 2 → port 5173
```

## Graph Data Model

```
(:User)-[:FOLLOWS]->(:User)
(:User)-[:POSTED]->(:Post)
(:User)-[:LIKED]->(:Post)
```

## Key Cypher Queries

Feed: `MATCH (me)-[:FOLLOWS]->(u)-[:POSTED]->(p) RETURN p ORDER BY p.createdAt DESC`

Recs: `MATCH (me)-[:FOLLOWS]->(u)-[:LIKED]->(p) WHERE NOT (me)-[:LIKED]->(p) RETURN p`

Mutuals: `MATCH (me)<-[:FOLLOWS]-(mutual)-[:FOLLOWS]->(target) RETURN mutual`
