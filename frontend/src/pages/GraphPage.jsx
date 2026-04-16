import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import './GraphPage.css';

// Color map for edge types
const EDGE_COLORS = {
  FOLLOWS: '#00e5ff',
  POSTED: '#3fb950',
  LIKED: '#f85149',
};

const NODE_COLORS = {
  self: '#00e5ff',
  following: '#bc8cff',
  follower: '#ff7b00',
  user: '#7d8590',
  post: '#3fb950',
};

export default function GraphPage() {
  const { user, addToast } = useAuth();
  const navigate = useNavigate();
  const svgRef = useRef(null);
  const simulationRef = useRef(null);

  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState(null);
  const [dimensions, setDimensions] = useState({ w: 800, h: 500 });

  useEffect(() => {
    const updateDims = () => {
      const el = svgRef.current?.parentElement;
      if (el) setDimensions({ w: el.clientWidth, h: Math.max(400, window.innerHeight - 280) });
    };
    updateDims();
    window.addEventListener('resize', updateDims);
    return () => window.removeEventListener('resize', updateDims);
  }, []);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [gRes, sRes] = await Promise.all([
        api.get('/graph/graph-data'),
        api.get('/graph/stats'),
      ]);
      setGraphData(gRes.data);
      setStats(sRes.data);
    } catch {
      addToast('Failed to load graph', 'error');
    } finally {
      setLoading(false);
    }
  };

  // D3-like force simulation (pure JS, no import needed at runtime)
  useEffect(() => {
    if (loading || !graphData.nodes.length || !svgRef.current) return;
    renderGraph();
  }, [graphData, dimensions, loading]);

  const renderGraph = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const { w, h } = dimensions;
    const nodes = graphData.nodes.map((n) => ({ ...n, x: w / 2 + (Math.random() - 0.5) * 200, y: h / 2 + (Math.random() - 0.5) * 200, vx: 0, vy: 0 }));
    const edges = graphData.edges;

    const nodeMap = {};
    nodes.forEach((n) => (nodeMap[n.id] = n));

    // ── Simple force simulation ──────────────────────────────
    const alpha = { value: 1 };
    const REPEL = 1200;
    const LINK_DIST = { FOLLOWS: 120, POSTED: 80, LIKED: 80 };
    const LINK_STR = { FOLLOWS: 0.15, POSTED: 0.2, LIKED: 0.2 };
    const CENTER_STR = 0.02;

    if (simulationRef.current) clearInterval(simulationRef.current);

    const tick = () => {
      if (alpha.value < 0.005) {
        clearInterval(simulationRef.current);
        return;
      }
      alpha.value *= 0.97;
      const a = alpha.value;

      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const ni = nodes[i], nj = nodes[j];
          const dx = nj.x - ni.x || 0.1;
          const dy = nj.y - ni.y || 0.1;
          const dist2 = dx * dx + dy * dy;
          const force = (REPEL / dist2) * a;
          ni.vx -= dx * force;
          ni.vy -= dy * force;
          nj.vx += dx * force;
          nj.vy += dy * force;
        }
      }

      // Link attraction
      edges.forEach((e) => {
        const s = nodeMap[e.source];
        const t = nodeMap[e.target];
        if (!s || !t) return;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const target = LINK_DIST[e.type] || 100;
        const str = LINK_STR[e.type] || 0.1;
        const f = ((dist - target) / dist) * str * a;
        s.vx += dx * f;
        s.vy += dy * f;
        t.vx -= dx * f;
        t.vy -= dy * f;
      });

      // Center gravity
      nodes.forEach((n) => {
        n.vx += (w / 2 - n.x) * CENTER_STR * a;
        n.vy += (h / 2 - n.y) * CENTER_STR * a;
      });

      // Integrate
      const DAMP = 0.7;
      nodes.forEach((n) => {
        if (n.fixed) return;
        n.vx *= DAMP;
        n.vy *= DAMP;
        n.x += n.vx;
        n.y += n.vy;
        n.x = Math.max(24, Math.min(w - 24, n.x));
        n.y = Math.max(24, Math.min(h - 24, n.y));
      });

      drawFrame(svg, nodes, edges, w, h);
    };

    simulationRef.current = setInterval(tick, 16);
    return () => clearInterval(simulationRef.current);
  }, [graphData, dimensions]);

  const drawFrame = (svg, nodes, edges, w, h) => {
    const NS = 'http://www.w3.org/2000/svg';

    // Clear
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    svg.setAttribute('width', w);
    svg.setAttribute('height', h);

    // Defs — arrow markers
    const defs = document.createElementNS(NS, 'defs');
    Object.entries(EDGE_COLORS).forEach(([type, color]) => {
      const marker = document.createElementNS(NS, 'marker');
      marker.setAttribute('id', `arrow-${type}`);
      marker.setAttribute('markerWidth', '8');
      marker.setAttribute('markerHeight', '8');
      marker.setAttribute('refX', '20');
      marker.setAttribute('refY', '3');
      marker.setAttribute('orient', 'auto');
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', 'M0,0 L0,6 L8,3 z');
      path.setAttribute('fill', color);
      path.setAttribute('opacity', '0.6');
      marker.appendChild(path);
      defs.appendChild(marker);
    });
    svg.appendChild(defs);

    // Edge group
    const edgeG = document.createElementNS(NS, 'g');
    const nodeMap = {};
    nodes.forEach((n) => (nodeMap[n.id] = n));

    edges.forEach((e) => {
      const s = nodeMap[e.source];
      const t = nodeMap[e.target];
      if (!s || !t) return;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', s.x);
      line.setAttribute('y1', s.y);
      line.setAttribute('x2', t.x);
      line.setAttribute('y2', t.y);
      line.setAttribute('stroke', EDGE_COLORS[e.type] || '#484f58');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('stroke-opacity', '0.45');
      line.setAttribute('marker-end', `url(#arrow-${e.type})`);
      edgeG.appendChild(line);

      // Edge label (only for small graphs)
      if (nodes.length < 15) {
        const mx = (s.x + t.x) / 2;
        const my = (s.y + t.y) / 2;
        const txt = document.createElementNS(NS, 'text');
        txt.setAttribute('x', mx);
        txt.setAttribute('y', my - 4);
        txt.setAttribute('text-anchor', 'middle');
        txt.setAttribute('font-size', '8');
        txt.setAttribute('font-family', 'Space Mono, monospace');
        txt.setAttribute('fill', EDGE_COLORS[e.type] || '#484f58');
        txt.setAttribute('opacity', '0.5');
        txt.textContent = e.type;
        edgeG.appendChild(txt);
      }
    });
    svg.appendChild(edgeG);

    // Node group
    const nodeG = document.createElementNS(NS, 'g');
    nodes.forEach((n) => {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('cursor', 'pointer');
      g.setAttribute('transform', `translate(${n.x},${n.y})`);
      g.setAttribute('data-id', n.id);

      const isPost = n.type === 'post';
      const r = n.isMe ? 18 : isPost ? 8 : 13;
      const color = NODE_COLORS[n.type] || NODE_COLORS.user;

      // Glow ring for self
      if (n.isMe) {
        const ring = document.createElementNS(NS, 'circle');
        ring.setAttribute('r', r + 6);
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', color);
        ring.setAttribute('stroke-width', '2');
        ring.setAttribute('opacity', '0.3');
        g.appendChild(ring);
      }

      // Node circle
      const circle = document.createElementNS(NS, 'circle');
      circle.setAttribute('r', r);
      circle.setAttribute('fill', isPost ? 'transparent' : color);
      circle.setAttribute('fill-opacity', isPost ? '0' : '0.15');
      circle.setAttribute('stroke', color);
      circle.setAttribute('stroke-width', n.isMe ? 2.5 : 1.5);
      g.appendChild(circle);

      // Post icon
      if (isPost) {
        const rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('x', -5);
        rect.setAttribute('y', -4);
        rect.setAttribute('width', 10);
        rect.setAttribute('height', 8);
        rect.setAttribute('rx', 1.5);
        rect.setAttribute('fill', color);
        rect.setAttribute('opacity', '0.6');
        g.appendChild(rect);
      }

      // Label
      const txt = document.createElementNS(NS, 'text');
      txt.setAttribute('y', r + 12);
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', n.isMe ? '11' : '9');
      txt.setAttribute('font-family', 'Syne, sans-serif');
      txt.setAttribute('font-weight', n.isMe ? '700' : '500');
      txt.setAttribute('fill', n.isMe ? color : '#7d8590');
      txt.textContent = (n.label || '').slice(0, 16);
      g.appendChild(txt);

      // Click handler
      g.addEventListener('click', () => {
        setSelectedNode(n);
        if (!n.type === 'post' && n.id && !n.id.startsWith('post_')) {
          // Could navigate to profile
        }
      });

      nodeG.appendChild(g);
    });
    svg.appendChild(nodeG);
  };

  return (
    <div>
      <div className="page-header">
        <h2>Graph View</h2>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
          Your social graph visualized — nodes are users & posts, edges are relationships
        </p>
      </div>

      <div className="graph-page-body">
        {/* Stats row */}
        {stats && (
          <div className="graph-stats">
            {[
              [stats.followerCount, 'Followers'],
              [stats.followingCount, 'Following'],
              [stats.postCount, 'Posts'],
              [stats.likedCount, 'Liked'],
              [stats.totalLikesReceived, 'Received Likes'],
            ].map(([val, label]) => (
              <div key={label} className="graph-stat">
                <span className="graph-stat-val mono">{val ?? 0}</span>
                <span className="graph-stat-label">{label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Legend */}
        <div className="graph-legend">
          {Object.entries(EDGE_COLORS).map(([type, color]) => (
            <div key={type} className="legend-item">
              <div className="legend-line" style={{ background: color }} />
              <span className="mono">{type}</span>
            </div>
          ))}
          {Object.entries(NODE_COLORS).filter(([k]) => k !== 'user').map(([type, color]) => (
            <div key={type} className="legend-item">
              <div className="legend-dot" style={{ background: color }} />
              <span className="mono">{type}</span>
            </div>
          ))}
        </div>

        {/* Graph canvas */}
        <div className="graph-canvas card">
          {loading ? (
            <div className="loading-center" style={{ minHeight: 400 }}>
              <div className="spinner" style={{ width: 32, height: 32 }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--cyan)' }}>
                BUILDING FORCE GRAPH...
              </span>
            </div>
          ) : graphData.nodes.length === 0 ? (
            <div className="empty-state" style={{ minHeight: 300 }}>
              <div className="icon">⬢</div>
              <h3>Your graph is empty</h3>
              <p>Follow users and create posts to see your social graph come alive</p>
            </div>
          ) : (
            <svg ref={svgRef} style={{ display: 'block', width: '100%' }} />
          )}
        </div>

        {/* Selected node panel */}
        {selectedNode && (
          <div className="selected-panel card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className={`badge ${selectedNode.type === 'self' ? 'badge-cyan' : selectedNode.type === 'post' ? 'badge-green' : 'badge-purple'}`}>
                {selectedNode.type?.toUpperCase()}
              </span>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedNode(null)}>✕</button>
            </div>
            <p style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 4 }}>{selectedNode.label}</p>
            <p className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
              ID: {selectedNode.id?.slice(0, 16)}...
            </p>
            {selectedNode.type !== 'post' && selectedNode.id && !selectedNode.id.startsWith('post_') && (
              <button
                className="btn btn-primary btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => navigate(`/profile/${selectedNode.id}`)}
              >
                View Profile →
              </button>
            )}
          </div>
        )}

        {/* Cypher query display */}
        <div className="cypher-card card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span className="badge badge-cyan">CYPHER QUERY</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Graph data source</span>
          </div>
          <pre className="cypher-code">{`MATCH (me:User {id: "${user?.id?.slice(0,8)}..."})
OPTIONAL MATCH (me)-[:FOLLOWS]->(following:User)
OPTIONAL MATCH (follower:User)-[:FOLLOWS]->(me)
OPTIONAL MATCH (me)-[:POSTED]->(myPost:Post)
OPTIONAL MATCH (following)-[:POSTED]->(theirPost:Post)
OPTIONAL MATCH (me)-[:LIKED]->(likedPost:Post)
RETURN me, following, follower,
       myPost, theirPost, likedPost`}
          </pre>
        </div>
      </div>
    </div>
  );
}
