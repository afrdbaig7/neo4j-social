import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import './PostCard.css';

const formatTime = (ts) => {
  if (!ts) return '';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  const now = Date.now();
  const diff = now - d.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
};

export default function PostCard({ post, onLikeToggle }) {
  const { user, addToast } = useAuth();
  const [liked, setLiked] = useState(post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [loading, setLoading] = useState(false);

  const handleLike = async () => {
    if (loading) return;
    setLoading(true);
    // Optimistic update
    const wasLiked = liked;
    setLiked(!liked);
    setLikeCount((c) => c + (wasLiked ? -1 : 1));
    try {
      const res = await api.post('/like-post', { postId: post.id });
      setLiked(res.data.liked);
      setLikeCount(res.data.likeCount);
      onLikeToggle?.({ postId: post.id, liked: res.data.liked, likeCount: res.data.likeCount });
    } catch {
      // Revert
      setLiked(wasLiked);
      setLikeCount((c) => c + (wasLiked ? 1 : -1));
      addToast('Failed to like post', 'error');
    } finally {
      setLoading(false);
    }
  };

  const isOwnPost = post.authorId === user?.id;

  return (
    <article className="post-card fade-in">
      <div className="post-header">
        <Link to={`/profile/${post.authorId}`} className="post-author-link">
          <div className="avatar avatar-md">
            <img src={post.authorAvatar} alt={post.authorName} />
          </div>
          <div className="post-author-info">
            <span className="post-author-name">{post.authorName}</span>
            {isOwnPost && <span className="badge badge-cyan" style={{ marginLeft: 6, fontSize: '0.6rem' }}>you</span>}
            <span className="post-time mono">{formatTime(post.createdAt)}</span>
          </div>
        </Link>

        {post.recommendReason && (
          <span className="recommend-tag">
            <span style={{ opacity: 0.6 }}>◈</span> {post.recommendReason}
          </span>
        )}
      </div>

      <p className="post-content">{post.content}</p>

      <div className="post-footer">
        <button
          className={`like-btn ${liked ? 'liked' : ''}`}
          onClick={handleLike}
          disabled={loading}
          aria-label={liked ? 'Unlike' : 'Like'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <span className="mono">{likeCount}</span>
        </button>

        <div className="post-meta mono">
          <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>
            ID: {post.id?.slice(0, 8)}...
          </span>
        </div>
      </div>
    </article>
  );
}
