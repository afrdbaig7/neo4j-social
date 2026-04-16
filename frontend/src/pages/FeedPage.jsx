import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import PostCard from '../components/PostCard';
import './FeedPage.css';

export default function FeedPage() {
  const { user, addToast } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [content, setContent] = useState('');
  const [pagination, setPagination] = useState({});
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState('following'); // 'following' | 'mine'

  const fetchPosts = useCallback(async (p = 1, replace = true) => {
    setLoading(p === 1);
    try {
      const endpoint = tab === 'following' ? `/feed?page=${p}&limit=10` : `/my-posts?page=${p}&limit=10`;
      const res = await api.get(endpoint);
      const newPosts = res.data.posts || [];
      setPosts((prev) => replace ? newPosts : [...prev, ...newPosts]);
      if (res.data.pagination) setPagination(res.data.pagination);
    } catch {
      addToast('Failed to load feed', 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, addToast]);

  useEffect(() => {
    setPage(1);
    fetchPosts(1, true);
  }, [tab]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    setPosting(true);
    try {
      const res = await api.post('/create-post', { content: content.trim() });
      setPosts((prev) => [res.data.post, ...prev]);
      setContent('');
      addToast('Post created!', 'success');
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to create post', 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleLoadMore = async () => {
    const nextPage = page + 1;
    setPage(nextPage);
    await fetchPosts(nextPage, false);
  };

  const charsLeft = 500 - content.length;

  return (
    <div>
      <div className="page-header">
        <h2>Feed</h2>
        <div className="feed-tabs">
          <button
            className={`tab-btn ${tab === 'following' ? 'active' : ''}`}
            onClick={() => setTab('following')}
          >
            Following
          </button>
          <button
            className={`tab-btn ${tab === 'mine' ? 'active' : ''}`}
            onClick={() => setTab('mine')}
          >
            My Posts
          </button>
        </div>
      </div>

      <div className="page-body">
        {/* Create Post */}
        <form className="create-post-form card" onSubmit={handleCreatePost}>
          <div className="compose-header">
            <div className="avatar avatar-md">
              <img src={user?.avatar} alt={user?.name} />
            </div>
            <textarea
              className="input compose-input"
              placeholder="What's on your graph?"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </div>
          <div className="compose-footer">
            <span className={`chars-left mono ${charsLeft < 50 ? 'warn' : ''}`}>
              {charsLeft}
            </span>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!content.trim() || posting || content.length > 500}
            >
              {posting ? (
                <><div className="spinner" style={{ width: 12, height: 12 }} /> Posting...</>
              ) : (
                'Post →'
              )}
            </button>
          </div>
        </form>

        {/* Posts */}
        <div className="posts-list">
          {loading ? (
            <div className="loading-center">
              <div className="spinner" style={{ width: 28, height: 28 }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--cyan)' }}>
                TRAVERSING GRAPH...
              </span>
            </div>
          ) : posts.length === 0 ? (
            <div className="empty-state">
              <div className="icon">⬡</div>
              <h3>{tab === 'following' ? 'Your feed is empty' : 'No posts yet'}</h3>
              <p>
                {tab === 'following'
                  ? 'Follow some users to see their posts here. Check the Discover page!'
                  : "You haven't posted anything yet. Write your first post above."}
              </p>
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLikeToggle={({ postId, liked, likeCount }) => {
                  setPosts((prev) =>
                    prev.map((p) => p.id === postId ? { ...p, likedByMe: liked, likeCount } : p)
                  );
                }}
              />
            ))
          )}

          {/* Pagination */}
          {!loading && pagination.hasNext && (
            <button className="btn btn-ghost btn-full" onClick={handleLoadMore}>
              Load more posts
            </button>
          )}

          {!loading && posts.length > 0 && (
            <div className="feed-footer mono">
              <span className="badge badge-cyan">CYPHER</span>
              <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem', marginLeft: 8 }}>
                {tab === 'following'
                  ? 'MATCH (me)-[:FOLLOWS]->(u)-[:POSTED]->(p)'
                  : 'MATCH (me)-[:POSTED]->(p)'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
