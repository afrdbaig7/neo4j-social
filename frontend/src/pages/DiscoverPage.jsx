import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import PostCard from '../components/PostCard';
import UserCard from '../components/UserCard';
import './DiscoverPage.css';

export default function DiscoverPage() {
  const { addToast } = useAuth();
  const [tab, setTab] = useState('people');
  const [users, setUsers] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sugsRes, recsRes] = await Promise.all([
        api.get('/suggestions'),
        api.get('/graph/recommendations'),
      ]);
      setSuggestions(sugsRes.data.suggestions || []);
      setRecommendations(recsRes.data.recommendations || []);
    } catch {
      addToast('Failed to load suggestions', 'error');
    } finally {
      setLoading(false);
    }
  };

  const searchUsers = async (q) => {
    try {
      const res = await api.get(`/all-users?q=${encodeURIComponent(q)}`);
      setUsers(res.data.users || []);
    } catch {
      addToast('Search failed', 'error');
    }
  };

  const handleSearch = (e) => {
    const v = e.target.value;
    setSearch(v);
    if (v.length === 0 || v.length >= 2) {
      searchUsers(v);
    }
  };

  useEffect(() => {
    searchUsers('');
  }, []);

  const TABS = [
    { key: 'people', label: 'People' },
    { key: 'suggestions', label: 'Suggested' },
    { key: 'recommendations', label: 'Recommended Posts' },
  ];

  return (
    <div>
      <div className="page-header">
        <h2>Discover</h2>
        <div style={{ display: 'flex', gap: 4, marginTop: 10, flexWrap: 'wrap' }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-btn ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="page-body">
        {loading ? (
          <div className="loading-center">
            <div className="spinner" style={{ width: 28, height: 28 }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--cyan)' }}>
              QUERYING GRAPH...
            </span>
          </div>
        ) : (
          <>
            {/* ── People ── */}
            {tab === 'people' && (
              <div className="discover-section">
                <input
                  className="input"
                  type="text"
                  placeholder="Search users..."
                  value={search}
                  onChange={handleSearch}
                  style={{ marginBottom: 16 }}
                />
                <div className="query-hint mono">
                  <span className="badge badge-cyan">CYPHER</span>
                  <code>MATCH (u:User) WHERE toLower(u.name) CONTAINS "{search || '...'}"</code>
                </div>
                <div className="user-list">
                  {users.length === 0 ? (
                    <div className="empty-state">
                      <div className="icon">◎</div>
                      <h3>No users found</h3>
                    </div>
                  ) : (
                    users.map((u) => (
                      <UserCard
                        key={u.id}
                        user={u}
                        onFollowChange={(id, isFollowing) => {
                          setUsers((prev) => prev.map((p) => p.id === id ? { ...p, isFollowing } : p));
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ── Suggestions ── */}
            {tab === 'suggestions' && (
              <div className="discover-section">
                <div className="section-header">
                  <h3>Who to follow</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Based on your social graph
                  </span>
                </div>
                <div className="query-hint mono">
                  <span className="badge badge-cyan">CYPHER</span>
                  <code>MATCH (me)-[:FOLLOWS]->(fof)-[:FOLLOWS]->(suggested)</code>
                </div>
                <div className="user-list">
                  {suggestions.length === 0 ? (
                    <div className="empty-state">
                      <div className="icon">◈</div>
                      <h3>No suggestions</h3>
                      <p>Follow more users to get personalized suggestions</p>
                    </div>
                  ) : (
                    suggestions.map((u) => (
                      <UserCard
                        key={u.id}
                        user={u}
                        onFollowChange={(id, isFollowing) => {
                          setSuggestions((prev) => prev.map((p) => p.id === id ? { ...p, isFollowing } : p));
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ── Recommendations ── */}
            {tab === 'recommendations' && (
              <div className="discover-section">
                <div className="section-header">
                  <h3>Recommended for you</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Posts liked by people you follow
                  </span>
                </div>
                <div className="query-hint mono">
                  <span className="badge badge-purple">CYPHER</span>
                  <code>MATCH (me)-[:FOLLOWS]->(u)-[:LIKED]->(p) WHERE NOT (me)-[:LIKED]->(p)</code>
                </div>
                <div className="posts-list">
                  {recommendations.length === 0 ? (
                    <div className="empty-state">
                      <div className="icon">⬢</div>
                      <h3>No recommendations yet</h3>
                      <p>Follow more users and like posts to unlock graph-powered recommendations</p>
                    </div>
                  ) : (
                    recommendations.map((post) => (
                      <PostCard key={post.id} post={post} />
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
